import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import axios, { AxiosInstance } from 'axios';
import { withTimeout } from '../../common/utils/with-timeout';
import type { PaydunyaInvoiceStatus } from './paydunya.service';

// FedaPay, agrégateur de relais depuis le 2026-11-29 (compte PayDunya
// bloqué). Doc officielle lue le même jour : docs.fedapay.com/api-reference
// (transactions/create, create-token, get-by-id) et
// docs.fedapay.com/fr/payment-methods (Togo : Moov `moov_tg`, Mixx by Yas
// `togocel`). Même principe que PaydunyaService : le locataire paie sur la
// page hébergée par FedaPay (il y choisit Flooz ou Mixx), et le statut n'est
// jamais cru sur parole : il est toujours relu par GET /transactions/{id}.
const FEDAPAY_BASE_URL = {
  sandbox: 'https://sandbox-api.fedapay.com/v1',
  live: 'https://api.fedapay.com/v1',
} as const;
const CALL_TIMEOUT_MS = 15_000;

// Erreur métier FedaPay (refus, clé invalide...) — message déjà lisible.
export class FedapayError extends Error {}

// Les réponses FedaPay enveloppent l'objet sous une clé du type
// "v1/transaction" (format du SDK officiel) ; la page de référence montre
// l'objet nu. On accepte les deux plutôt que de parier sur l'un.
function unwrapTransaction(data: unknown): Record<string, unknown> | null {
  return unwrapObject(data, ['v1/transaction', 'transaction']);
}

// Identifiant FedaPay (entier) d'un objet renvoyé, en texte ; null sinon.
function idOf(object: Record<string, unknown> | null): string | null {
  const id = object?.['id'];
  return typeof id === 'number' || typeof id === 'string' ? String(id) : null;
}

function unwrapObject(data: unknown, keys: string[]): Record<string, unknown> | null {
  if (!data || typeof data !== 'object') return null;
  const record = data as Record<string, unknown>;
  if ('id' in record) return record;
  for (const key of keys) {
    const inner = record[key];
    if (inner && typeof inner === 'object' && 'id' in inner) return inner;
  }
  return null;
}

// Statut d'un dépôt (payout) FedaPay, traduit dans le vocabulaire de la
// machine à états des reversements (PayoutsService) :
//   pending (créé, jamais démarré)      → created : seul état où l'on peut démarrer
//   scheduled / started / processing    → pending : en route, on attend
//   sent                                → success
//   failed                              → failed  : aucun argent parti
// Inconnu → pending : jamais supposer un envoi ni un échec non prouvé.
// La doc (lue le 2026-11-29) donne deux listes de statuts qui ne concordent
// pas (spec : pending/scheduled/sent/failed ; guide : pending/started/
// processing/sent/failed) : toutes sont couvertes.
export type FedapayPayoutState = 'created' | 'pending' | 'success' | 'failed';
export function mapFedapayPayoutStatus(raw: unknown): FedapayPayoutState {
  const value = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (value === 'pending') return 'created';
  if (value === 'sent') return 'success';
  if (value === 'failed') return 'failed';
  return 'pending';
}

// Statuts FedaPay → vocabulaire déjà utilisé par la réconciliation des
// paiements en ligne. Seul `approved` (ou `transferred`, qui le suit : la
// somme a été versée au solde marchand) vaut « payé ». Un statut inconnu
// reste `pending` : jamais supposer un succès ni un échec non prouvé.
export function mapFedapayStatus(raw: unknown): PaydunyaInvoiceStatus {
  const value = typeof raw === 'string' ? raw.toLowerCase() : '';
  if (value === 'approved' || value === 'transferred') return 'completed';
  if (value === 'canceled' || value === 'cancelled' || value === 'expired') return 'cancelled';
  if (value === 'declined' || value === 'refunded') return 'failed';
  return 'pending';
}

@Injectable()
export class FedapayService {
  private readonly logger = new Logger(FedapayService.name);
  private readonly http: AxiosInstance;
  private readonly enabled: boolean;
  private readonly autoPayouts: boolean;

  constructor(config: ConfigService) {
    const environment = config.get<string>('FEDAPAY_ENVIRONMENT') === 'live' ? 'live' : 'sandbox';
    const secretKey = config.get<string>('FEDAPAY_SECRET_KEY') ?? '';
    this.enabled = Boolean(secretKey);
    this.autoPayouts = config.get<string>('FEDAPAY_AUTO_PAYOUTS') === 'true';
    this.http = axios.create({
      baseURL: FEDAPAY_BASE_URL[environment],
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${secretKey}` },
    });
    if (!this.enabled) {
      this.logger.warn('[fedapay] clé secrète absente — paiement FedaPay indisponible');
    }
  }

  isEnabled(): boolean {
    return this.enabled;
  }

  // Crée la transaction puis son lien de paiement. UN SEUL essai, sans retry
  // (même règle que PaydunyaService.createInvoice : chaque création réussie
  // est une transaction distincte). Si le lien échoue après la création, la
  // transaction reste orpheline chez FedaPay sans que personne n'ait son
  // lien : personne ne peut la payer, elle expire d'elle-même.
  async createCheckout(params: {
    amount: number;
    description: string;
    paymentId: string;
    returnUrl: string;
  }): Promise<{ transactionId: string; checkoutUrl: string }> {
    if (!this.enabled) throw new FedapayError('FedaPay non configuré (clé secrète manquante)');

    const created = await this.call(() =>
      this.http.post('/transactions', {
        description: params.description,
        amount: params.amount,
        currency: { iso: 'XOF' },
        // Page où FedaPay renvoie le payeur après le paiement.
        callback_url: params.returnUrl,
        custom_metadata: { paymentId: params.paymentId },
      }),
    );
    const transactionId = idOf(unwrapTransaction(created));
    if (!transactionId) {
      this.logger.error('[fedapay/create] réponse sans identifiant de transaction');
      throw new FedapayError('Échec de création de la transaction FedaPay');
    }

    const token = (await this.call(() =>
      this.http.post(`/transactions/${encodeURIComponent(transactionId)}/token`),
    )) as { url?: unknown } | null;
    if (typeof token?.url !== 'string' || !token.url.startsWith('https://')) {
      this.logger.error(`[fedapay/token] lien de paiement absent pour transaction=${transactionId}`);
      throw new FedapayError('Échec de création du lien de paiement FedaPay');
    }
    return { transactionId, checkoutUrl: token.url };
  }

  // Statut réel et montant encaissé, lus chez FedaPay. Lecture sans effet de
  // bord : rejouée deux fois en cas de coupure réseau.
  async getTransactionStatus(
    transactionId: string,
  ): Promise<{ status: PaydunyaInvoiceStatus; amount: number | null }> {
    if (!this.enabled) throw new FedapayError('FedaPay non configuré (clé secrète manquante)');

    const { default: pRetry } = await import('p-retry');
    const data = await pRetry(
      () => this.call(() => this.http.get(`/transactions/${encodeURIComponent(transactionId)}`)),
      { retries: 2, minTimeout: 1000, maxTimeout: 8000 },
    );
    const transaction = unwrapTransaction(data);
    if (!transaction || idOf(transaction) !== transactionId) {
      throw new FedapayError(`Réponse FedaPay inattendue pour la transaction ${transactionId}`);
    }
    const amount = Number(transaction['amount']);
    return {
      status: mapFedapayStatus(transaction['status']),
      amount: Number.isFinite(amount) ? Math.round(amount) : null,
    };
  }

  // ── Dépôts (payouts) : reversement du loyer au bénéficiaire ──────────
  // Activés seulement par FEDAPAY_AUTO_PAYOUTS=true (argent réel), après un
  // essai réussi dans le bac à sable. Au Togo, FedaPay ne verse que vers
  // Mixx by Yas (mode `togocel`, doc payment-methods) : Flooz reste manuel.
  // Trois appels, comme l'API PUSH de PayDunya : créer (aucun argent ne
  // bouge), démarrer (argent réel, UN SEUL essai), consulter.
  isPayoutEnabled(): boolean {
    return this.enabled && this.autoPayouts;
  }

  async createPayout(params: {
    amount: number;
    firstName: string;
    lastName: string;
    // Numéro togolais à 8 chiffres (déjà normalisé par l'appelant).
    phone: string;
    payoutId: string;
  }): Promise<{ token: string }> {
    this.assertPayoutEnabled();
    const created = await this.call(() =>
      this.http.post('/payouts', {
        amount: params.amount,
        currency: { iso: 'XOF' },
        mode: 'togocel',
        customer: {
          firstname: params.firstName,
          lastname: params.lastName,
          phone_number: { number: `+228${params.phone}`, country: 'tg' },
        },
        custom_metadata: { payoutId: params.payoutId },
      }),
    );
    const token = idOf(unwrapObject(created, ['v1/payout', 'payout']));
    if (!token) throw new FedapayError('Échec de création du dépôt FedaPay');
    return { token };
  }

  // Démarre l'envoi (argent réel). UN SEUL essai. Une FedapayError est un
  // refus explicite ; toute autre erreur est ambiguë : l'appelant revérifie
  // alors le statut avant toute nouvelle tentative. Corps `{ payouts: [...] }`
  // comme l'exemple du guide FedaPay (la spec OpenAPI montre un tableau nu) :
  // si FedaPay refuse ce format, c'est un refus 4xx, donc aucun argent ne part.
  async startPayout(token: string): Promise<void> {
    this.assertPayoutEnabled();
    await this.call(() => this.http.put('/payouts/start', { payouts: [{ id: Number(token) }] }));
  }

  // Source de vérité de l'état d'un dépôt. Lecture sans effet de bord.
  async getPayoutStatus(token: string): Promise<{
    status: FedapayPayoutState;
    fees: number | null;
    transactionId: string | null;
  }> {
    this.assertPayoutEnabled();
    const { default: pRetry } = await import('p-retry');
    const data = await pRetry(
      () => this.call(() => this.http.get(`/payouts/${encodeURIComponent(token)}`)),
      { retries: 2, minTimeout: 1000, maxTimeout: 8000 },
    );
    const payout = unwrapObject(data, ['v1/payout', 'payout']);
    if (!payout || idOf(payout) !== token) {
      throw new FedapayError(`Réponse FedaPay inattendue pour le dépôt ${token}`);
    }
    const fees = Number(payout['fees']);
    const reference = payout['reference'];
    return {
      status: mapFedapayPayoutStatus(payout['status']),
      fees: Number.isFinite(fees) ? Math.round(fees) : null,
      transactionId: typeof reference === 'string' ? reference : null,
    };
  }

  private assertPayoutEnabled(): void {
    if (!this.isPayoutEnabled()) {
      throw new FedapayError('Reversement FedaPay désactivé (FEDAPAY_AUTO_PAYOUTS)');
    }
  }

  // Appel HTTP borné dans le temps. Un refus FedaPay (4xx) devient une
  // FedapayError avec le message renvoyé — jamais la clé ni la requête.
  private async call(request: () => Promise<{ data: unknown }>): Promise<unknown> {
    try {
      const response = await withTimeout(request(), CALL_TIMEOUT_MS);
      return response.data;
    } catch (error) {
      // Seul un 4xx est un refus certain. Un 5xx (panne chez FedaPay) reste
      // ambigu : la demande a pu être traitée, l'erreur remonte telle quelle.
      if (
        axios.isAxiosError(error) &&
        error.response &&
        error.response.status >= 400 &&
        error.response.status < 500
      ) {
        const body = error.response.data as { message?: unknown } | undefined;
        const message = typeof body?.message === 'string' ? body.message : 'Requête refusée';
        this.logger.error(`[fedapay] HTTP ${error.response.status} — ${message}`);
        throw new FedapayError(`FedaPay : ${message}`);
      }
      throw error;
    }
  }
}
