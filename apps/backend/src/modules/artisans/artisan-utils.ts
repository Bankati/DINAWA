// Petites règles d'affichage et de normalisation partagées par les artisans
// et les pannes. Fonctions pures, testées dans artisan-utils.spec.ts.

// Quartiers saisis librement : même forme en base et dans les filtres
// (« tokoin  » et « Tokoin » donnent « Tokoin »), pour que le filtre exact
// de l'annuaire retrouve les fiches.
export function normalizeZone(raw: string): string {
  const collapsed = raw.replace(/\s+/g, ' ').trim();
  return collapsed.charAt(0).toLocaleUpperCase('fr-FR') + collapsed.slice(1);
}

export function normalizeZones(zones: string[] | undefined): string[] {
  if (!zones) return [];
  const seen = new Set<string>();
  const result: string[] = [];
  for (const zone of zones) {
    const normalized = normalizeZone(zone);
    const key = normalized.toLocaleLowerCase('fr-FR');
    if (normalized && !seen.has(key)) {
      seen.add(key);
      result.push(normalized);
    }
  }
  return result;
}

// « 90 •• •• 56 » : assez pour que l'artisan reconnaisse son numéro, pas
// assez pour le recopier depuis un lien transféré.
export function maskPhone(phone: string): string {
  if (phone.length !== 8) return '•• •• •• ••';
  return `${phone.slice(0, 2)} •• •• ${phone.slice(6)}`;
}

// Jamais le nom de famille complet d'un auteur d'avis sur une page publique
// (même règle que les avis des gestionnaires).
export function shortName(firstName: string, lastName: string): string {
  return `${firstName} ${lastName.charAt(0)}.`.trim();
}

// Lisible au téléphone : sans 0/O ni 1/I.
const REFERENCE_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

export function supportReference(random: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < 6; i += 1) {
    code += REFERENCE_ALPHABET[Math.floor(random() * REFERENCE_ALPHABET.length)];
  }
  return `SR-${code}`;
}

// ── Carte de l'annuaire ──────────────────────────────────────────────────

export interface LatLng {
  latitude: number;
  longitude: number;
}

const EARTH_RADIUS_KM = 6371;

// Distance « à vol d'oiseau » entre deux points (formule de haversine), en km.
export function distanceKm(a: LatLng, b: LatLng): number {
  const toRad = (deg: number): number => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

// Position montrée à un visiteur non connecté : arrondie (environ 1 km à
// 2 décimales), pour qu'on ne puisse pas retrouver une maison précise.
export function roundLocation(point: LatLng, decimals: number): LatLng {
  const factor = 10 ** decimals;
  return {
    latitude: Math.round(point.latitude * factor) / factor,
    longitude: Math.round(point.longitude * factor) / factor,
  };
}

// Distance affichée : au mètre près ne veut rien dire, à 100 m près suffit.
export function roundDistanceKm(km: number): number {
  return Math.round(km * 10) / 10;
}
