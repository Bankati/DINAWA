-- Agrégateur du paiement en ligne : FedaPay en relais de PayDunya (2026-11-29).
-- Les paiements existants restent PAYDUNYA (valeur par défaut).
CREATE TYPE "PaymentProvider" AS ENUM ('PAYDUNYA', 'FEDAPAY');

ALTER TABLE "payments" ADD COLUMN "provider" "PaymentProvider" NOT NULL DEFAULT 'PAYDUNYA';
