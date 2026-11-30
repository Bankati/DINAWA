// Limites de taille — Supabase Storage (voir architecture.md, Storage Model)
export const MAX_PHOTO_BYTES = 5 * 1024 * 1024; // 5 Mo
export const MAX_DOCUMENT_BYTES = 10 * 1024 * 1024; // 10 Mo

// Plafond dur — toute URL signée expose un fichier privé au maximum 15 minutes
// (voir architecture.md, invariant #19)
export const SIGNED_URL_EXPIRY_SECONDS = 900;

// Expressions cron centralisées (voir code-standards.md, "Cron Jobs et
// Tâches Planifiées") — jamais de chaîne cron en dur dans un décorateur.
// UTC = heure de Lomé (Togo en UTC+0, sans DST).
export const CRON_INACTIVITY = '0 7 * * *';

// Blocage automatique des comptes inactifs (voir build-plan.md unité 11)
export const INACTIVITY_SUSPENSION_DAYS = 60;
export const INACTIVITY_WARNING_DAYS = [30, 7, 1] as const;

// Plafonds cumulatifs par bien (voir build-plan.md unité 13) — comptés sur
// les lignes déjà en base, jamais seulement sur la taille de l'appel en cours.
export const MAX_PHOTOS_PER_PROPERTY = 10;
export const MAX_DOCUMENTS_PER_PROPERTY = 20;

// Relance des déclarations de paiement en attente de confirmation (voir
// build-plan.md unité 20) — un passage quotidien suffit, contrairement aux
// rappels d'échéance (unité 24, pas encore construite) qui devront rester horaires.
export const CRON_PAYMENT_DECLARATION_REMINDERS = '0 8 * * *';
export const PAYMENT_DECLARATION_REMINDER_DAYS = [3, 7] as const;

// Rappels d'échéance et alertes d'impayés (voir build-plan.md unités 24-25,
// /architect 2026-07-28) — horaires pour rester réactifs aux baux non
// mensuels, où la fenêtre de rappel/grâce peut tomber n'importe quelle heure
// du jour selon la date d'échéance exacte.
export const CRON_PAYMENT_REMINDERS = '0 * * * *';
export const CRON_OVERDUE_ALERTS = '30 * * * *';

// Supabase free tier met le projet en veille après ~5 min d'inactivité — ce
// ping maintient la connexion PostgreSQL active (voir supabase-keepalive.task.ts).
export const CRON_SUPABASE_KEEPALIVE = '0 */4 * * * *';

// Rapports mensuels automatiques (voir build-plan.md unité 33) — le 1er de
// chaque mois à 8h Lomé (UTC+0). Premier cron mensuel du projet.
export const CRON_MONTHLY_REPORTS = '0 8 1 * *';

// Forfaits d'abonnement (voir build-plan.md/code-standards.md unité 35) —
// `managedPropertiesQuota: null` = illimité (Premium).
export const SUBSCRIPTION_TIERS = {
  STARTER: { priceFcfa: 2_000, managedPropertiesQuota: 5 },
  PRO: { priceFcfa: 5_000, managedPropertiesQuota: 15 },
  PREMIUM: { priceFcfa: 10_000, managedPropertiesQuota: 50 },
  AGENCE: { priceFcfa: 20_000, managedPropertiesQuota: null },
} as const;

// Période bêta — 3 mois gratuits à l'inscription (voir /architect unité 35),
// y compris pour les comptes rétro-remplis lors de la sortie de cette unité.
export const BETA_FREE_MONTHS = 3;

// Facturation mensuelle des abonnements (unité 36, ressuscitée — voir
// /architect abonnements, 2026-09-30) — cron global le 1er du mois à 6h
// Lomé (UTC+0), pas un anniversaire par utilisateur. Piloté par
// PlatformSettings.subscriptionBillingEnabled (super-admin), jamais actif
// tant que le client ne l'a pas explicitement allumé.
export const CRON_SUBSCRIPTION_BILLING = '0 6 1 * *';

// Relances/suspension : cron quotidien distinct (la création de facture est
// mensuelle, mais J+3/J+7 exigent une granularité journalière — même
// principe que payment-declaration-reminders.task.ts). Puis suspension
// (accountStatus = SUSPENDED_PAYMENT) au dernier palier — reprend le plan
// d'origine (build-plan.md unité 36).
export const CRON_SUBSCRIPTION_REMINDERS = '0 9 * * *';
export const SUBSCRIPTION_INVOICE_REMINDER_DAYS = [3, 7] as const;
export const SUBSCRIPTION_SUSPENSION_DAYS = 7;

// Quotas de rate limiting renforcés sur les endpoints publics les plus
// exposés à l'abus (voir /architect Phase 11, 2026-08-13) — surchargent le
// throttler global 'default' (100 req/min/IP, app.module.ts) uniquement sur
// ces routes précises. ttl en millisecondes, à passer directement à
// @Throttle({ default: { limit, ttl } }).
export const THROTTLE_LOGIN = { default: { limit: 10, ttl: 60_000 } };
export const THROTTLE_SIGNUP = { default: { limit: 5, ttl: 3_600_000 } };
export const THROTTLE_PASSWORD_RESET_REQUEST = { default: { limit: 5, ttl: 3_600_000 } };
// Audit de sécurité du 2026-10-20 (E1) : confirmation du code limitée par
// adresse (10 par quart d'heure) ET par code (5 essais, puis code annulé).
export const THROTTLE_PASSWORD_RESET_CONFIRM = { default: { limit: 10, ttl: 900_000 } };
export const PASSWORD_RESET_MAX_ATTEMPTS = 5;
// Codes envoyés à un même compte, quelle que soit l'adresse qui les demande :
// changer d'IP ne donne pas plus d'essais. Seul le dernier code créé peut être
// confirmé, donc 5 × 10 = 50 essais par jour et par compte au plus.
export const PASSWORD_RESET_MAX_CODES_PER_HOUR = 3;
export const PASSWORD_RESET_MAX_CODES_PER_DAY = 10;
export const PASSWORD_RESET_CODES_HOUR_WINDOW_MS = 60 * 60 * 1000;
export const PASSWORD_RESET_CODES_DAY_WINDOW_MS = 24 * 60 * 60 * 1000;
// Un seul message pour un mauvais code, un code expiré ou trop d'essais : un
// message différent révélerait qu'un compte existe pour cet email.
export const PASSWORD_RESET_INVALID_MESSAGE =
  'Code invalide ou expiré. Après 5 essais, demandez un nouveau code.';
export const THROTTLE_CONTACT = { default: { limit: 5, ttl: 3_600_000 } };
// Lien de paiement public (unité 43) : portier à deux niveaux, voir
// common/throttle/pay-link-throttlers.ts. Les valeurs « ouverture de page »
// sont les limites par défaut des throttlers nommés ; le lancement du
// paiement les resserre route par route. À confirmer en staging (CGNAT).
export const PAY_LINK_VIEW_LIMIT_PER_IP = 60;
export const PAY_LINK_VIEW_LIMIT_PER_LINK = 10;
export const THROTTLE_PAY_LINK_INITIATE = {
  payLinkIp: { limit: 20, ttl: 60_000 },
  payLinkToken: { limit: 5, ttl: 60_000 },
};

// Un lien de paiement reste valable jusqu'à la date d'échéance + 30 jours
// (décision de cadrage phase 12, 2026-10-07) ; au-delà le locataire en
// redemande un (robot WhatsApp, unité 47).
export const PAY_LINK_VALID_DAYS_AFTER_DUE = 30;

// Annonces publiques (public/listings) : route anonyme, donc forcément
// suivie par IP (AppThrottlerGuard ne peut pas attribuer de clé par
// utilisateur sans authentification). Un audit de charge k6 (oct. 2026) a
// montré que le défaut global (300/min/IP) bloque à tort des visiteurs
// anonymes légitimes partageant une même IP (NAT mobile, courant au Togo) —
// lecture seule et bon marché, donc limite nettement plus généreuse ici.
export const THROTTLE_PUBLIC_LISTINGS = { default: { limit: 1000, ttl: 60_000 } };

// Cache serveur des pages de consultation (voir CacheInterceptor,
// diagnostic de lenteur, 2026-08-13) — en millisecondes. Volontairement
// courts : l'invalidation automatique couvre les mutations de l'acteur
// lui-même, ces TTL ne bornent que la fraîcheur perçue par un AUTRE acteur
// (ex. propriétaire voyant une déclaration de paiement d'un locataire).
export const CACHE_TTL_DASHBOARD = 20_000;
export const CACHE_TTL_LIST = 15_000;

// Réconciliation PayDunya (voir /architect 2026-09-07, unités 17/18 adaptées
// à PayDunya au lieu de Cashpay) — filet de sécurité pour les webhooks (IPN)
// jamais reçus. Passage toutes les 15 min ; un Payment PENDING plus récent
// que PAYDUNYA_RECONCILE_AFTER_MS n'est pas encore revérifié (laisse le temps
// au webhook normal d'arriver en premier). Au-delà de
// PAYDUNYA_ABANDON_AFTER_MS sans confirmation, le paiement est basculé en
// REJECTED pour permettre au locataire de relancer proprement.
// Liste de travail durable des messages WhatsApp reçus (unité 44,
// /architect 2026-10-13) : le traitement normal part dès l'enregistrement ;
// cette tâche reprend chaque minute ce qu'un redémarrage a interrompu. Un
// message n'est repris qu'après WHATSAPP_INBOUND_RETRY_AFTER_MS (laisse le
// traitement normal finir), et mis de côté après
// WHATSAPP_INBOUND_MAX_ATTEMPTS échecs pour ne pas bloquer les suivants.
export const CRON_WHATSAPP_INBOUND_RECOVERY = '* * * * *';
export const WHATSAPP_INBOUND_RETRY_AFTER_MS = 2 * 60 * 1000;
export const WHATSAPP_INBOUND_MAX_ATTEMPTS = 3;
export const WHATSAPP_INBOUND_RECOVERY_BATCH = 50;

// Nouveaux essais des notifications WhatsApp (unité 46, /architect
// 2026-10-16, décision 2) : seulement les modèles déclarés `retry: true`
// (rappel, relance — jamais la quittance), seulement un refus temporaire de
// Meta (FAILED réessayable, jamais UNKNOWN), 3 tentatives AU TOTAL (premier
// envoi compris) et au plus une heure après le premier envoi.
export const CRON_WHATSAPP_RETRY = '*/10 * * * *';
export const WHATSAPP_MAX_ATTEMPTS = 3;
export const WHATSAPP_RETRY_WINDOW_MS = 60 * 60 * 1000;
export const WHATSAPP_RETRY_BATCH = 50;

// Consentement WhatsApp (unité 45, /architect 2026-10-16). Version du texte
// attesté par l'agence, montré dans l'espace locataire et pré-rempli dans le
// lien « Écrire à WARAH » — à incrémenter à chaque changement de texte (la
// version est gardée dans l'historique comme preuve). Une demande d'accord
// de l'agence attend le « OUI » du locataire au plus 7 jours ; au-delà,
// l'agence relance une nouvelle demande.
export const WHATSAPP_CONSENT_NOTICE_VERSION = 'consentement-v1';
// Textes de la version ci-dessus — seule source : le frontend les affiche
// tels que renvoyés par l'API (WhatsappStatusView.notice), pour que la
// version gardée en preuve corresponde toujours au texte montré.
export const WHATSAPP_AGENCY_ATTESTATION_TEXT =
  "J'atteste que le locataire a accepté de recevoir les messages de service WARAH sur WhatsApp " +
  '(rappels de loyer, quittances, relances, assistance). Jamais de publicité.';
export const WHATSAPP_TENANT_NOTICE_TEXT =
  'En activant WhatsApp, vous acceptez de recevoir les messages de service WARAH sur ce numéro : ' +
  'rappels de loyer, quittances, relances et assistance. Jamais de publicité. ' +
  'Vous pouvez arrêter à tout moment ici ou en répondant STOP.';
export const WHATSAPP_CONSENT_REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Transactions du consentement (agence, espace locataire, webhook, profil) :
// 6 à 8 allers-retours vers la base. Le délai Prisma par défaut (5 s) est
// dépassé avec une base distante lente — constaté à l'essai réel du
// 2026-10-17 (« Transaction not found » → 500). maxWait : attente d'une
// connexion libre ; timeout : durée maximale de la transaction.
export const CONSENT_TRANSACTION_OPTIONS = { maxWait: 10_000, timeout: 15_000 } as const;
// Invitation du robot à un locataire sans accord (unité 47, décision 1) :
// une par 24 h au plus, et un « OUI » ne vaut accord que dans les 24 h qui
// suivent l'invitation.
export const WHATSAPP_INVITATION_TTL_MS = 24 * 60 * 60 * 1000;

// Robot WhatsApp (unité 47, /architect 2026-10-17). Retour au menu après 30
// min sans message ; anti-abus : 20 réponses par locataire et par heure au
// plus (au-delà, silence jusqu'à l'heure suivante).
export const BOT_CONVERSATION_TIMEOUT_MS = 30 * 60 * 1000;
export const BOT_MAX_REPLIES_PER_HOUR = 20;
export const BOT_REPLY_WINDOW_MS = 60 * 60 * 1000;
// Code locataire demandé par le robot (décision 2) : 5 erreurs → blocage
// 1 h ; un bon code ouvre les actions protégées 30 jours, sur ce numéro.
// Alerte Sentry si les échecs dépassent le seuil sur tous les comptes en 1 h.
export const PIN_MAX_ATTEMPTS = 5;
export const PIN_LOCK_MS = 60 * 60 * 1000;
export const PIN_VERIFICATION_VALIDITY_MS = 30 * 24 * 60 * 60 * 1000;
export const PIN_FAILURE_ALERT_THRESHOLD = 50;
// Relevé du robot : 6 derniers mois (mois en cours compris).
export const BOT_STATEMENT_MONTHS = 6;
// Phrase pré-remplie par le lien / QR code « Écrire à WARAH » : reconnue
// comme un « OUI » par le webhook (consent-keyword.ts).
export const WHATSAPP_CONSENT_PREFILL_TEXT =
  "OUI, j'accepte de recevoir les messages de service WARAH sur WhatsApp";

// Une réponse libre (sans modèle validé par Meta) n'est possible que dans
// les 24 h qui suivent le dernier message du locataire. Marge de 5 minutes
// pour ne jamais tenter un envoi à la limite, que Meta refuserait.
// « Sans modèle » ne veut pas dire gratuit : tarifs Meta à vérifier.
export const WHATSAPP_REPLY_WINDOW_MS = 24 * 60 * 60 * 1000 - 5 * 60 * 1000;
// Messagerie avec le responsable du bien (unité 48). L'échange humain prend
// fin avec la fenêtre de réponse (WHATSAPP_REPLY_WINDOW_MS) : au-delà, le
// responsable ne peut plus écrire, le robot reprend la main.
export const WHATSAPP_AGENCY_REPLY_MAX_LENGTH = 1000;
export const WHATSAPP_AGENCY_REPLY_SOURCE = 'agency-reply';
export const WHATSAPP_AGENCY_CLOSE_SOURCE = 'agency-close';
export const WHATSAPP_INBOX_MESSAGES_PAGE = 50;
// Plafond des messages transmis au gestionnaire par locataire (correctif
// /review unité 48) : large pour un vrai échange, bloque un envoi en rafale.
export const WHATSAPP_RELAY_MAX_PER_HOUR = 60;
export const WHATSAPP_RELAY_WINDOW_MS = 60 * 60 * 1000;

export const CRON_PAYDUNYA_RECONCILIATION = '*/15 * * * *';
export const PAYDUNYA_RECONCILE_AFTER_MS = 15 * 60 * 1000;
export const PAYDUNYA_ABANDON_AFTER_MS = 24 * 60 * 60 * 1000;

// Reversement des loyers (voir /architect reversement, 2026-09-25) — l'envoi
// vers le bénéficiaire est rattrapé toutes les 5 min pour les échecs
// temporaires, les envois restés SENDING et les paiements confirmés dont
// l'événement payment.confirmed n'a pas abouti.
export const CRON_PAYOUTS = '*/5 * * * *';
export const PAYOUT_MAX_ATTEMPTS = 5;
// Délais avant la nouvelle tentative, indexés par le nombre de tentatives
// déjà faites (1 → 2 min, 2 → 10 min, 3 → 30 min, 4 → 2 h).
export const PAYOUT_RETRY_DELAYS_MS = [2, 10, 30, 120].map((minutes) => minutes * 60 * 1000);
// Un envoi SENDING plus vieux que ça est considéré comme interrompu (crash,
// redéploiement) : le cron vérifie son statut chez PayDunya au lieu d'attendre.
export const PAYOUT_STALE_SENDING_MS = 5 * 60 * 1000;
// Minimum accepté par PayDunya pour une facture Checkout (erreur 4003 en deçà).
// Gardé aussi pour FedaPay, dont la doc ne donne pas de minimum.
export const PAYDUNYA_MIN_INVOICE_FCFA = 200;

// PATCH /profile : peut porter un mot de passe (confirmation requise pour
// changer phone/payoutOperator d'un OWNER/MANAGER, voir ProfileService) —
// limité pour ne jamais servir d'oracle de mot de passe.
export const THROTTLE_PROFILE_UPDATE = { default: { limit: 10, ttl: 3_600_000 } };

// ─── Artisans et pannes (Phase 13, contexte/artisans-pannes.md) ───
// Lien d'accord envoyé à l'artisan : 7 jours, une seule utilisation.
export const ARTISAN_INVITATION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
// Texte d'accord de l'annuaire public : seule source, renvoyée par l'API avec
// sa version (le frontend ne le recopie jamais). Toute modification du texte
// impose d'incrémenter la version.
// v2 (2026-11-28) : le numéro n'est plus public, seulement visible des
// propriétaires et gestionnaires connectés.
export const ARTISAN_DIRECTORY_NOTICE_VERSION = 'artisan-annuaire-v2';
export const ARTISAN_DIRECTORY_NOTICE_TEXT =
  "J'accepte que WARAH affiche dans son annuaire public mon nom, mes métiers, " +
  'les quartiers où je travaille et les avis laissés après mes interventions. ' +
  'Mon numéro de téléphone ne sera visible que des propriétaires et gestionnaires ' +
  "inscrits sur WARAH. Je peux retirer ma fiche à tout moment en écrivant " +
  "à WARAH (page Contact) ; elle disparaît alors de l'annuaire.";
// Annuaire public : volume normal d'un visiteur, bien en dessous des
// annonces (anti-aspiration ; les numéros n'y figurent plus depuis la v2).
export const THROTTLE_PUBLIC_ARTISANS = { default: { limit: 60, ttl: 60_000 } };
export const PUBLIC_ARTISANS_MAX_PAGE_SIZE = 20;
// Page d'accord : quelques essais par minute et par adresse IP.
export const THROTTLE_ARTISAN_CONSENT = { default: { limit: 10, ttl: 60_000 } };
// Carte de l'annuaire : position de l'atelier envoyée par l'artisan depuis
// son téléphone. Le lien de position sert plusieurs fois pendant 30 jours,
// pour que l'artisan puisse la corriger ou la retirer lui-même.
export const ARTISAN_LOCATION_LINK_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const ARTISAN_LOCATION_NOTICE_TEXT =
  "La position de mon atelier sera affichée sur la carte de l'annuaire WARAH : " +
  'précise pour les propriétaires et gestionnaires inscrits, approximative ' +
  '(à environ 1 km près) pour les autres visiteurs. Je l’envoie depuis mon ' +
  "atelier, pas depuis mon domicile. Je peux la retirer à tout moment avec ce " +
  'lien ou en écrivant à WARAH (page Contact).';
// Positions acceptées : le Togo, avec une marge (frontières comprises).
export const TOGO_BOUNDS = { minLat: 5.8, maxLat: 11.3, minLng: -0.3, maxLng: 1.9 };
// Visiteur non connecté : coordonnées arrondies à 0,01° (environ 1 km), et
// distances calculées depuis ce point arrondi (pas de triangulation possible).
export const PUBLIC_LOCATION_DECIMALS = 2;
// Tri « le plus proche » : calculé en mémoire sur au plus ce nombre de fiches.
export const ARTISANS_NEAR_SCAN_LIMIT = 2000;
// Carte : nombre maximal de points renvoyés en une fois.
export const ARTISANS_MAP_MAX_MARKERS = 500;
export const MAX_PHOTOS_PER_SUPPORT_REQUEST = 5;
// Pannes encore ouvertes par locataire : au-delà, il doit attendre que le
// responsable en traite (évite les doublons et les abus).
export const MAX_OPEN_SUPPORT_REQUESTS_PER_TENANT = 10;
