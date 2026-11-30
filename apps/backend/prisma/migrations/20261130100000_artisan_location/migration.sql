-- Position de l'atelier de l'artisan (carte de l'annuaire), partagée par
-- l'artisan lui-même depuis son téléphone.
ALTER TABLE "artisans" ADD COLUMN "latitude" DOUBLE PRECISION;
ALTER TABLE "artisans" ADD COLUMN "longitude" DOUBLE PRECISION;
ALTER TABLE "artisans" ADD COLUMN "locationUpdatedAt" TIMESTAMPTZ(6);
