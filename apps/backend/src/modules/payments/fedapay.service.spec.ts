import axios from 'axios';
import { FedapayError, FedapayService, mapFedapayStatus } from './fedapay.service';

const post = jest.fn();
const get = jest.fn();
const put = jest.fn();

function mockPost(...args: unknown[]): unknown {
  return post(...args);
}
function mockGet(...args: unknown[]): unknown {
  return get(...args);
}
function mockPut(...args: unknown[]): unknown {
  return put(...args);
}

jest.mock('axios', () => ({
  create: jest.fn(() => ({ post: mockPost, get: mockGet, put: mockPut })),
  isAxiosError: (error: unknown): boolean =>
    Boolean(error && typeof error === 'object' && 'isAxiosError' in error),
}));

function makeConfig(overrides: Record<string, string> = {}): { get: jest.Mock } {
  const values: Record<string, string> = {
    FEDAPAY_ENVIRONMENT: 'sandbox',
    FEDAPAY_SECRET_KEY: 'sk_sandbox_essai',
    ...overrides,
  };
  return { get: jest.fn((key: string) => values[key]) };
}

function lastClientOptions(): { baseURL: string; headers: Record<string, string> } {
  const calls = (axios.create as jest.Mock).mock.calls as Array<
    [{ baseURL: string; headers: Record<string, string> }]
  >;
  return calls[calls.length - 1][0];
}

describe('FedapayService', () => {
  beforeEach(() => {
    post.mockReset();
    get.mockReset();
    put.mockReset();
  });

  it('est désactivé sans clé secrète', () => {
    const service = new FedapayService(makeConfig({ FEDAPAY_SECRET_KEY: '' }) as never);
    expect(service.isEnabled()).toBe(false);
  });

  it("vise l'hôte sandbox par défaut et l'hôte live seulement en mode live, avec la clé en Bearer", () => {
    new FedapayService(makeConfig() as never);
    expect(lastClientOptions().baseURL).toBe('https://sandbox-api.fedapay.com/v1');

    new FedapayService(makeConfig({ FEDAPAY_ENVIRONMENT: 'live' }) as never);
    expect(lastClientOptions().baseURL).toBe('https://api.fedapay.com/v1');
    expect(lastClientOptions().headers['Authorization']).toBe('Bearer sk_sandbox_essai');
  });

  describe('createCheckout', () => {
    const params = {
      amount: 50_500,
      description: 'WARAH — Bè, Lomé',
      paymentId: 'pay-1',
      returnUrl: 'https://www.warahcontact.com/payer/tok/merci',
    };

    it('crée la transaction (montant, XOF, page de retour, paymentId) puis son lien de paiement', async () => {
      post
        .mockResolvedValueOnce({ data: { 'v1/transaction': { id: 104857, status: 'pending' } } })
        .mockResolvedValueOnce({ data: { token: 'tok', url: 'https://process.fedapay.com/tok' } });
      const service = new FedapayService(makeConfig() as never);

      await expect(service.createCheckout(params)).resolves.toEqual({
        transactionId: '104857',
        checkoutUrl: 'https://process.fedapay.com/tok',
      });
      expect(post).toHaveBeenNthCalledWith(1, '/transactions', {
        description: 'WARAH — Bè, Lomé',
        amount: 50_500,
        currency: { iso: 'XOF' },
        callback_url: 'https://www.warahcontact.com/payer/tok/merci',
        custom_metadata: { paymentId: 'pay-1' },
      });
      expect(post).toHaveBeenNthCalledWith(2, '/transactions/104857/token');
    });

    it("accepte aussi l'objet transaction non enveloppé", async () => {
      post
        .mockResolvedValueOnce({ data: { id: 7, status: 'pending' } })
        .mockResolvedValueOnce({ data: { token: 't', url: 'https://process.fedapay.com/t' } });
      const service = new FedapayService(makeConfig() as never);
      await expect(service.createCheckout(params)).resolves.toMatchObject({ transactionId: '7' });
    });

    it('ne réessaie jamais la création (une transaction par appel)', async () => {
      post.mockRejectedValueOnce(new Error('timeout'));
      const service = new FedapayService(makeConfig() as never);
      await expect(service.createCheckout(params)).rejects.toThrow('timeout');
      expect(post).toHaveBeenCalledTimes(1);
    });

    it('échoue si FedaPay ne renvoie pas de lien https', async () => {
      post
        .mockResolvedValueOnce({ data: { id: 9 } })
        .mockResolvedValueOnce({ data: { token: 't', url: 'http://faux.example' } });
      const service = new FedapayService(makeConfig() as never);
      await expect(service.createCheckout(params)).rejects.toBeInstanceOf(FedapayError);
    });

    it('traduit un refus FedaPay (HTTP 4xx) en FedapayError lisible, sans la clé', async () => {
      post.mockRejectedValueOnce({
        isAxiosError: true,
        response: { status: 401, data: { message: 'Clé API invalide' } },
      });
      const service = new FedapayService(makeConfig() as never);
      const error = await service.createCheckout(params).catch((e: unknown) => e);
      expect(error).toBeInstanceOf(FedapayError);
      expect((error as Error).message).toBe('FedaPay : Clé API invalide');
      expect((error as Error).message).not.toContain('sk_');
    });

    it('refuse de tourner sans clé secrète', async () => {
      const service = new FedapayService(makeConfig({ FEDAPAY_SECRET_KEY: '' }) as never);
      await expect(service.createCheckout(params)).rejects.toBeInstanceOf(FedapayError);
      expect(post).not.toHaveBeenCalled();
    });
  });

  describe('getTransactionStatus', () => {
    it('relit la transaction et renvoie le statut et le montant encaissé', async () => {
      get.mockResolvedValueOnce({
        data: { 'v1/transaction': { id: 104857, status: 'approved', amount: 50_500 } },
      });
      const service = new FedapayService(makeConfig() as never);
      await expect(service.getTransactionStatus('104857')).resolves.toEqual({
        status: 'completed',
        amount: 50_500,
      });
      expect(get).toHaveBeenCalledWith('/transactions/104857');
    });

    it("refuse une réponse qui concerne une autre transaction", async () => {
      get.mockResolvedValue({ data: { id: 1, status: 'approved', amount: 10 } });
      const service = new FedapayService(makeConfig() as never);
      await expect(service.getTransactionStatus('2')).rejects.toBeInstanceOf(FedapayError);
    });
  });

  it.each([
    ['approved', 'completed'],
    ['transferred', 'completed'],
    ['canceled', 'cancelled'],
    ['expired', 'cancelled'],
    ['declined', 'failed'],
    ['refunded', 'failed'],
    ['pending', 'pending'],
    ['inconnu', 'pending'],
    [undefined, 'pending'],
  ])('statut FedaPay %s → %s', (raw, expected) => {
    expect(mapFedapayStatus(raw)).toBe(expected);
  });

  describe('dépôts (reversements vers Mixx by Yas)', () => {
    const auto = { FEDAPAY_AUTO_PAYOUTS: 'true' };

    it('restent désactivés tant que FEDAPAY_AUTO_PAYOUTS ne vaut pas exactement "true"', async () => {
      expect(new FedapayService(makeConfig() as never).isPayoutEnabled()).toBe(false);
      expect(
        new FedapayService(makeConfig({ FEDAPAY_AUTO_PAYOUTS: 'oui' }) as never).isPayoutEnabled(),
      ).toBe(false);
      const service = new FedapayService(makeConfig() as never);
      await expect(service.startPayout('1')).rejects.toBeInstanceOf(FedapayError);
      expect(put).not.toHaveBeenCalled();
    });

    it('crée le dépôt en mode togocel vers le numéro +228 du bénéficiaire', async () => {
      post.mockResolvedValueOnce({ data: { id: 5501, status: 'pending' } });
      const service = new FedapayService(makeConfig(auto) as never);

      await expect(
        service.createPayout({
          amount: 55_000,
          firstName: 'Jean',
          lastName: 'Dupont',
          phone: '90330557',
          payoutId: 'payout-1',
        }),
      ).resolves.toEqual({ token: '5501' });
      expect(post).toHaveBeenCalledWith('/payouts', {
        amount: 55_000,
        currency: { iso: 'XOF' },
        mode: 'togocel',
        customer: {
          firstname: 'Jean',
          lastname: 'Dupont',
          phone_number: { number: '+22890330557', country: 'tg' },
        },
        custom_metadata: { payoutId: 'payout-1' },
      });
    });

    it('démarre le dépôt une seule fois, sans réessai', async () => {
      put.mockRejectedValueOnce(new Error('timeout'));
      const service = new FedapayService(makeConfig(auto) as never);
      await expect(service.startPayout('5501')).rejects.toThrow('timeout');
      expect(put).toHaveBeenCalledTimes(1);
      expect(put).toHaveBeenCalledWith('/payouts/start', { payouts: [{ id: 5501 }] });
    });

    it("une panne FedaPay (5xx) au démarrage reste ambiguë, jamais un refus", async () => {
      put.mockRejectedValueOnce({ isAxiosError: true, response: { status: 502, data: {} } });
      const service = new FedapayService(makeConfig(auto) as never);
      const error = await service.startPayout('5501').catch((e: unknown) => e);
      expect(error).not.toBeInstanceOf(FedapayError);
    });

    it.each([
      ['pending', 'created'],
      ['scheduled', 'pending'],
      ['started', 'pending'],
      ['processing', 'pending'],
      ['sent', 'success'],
      ['failed', 'failed'],
      ['bizarre', 'pending'],
    ])('statut de dépôt %s → %s', async (raw, expected) => {
      get.mockResolvedValueOnce({ data: { 'v1/payout': { id: 5501, status: raw, fees: 100, reference: 'R1' } } });
      const service = new FedapayService(makeConfig(auto) as never);
      await expect(service.getPayoutStatus('5501')).resolves.toEqual({
        status: expected,
        fees: 100,
        transactionId: 'R1',
      });
    });
  });
});
