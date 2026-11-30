'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useQuery } from '@tanstack/react-query';
import { LayoutGrid, LocateFixed, Lock, Map as MapIcon, MapPin, MessageCircle, Navigation, Phone, Search, Wrench, X } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import PublicNavbar from '@/components/public-navbar';
import PublicFooter from '@/components/public-footer';
import {
  Card, Button, Input, EmptyState, Skeleton,
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription,
} from '@/components/ds';
import { Stars, TradeChips, TradeSelect, VerifiedMark, formatDay } from '@/components/artisans/artisan-ui';
import {
  TRADE_LABELS, type ArtisanTrade, type GeoPoint,
  formatDistance, formatPhone, getDirectoryArtisan, getDirectoryArtisanMap, getDirectoryArtisans,
  getPublicArtisan, getPublicArtisanMap, getPublicArtisans, readDevicePosition, whatsappLink,
} from '@/lib/artisans';

// Leaflet a besoin du navigateur : la carte n'est jamais rendue côté serveur.
const ArtisansMap = dynamic(() => import('@/components/artisans/artisans-map').then((m) => m.ArtisansMap), {
  ssr: false,
  loading: () => <Skeleton className="h-[460px]" />,
});

const LIMIT = 20;
const CONTACT_TEXT = "Bonjour, j'ai trouvé votre numéro dans l'annuaire des artisans WARAH.";

const LOGIN_URL = `/auth/login?returnUrl=${encodeURIComponent('/artisans')}`;

// Annuaire public des artisans (unité 52) : seulement ceux qui ont eux-mêmes
// accepté d'y figurer. Le numéro n'est affiché qu'aux propriétaires,
// gestionnaires et à l'admin connectés (décision du boss, 2026-11-28).
export default function PublicArtisansPage() {
  const { user, isLoading: authLoading } = useAuth();
  const connected = !!user && user.role !== 'TENANT';
  const [trade, setTrade] = useState<ArtisanTrade | ''>('');
  const [zone, setZone] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [view, setView] = useState<'list' | 'map'>('list');
  // Position du téléphone : envoyée pour trier, jamais enregistrée.
  const [near, setNear] = useState<GeoPoint | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);

  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: ['public-artisans', connected, trade, zone, search, page, near?.latitude, near?.longitude],
    queryFn: () => {
      const filters = { trade, zone: zone || undefined, search: search || undefined, page, limit: LIMIT, near };
      return connected ? getDirectoryArtisans(filters) : getPublicArtisans(filters);
    },
    enabled: !authLoading,
  });
  const { data: map, isLoading: mapLoading } = useQuery({
    queryKey: ['public-artisans-map', connected, trade],
    queryFn: () => (connected ? getDirectoryArtisanMap(trade) : getPublicArtisanMap(trade)),
    enabled: !authLoading && view === 'map',
  });
  const pins = useMemo(
    () =>
      (map?.markers ?? []).map((m) => ({
        id: m.id,
        latitude: m.latitude,
        longitude: m.longitude,
        approximate: m.approximate,
        label: `${m.displayName} · ${m.trades.map((t) => TRADE_LABELS[t]).join(', ')}`,
      })),
    [map],
  );

  async function locateMe() {
    setLocating(true);
    setLocateError(null);
    try {
      const { latitude, longitude } = await readDevicePosition();
      setNear({ latitude, longitude });
      setPage(1);
    } catch (e) {
      setLocateError(e instanceof Error ? e.message : 'Position introuvable');
    } finally {
      setLocating(false);
    }
  }
  const { data: detail } = useQuery({
    queryKey: ['public-artisan', connected, selectedId],
    queryFn: () => (connected ? getDirectoryArtisan(selectedId as string) : getPublicArtisan(selectedId as string)),
    enabled: selectedId !== null,
  });
  const artisans = data?.data ?? [];
  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicNavbar />
      <main className="flex-1 w-full max-w-6xl mx-auto px-4 pt-28 pb-16">
        <h1 className="text-2xl md:text-3xl font-extrabold text-foreground">Annuaire des artisans</h1>
        <p className="text-muted-foreground mt-2 mb-6 max-w-2xl">
          Plombiers, électriciens, maçons… ajoutés par des propriétaires WARAH et notés après leurs interventions.
          Chaque artisan a accepté lui-même d&apos;apparaître ici.
        </p>
        {!connected && !authLoading && (
          <p className="text-sm mb-6 -mt-3 flex items-center gap-2 text-muted-foreground">
            <Lock className="w-4 h-4" />
            Les numéros sont réservés aux propriétaires et gestionnaires inscrits.
            <Link href={LOGIN_URL} className="underline text-primary">Se connecter</Link>
          </p>
        )}

        <div className="flex gap-2 mb-4 flex-wrap items-center">
          {near ? (
            <Button variant="secondary" onClick={() => { setNear(null); setPage(1); }}>
              <X className="w-4 h-4" />Ne plus trier par distance
            </Button>
          ) : (
            <Button onClick={locateMe} loading={locating}>
              <LocateFixed className="w-4 h-4" />Autour de moi
            </Button>
          )}
          <div className="inline-flex rounded-lg border border-ds-border p-1 gap-1" role="group" aria-label="Affichage">
            <Button size="sm" variant={view === 'list' ? 'secondary' : 'ghost'} aria-pressed={view === 'list'} onClick={() => setView('list')}>
              <LayoutGrid className="w-4 h-4" />Liste
            </Button>
            <Button size="sm" variant={view === 'map' ? 'secondary' : 'ghost'} aria-pressed={view === 'map'} onClick={() => setView('map')}>
              <MapIcon className="w-4 h-4" />Carte
            </Button>
          </div>
          {near && <span className="text-sm text-muted-foreground">Du plus proche au plus loin de vous.</span>}
        </div>
        {locateError && <p className="text-sm text-destructive mb-4" role="alert">{locateError}</p>}

        <div className="flex gap-3 mb-6 flex-wrap">
          <TradeSelect value={trade} onChange={(v) => { setTrade(v); setPage(1); }} />
          <Input className="h-11 max-w-[220px]" placeholder="Quartier (ex. Tokoin)" value={zone}
            onChange={(e) => { setZone(e.target.value); setPage(1); }} aria-label="Quartier" />
          <div className="relative flex-1 min-w-[200px] max-w-sm">
            <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground pointer-events-none" />
            <Input className="pl-9 h-11" placeholder="Nom de l'artisan" value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }} aria-label="Nom de l'artisan" />
          </div>
        </div>

        {view === 'map' ? (
          <div className="flex flex-col gap-3">
            {mapLoading ? <Skeleton className="h-[460px]" /> : (
              <ArtisansMap pins={pins} me={near} onSelect={setSelectedId} className="h-[460px]" />
            )}
            <p className="text-xs text-muted-foreground">
              Touchez un point pour voir l&apos;artisan.
              {!connected && ' Sans connexion, la position est approximative (cercle d’environ 1 km).'}
              {map && map.withoutLocation > 0 && ` ${map.withoutLocation} artisan${map.withoutLocation > 1 ? 's n’ont' : ' n’a'} pas encore placé son atelier : ${map.withoutLocation > 1 ? 'ils sont' : 'il est'} dans la liste.`}
            </p>
          </div>
        ) : isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Skeleton className="h-44" /><Skeleton className="h-44" /><Skeleton className="h-44" />
          </div>
        ) : isError ? (
          <Card className="p-6 text-center">
            <p className="text-sm text-destructive mb-3">L&apos;annuaire est momentanément indisponible.</p>
            <Button variant="outline" onClick={() => refetch()}>Réessayer</Button>
          </Card>
        ) : artisans.length === 0 ? (
          <Card>
            <EmptyState icon={<Wrench />} title="Aucun artisan trouvé"
              description="Essayez un autre métier ou un autre quartier. L'annuaire s'enrichit à chaque artisan qui accepte d'y figurer." />
          </Card>
        ) : (
          <>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {artisans.map((a) => (
                <Card key={a.id}>
                  <div className="p-5 flex flex-col gap-3 h-full">
                    <div className="flex items-start justify-between gap-2">
                      <div className="font-bold text-foreground">{a.displayName}</div>
                      {a.verified && <VerifiedMark />}
                    </div>
                    <TradeChips trades={a.trades} />
                    {a.zones.length > 0 && (
                      <div className="text-xs text-muted-foreground flex items-center gap-1"><MapPin className="w-3 h-3" />{a.zones.join(', ')}</div>
                    )}
                    {a.distanceKm !== null && a.location && (
                      <div className="text-sm font-semibold text-primary flex items-center gap-1">
                        <Navigation className="w-3.5 h-3.5" />À {formatDistance(a.distanceKm, a.location.approximate)} de vous
                      </div>
                    )}
                    <div className="flex items-center gap-2 text-xs text-muted-foreground">
                      <Stars value={a.ratingAverage} />
                      {a.ratingCount > 0 ? `${a.ratingAverage.toFixed(1)} (${a.ratingCount} avis)` : 'Pas encore d’avis'}
                    </div>
                    <div className="mt-auto flex flex-wrap gap-2 pt-2">
                      {a.phone ? (
                        <>
                          <Button size="sm" asChild>
                            <a href={whatsappLink(a.phone, CONTACT_TEXT)} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                          </Button>
                          <Button size="sm" variant="outline" asChild>
                            <a href={`tel:+228${a.phone}`}><Phone className="w-4 h-4" />{formatPhone(a.phone)}</a>
                          </Button>
                        </>
                      ) : (
                        <Button size="sm" variant="outline" asChild>
                          <Link href={LOGIN_URL}><Lock className="w-4 h-4" />Se connecter pour voir le numéro</Link>
                        </Button>
                      )}
                      {a.location && !a.location.approximate && (
                        <Button size="sm" variant="outline" asChild>
                          <a href={`https://www.google.com/maps/dir/?api=1&destination=${a.location.latitude},${a.location.longitude}`} target="_blank" rel="noopener noreferrer">
                            <Navigation className="w-4 h-4" />Itinéraire
                          </a>
                        </Button>
                      )}
                      <Button size="sm" variant="ghost" onClick={() => setSelectedId(a.id)}>Voir les avis</Button>
                    </div>
                  </div>
                </Card>
              ))}
            </div>
            {totalPages > 1 && (
              <div className="flex items-center justify-center gap-3 mt-6">
                <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>Précédent</Button>
                <span className="text-sm text-muted-foreground">Page {page} / {totalPages}</span>
                <Button variant="outline" disabled={page >= totalPages} onClick={() => setPage(page + 1)}>Suivant</Button>
              </div>
            )}
          </>
        )}
      </main>
      <PublicFooter />

      <Dialog open={selectedId !== null} onOpenChange={(o) => !o && setSelectedId(null)}>
        <DialogContent className="max-w-lg max-h-[90vh] overflow-y-auto">
          {!detail ? <Skeleton className="h-48" /> : (
            <>
              <DialogHeader>
                <DialogTitle className="flex items-center gap-2">{detail.displayName}{detail.verified && <VerifiedMark />}</DialogTitle>
                <DialogDescription>{detail.trades.map((t) => TRADE_LABELS[t]).join(', ')}{detail.zones.length > 0 && ` · ${detail.zones.join(', ')}`}</DialogDescription>
              </DialogHeader>
              <div className="flex flex-wrap gap-2">
                {detail.phone ? (
                  <>
                    <Button size="sm" asChild>
                      <a href={whatsappLink(detail.phone, CONTACT_TEXT)} target="_blank" rel="noopener noreferrer"><MessageCircle className="w-4 h-4" />WhatsApp</a>
                    </Button>
                    <Button size="sm" variant="outline" asChild>
                      <a href={`tel:+228${detail.phone}`}><Phone className="w-4 h-4" />{formatPhone(detail.phone)}</a>
                    </Button>
                  </>
                ) : (
                  <Button size="sm" variant="outline" asChild>
                    <Link href={LOGIN_URL}><Lock className="w-4 h-4" />Se connecter pour voir le numéro</Link>
                  </Button>
                )}
                {detail.location && !detail.location.approximate && (
                  <Button size="sm" variant="outline" asChild>
                    <a href={`https://www.google.com/maps/dir/?api=1&destination=${detail.location.latitude},${detail.location.longitude}`} target="_blank" rel="noopener noreferrer">
                      <Navigation className="w-4 h-4" />Itinéraire
                    </a>
                  </Button>
                )}
              </div>
              {detail.reviews.length === 0 ? (
                <p className="text-sm text-muted-foreground">Pas encore d&apos;avis : ils sont laissés par les propriétaires après une intervention.</p>
              ) : (
                <ul className="flex flex-col gap-3">
                  {detail.reviews.map((r) => (
                    <li key={r.id} className="border-b border-ds-border pb-3 last:border-0">
                      <div className="flex items-center gap-2 text-sm"><Stars value={r.rating} /><strong>{r.authorName}</strong></div>
                      <div className="text-xs text-muted-foreground">{formatDay(r.createdAt)}{r.trade && ` · ${TRADE_LABELS[r.trade]}`}</div>
                      {r.comment && <p className="text-sm mt-1">{r.comment}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
