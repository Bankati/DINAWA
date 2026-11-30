'use client';

import { useState } from 'react';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import { useParams } from 'next/navigation';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, LocateFixed, MapPin, Trash2 } from 'lucide-react';
import PublicNavbar from '@/components/public-navbar';
import PublicFooter from '@/components/public-footer';
import { Card, Button, Skeleton } from '@/components/ds';
import { TradeChips, formatDay } from '@/components/artisans/artisan-ui';
import {
  type GeoPoint,
  clearArtisanLocation, errorMessage, getArtisanLocation, readDevicePosition, setArtisanLocation,
} from '@/lib/artisans';

const ArtisansMap = dynamic(() => import('@/components/artisans/artisans-map').then((m) => m.ArtisansMap), {
  ssr: false,
  loading: () => <Skeleton className="h-[340px]" />,
});

// Au-delà, le GPS est trop imprécis : on demande de vérifier le repère.
const GOOD_ACCURACY_M = 50;

// Page ouverte par l'artisan depuis le lien de position reçu sur WhatsApp :
// son téléphone donne la position de l'atelier, il peut ajuster le repère,
// l'enregistrer, ou retirer son atelier de la carte.
export default function ArtisanLocationPage() {
  const params = useParams<{ token: string }>();
  const token = params.token;
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState<GeoPoint | null>(null);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [locating, setLocating] = useState(false);
  const [locateError, setLocateError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  const { data, isLoading, error } = useQuery({
    queryKey: ['artisan-location', token],
    queryFn: () => getArtisanLocation(token),
    retry: false,
  });
  const saved = data?.location ?? null;
  const shown = draft ?? (saved ? { latitude: saved.latitude, longitude: saved.longitude } : null);

  const save = useMutation({
    mutationFn: (point: GeoPoint) => setArtisanLocation(token, point),
    onSuccess: (view) => {
      queryClient.setQueryData(['artisan-location', token], view);
      setDraft(null);
      setAccuracy(null);
      setMessage('C’est enregistré : votre atelier est sur la carte de l’annuaire.');
    },
  });
  const clear = useMutation({
    mutationFn: () => clearArtisanLocation(token),
    onSuccess: async () => {
      setDraft(null);
      setAccuracy(null);
      setMessage('Votre atelier a été retiré de la carte.');
      await queryClient.invalidateQueries({ queryKey: ['artisan-location', token] });
    },
  });

  async function locate() {
    setLocating(true);
    setLocateError(null);
    setMessage(null);
    try {
      const position = await readDevicePosition();
      setDraft({ latitude: position.latitude, longitude: position.longitude });
      setAccuracy(Math.round(position.accuracy));
    } catch (e) {
      setLocateError(e instanceof Error ? e.message : 'Position introuvable');
    } finally {
      setLocating(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col bg-background">
      <PublicNavbar />
      <main className="flex-1 w-full max-w-xl mx-auto px-4 pt-28 pb-16">
        <h1 className="text-2xl font-extrabold text-foreground mb-4">Placer mon atelier sur la carte</h1>

        {isLoading ? (
          <Skeleton className="h-96" />
        ) : error || !data ? (
          <Card className="p-6">
            <p className="text-sm text-destructive">{errorMessage(error)}</p>
            <p className="text-sm text-muted-foreground mt-2">Demandez un nouveau lien à la personne qui vous l&apos;a envoyé.</p>
          </Card>
        ) : (
          <Card className="p-5 flex flex-col gap-4">
            <div className="rounded-lg bg-ds-secondary p-4 flex flex-col gap-2">
              <div className="font-bold">{data.displayName}</div>
              <TradeChips trades={data.trades} />
              {data.zones.length > 0 && <div className="text-sm text-muted-foreground">Quartiers : {data.zones.join(', ')}</div>}
            </div>

            <p className="text-sm">
              Mettez-vous <strong>à votre atelier</strong>, puis touchez le bouton : votre téléphone donne sa position.
              Si le repère n&apos;est pas au bon endroit, faites-le glisser ou touchez la carte à l&apos;endroit exact.
            </p>

            <Button size="lg" onClick={locate} loading={locating}>
              <LocateFixed className="w-5 h-5" />Je suis à mon atelier : trouver ma position
            </Button>
            {locateError && <p className="text-sm text-destructive" role="alert">{locateError}</p>}

            <ArtisansMap
              className="h-[340px]"
              editable={{ value: shown, onChange: (point) => { setDraft(point); setMessage(null); } }}
            />

            {accuracy !== null && (
              <p className={accuracy > GOOD_ACCURACY_M ? 'text-sm text-amber-700 dark:text-amber-400' : 'text-sm text-muted-foreground'}>
                Précision du téléphone : environ {accuracy} m.
                {accuracy > GOOD_ACCURACY_M && ' C’est peu précis : sortez à l’air libre et réessayez, ou déplacez le repère sur votre atelier.'}
              </p>
            )}
            {!shown && <p className="text-sm text-muted-foreground flex items-center gap-1"><MapPin className="w-4 h-4" />Votre atelier n&apos;est pas encore sur la carte.</p>}

            {save.isError && <p className="text-sm text-destructive" role="alert">{errorMessage(save.error)}</p>}
            {clear.isError && <p className="text-sm text-destructive" role="alert">{errorMessage(clear.error)}</p>}
            {message && (
              <p className="text-sm flex items-center gap-2 text-green-700 dark:text-green-400" role="status">
                <CheckCircle2 className="w-4 h-4" />{message}
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Button size="lg" variant="accent" disabled={!draft} loading={save.isPending} onClick={() => draft && save.mutate(draft)}>
                Enregistrer cette position
              </Button>
              {saved && (
                <Button size="lg" variant="outline" loading={clear.isPending} onClick={() => clear.mutate()}>
                  <Trash2 className="w-4 h-4" />Retirer de la carte
                </Button>
              )}
            </div>

            {saved && (
              <p className="text-xs text-muted-foreground">Position enregistrée le {formatDay(saved.updatedAt)}.</p>
            )}
            <p className="text-xs text-muted-foreground border-l-2 border-secondary pl-3">{data.notice}</p>
            <p className="text-xs text-muted-foreground">
              Lien personnel, valable jusqu&apos;au {formatDay(data.expiresAt)} : ne le transférez pas. <Link href="/artisans" className="underline">Voir l&apos;annuaire</Link>
            </p>
          </Card>
        )}
      </main>
      <PublicFooter />
    </div>
  );
}
