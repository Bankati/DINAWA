'use client';

import { useEffect, useRef, useState } from 'react';
import type * as Leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { cn } from '@/lib/utils';
import type { GeoPoint } from '@/lib/artisans';

// Carte OpenStreetMap (gratuite, sans clé) des ateliers d'artisans. Leaflet
// est chargé dans le navigateur seulement : il a besoin de `window`.

export interface MapPin {
  id: string;
  latitude: number;
  longitude: number;
  // Position arrondie (visiteur non connecté) : cercle d'environ 1 km.
  approximate: boolean;
  label: string;
}

interface Props {
  pins?: MapPin[];
  // Position du visiteur (point bleu « Vous êtes ici »).
  me?: GeoPoint | null;
  onSelect?: (id: string) => void;
  // Mode « placer mon atelier » : un repère qu'on déplace (glisser ou toucher la carte).
  editable?: { value: GeoPoint | null; onChange: (point: GeoPoint) => void };
  className?: string;
}

// Centre de Lomé, quand il n'y a encore rien à montrer.
const LOME: [number, number] = [6.1725, 1.2314];
const PRIMARY = '#0F4C81';
const ME = '#1F8A4C';
const APPROXIMATE_RADIUS_M = 700;

// Texte posé avec textContent : un nom d'artisan n'est jamais lu comme du HTML.
function textElement(text: string): HTMLElement {
  const span = document.createElement('span');
  span.textContent = text;
  return span;
}

export function ArtisansMap({ pins = [], me = null, onSelect, editable, className }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const leafletRef = useRef<typeof Leaflet | null>(null);
  const mapRef = useRef<Leaflet.Map | null>(null);
  const layerRef = useRef<Leaflet.LayerGroup | null>(null);
  const editMarkerRef = useRef<Leaflet.Marker | null>(null);
  const lastFitRef = useRef<string>('');
  const onSelectRef = useRef(onSelect);
  const onChangeRef = useRef(editable?.onChange);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const editValue = editable?.value ?? null;
  const isEditable = editable !== undefined;

  useEffect(() => {
    onSelectRef.current = onSelect;
    onChangeRef.current = editable?.onChange;
  });

  // Création de la carte, une seule fois.
  useEffect(() => {
    let cancelled = false;
    import('leaflet')
      .then((mod) => {
        const L = (mod as unknown as { default?: typeof Leaflet }).default ?? (mod as unknown as typeof Leaflet);
        if (cancelled || !containerRef.current) return;
        leafletRef.current = L;
        const map = L.map(containerRef.current, { center: LOME, zoom: 12, scrollWheelZoom: false });
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
          maxZoom: 19,
          attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
        }).addTo(map);
        layerRef.current = L.layerGroup().addTo(map);
        map.on('click', (e: Leaflet.LeafletMouseEvent) => {
          onChangeRef.current?.({ latitude: e.latlng.lat, longitude: e.latlng.lng });
        });
        mapRef.current = map;
        setReady(true);
      })
      .catch(() => setFailed(true));
    return () => {
      cancelled = true;
      mapRef.current?.remove();
      mapRef.current = null;
      layerRef.current = null;
      editMarkerRef.current = null;
    };
  }, []);

  // Ateliers et position du visiteur.
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    const layer = layerRef.current;
    if (!ready || !L || !map || !layer) return;
    layer.clearLayers();

    for (const pin of pins) {
      const center: [number, number] = [pin.latitude, pin.longitude];
      const shape = pin.approximate
        ? L.circle(center, {
            radius: APPROXIMATE_RADIUS_M,
            color: PRIMARY,
            weight: 2,
            dashArray: '4 4',
            fillColor: PRIMARY,
            fillOpacity: 0.12,
          })
        : L.circleMarker(center, { radius: 9, color: '#FFFFFF', weight: 2, fillColor: PRIMARY, fillOpacity: 1 });
      shape.bindTooltip(textElement(pin.label), { direction: 'top' });
      shape.on('click', () => onSelectRef.current?.(pin.id));
      shape.addTo(layer);
    }
    if (me) {
      L.circleMarker([me.latitude, me.longitude], { radius: 8, color: '#FFFFFF', weight: 3, fillColor: ME, fillOpacity: 1 })
        .bindTooltip(textElement('Vous êtes ici'), { direction: 'top' })
        .addTo(layer);
    }

    // Recadre seulement quand ce qu'on montre change (pas à chaque rechargement).
    const key = `${me ? `${me.latitude},${me.longitude}` : ''}|${pins.map((p) => p.id).join(',')}`;
    if (key === lastFitRef.current || isEditable) return;
    lastFitRef.current = key;
    const points: [number, number][] = pins.map((p) => [p.latitude, p.longitude]);
    if (me) {
      // Autour du visiteur : lui et les 5 ateliers les plus proches.
      const near = [...points]
        .sort((a, b) => squared(a, me) - squared(b, me))
        .slice(0, 5);
      map.fitBounds(L.latLngBounds([[me.latitude, me.longitude], ...near]).pad(0.2), { maxZoom: 15 });
    } else if (points.length > 0) {
      map.fitBounds(L.latLngBounds(points).pad(0.2), { maxZoom: 14 });
    }
  }, [ready, pins, me, isEditable]);

  // Repère déplaçable (page de l'artisan).
  useEffect(() => {
    const L = leafletRef.current;
    const map = mapRef.current;
    if (!ready || !L || !map || !isEditable) return;
    if (!editValue) {
      editMarkerRef.current?.remove();
      editMarkerRef.current = null;
      return;
    }
    const latLng: [number, number] = [editValue.latitude, editValue.longitude];
    if (!editMarkerRef.current) {
      const icon = L.divIcon({
        className: '',
        html: `<div style="width:26px;height:26px;border-radius:50% 50% 50% 0;background:${PRIMARY};border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.35)"></div>`,
        iconSize: [26, 26],
        iconAnchor: [13, 26],
      });
      const marker = L.marker(latLng, { draggable: true, icon, keyboard: true, title: 'Votre atelier' });
      marker.on('dragend', () => {
        const p = marker.getLatLng();
        onChangeRef.current?.({ latitude: p.lat, longitude: p.lng });
      });
      marker.addTo(map);
      editMarkerRef.current = marker;
      map.setView(latLng, 17);
    } else {
      editMarkerRef.current.setLatLng(latLng);
      if (!map.getBounds().contains(latLng)) map.panTo(latLng);
    }
  }, [ready, isEditable, editValue]);

  return (
    <div className={cn('relative isolate overflow-hidden rounded-xl border border-ds-border bg-muted', className ?? 'h-[420px]')}>
      <div ref={containerRef} className="absolute inset-0" role="region" aria-label="Carte des artisans" />
      {failed && (
        <p className="absolute inset-0 grid place-items-center p-4 text-center text-sm text-muted-foreground">
          La carte n&apos;a pas pu se charger. Vérifiez votre connexion et rechargez la page.
        </p>
      )}
    </div>
  );
}

function squared(p: [number, number], me: GeoPoint): number {
  return (p[0] - me.latitude) ** 2 + (p[1] - me.longitude) ** 2;
}
