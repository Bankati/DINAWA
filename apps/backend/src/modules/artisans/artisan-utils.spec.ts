import {
  distanceKm,
  maskPhone,
  normalizeZone,
  normalizeZones,
  roundDistanceKm,
  roundLocation,
  shortName,
  supportReference,
} from './artisan-utils';

describe('artisan-utils', () => {
  it('normalise un quartier (espaces, majuscule initiale)', () => {
    expect(normalizeZone('  tokoin   ramco ')).toBe('Tokoin ramco');
    expect(normalizeZone('bè')).toBe('Bè');
  });

  it('dédoublonne les quartiers sans tenir compte de la casse', () => {
    expect(normalizeZones(['Bè', 'bè', ' Tokoin', '', '  '])).toEqual(['Bè', 'Tokoin']);
    expect(normalizeZones(undefined)).toEqual([]);
  });

  it('masque le numéro (2 premiers et 2 derniers chiffres seulement)', () => {
    expect(maskPhone('90123456')).toBe('90 •• •• 56');
    expect(maskPhone('123')).toBe('•• •• •• ••');
  });

  it("n'affiche que l'initiale du nom de famille", () => {
    expect(shortName('Ama', 'Mensah')).toBe('Ama M.');
  });

  it('fabrique une référence SR- de 6 caractères sans 0/O ni 1/I', () => {
    const ref = supportReference();
    expect(ref).toMatch(/^SR-[A-HJ-NP-Z2-9]{6}$/);
    expect(supportReference(() => 0)).toBe('SR-AAAAAA');
  });
});

describe('carte de l’annuaire', () => {
  const lome = { latitude: 6.1319, longitude: 1.2228 };

  it('distanceKm : 0 pour le même point, symétrique, ordre de grandeur juste', () => {
    expect(distanceKm(lome, lome)).toBe(0);
    const kara = { latitude: 9.5511, longitude: 1.1861 };
    expect(distanceKm(lome, kara)).toBeCloseTo(distanceKm(kara, lome), 9);
    // Lomé – Kara : environ 380 km à vol d'oiseau.
    expect(distanceKm(lome, kara)).toBeGreaterThan(370);
    expect(distanceKm(lome, kara)).toBeLessThan(390);
  });

  it('roundLocation : arrondit à 2 décimales (environ 1 km)', () => {
    expect(roundLocation({ latitude: 6.13194, longitude: 1.22286 }, 2)).toEqual({ latitude: 6.13, longitude: 1.22 });
  });

  it('roundDistanceKm : à 100 m près', () => {
    expect(roundDistanceKm(1.2345)).toBe(1.2);
    expect(roundDistanceKm(0.04)).toBe(0);
  });
});
