import { api, API_URL, ApiError } from "./api";

// Artisans et pannes (Phase 13 — apps/backend/contexte/artisans-pannes.md).

export type ArtisanTrade =
  | "PLUMBER"
  | "ELECTRICIAN"
  | "MASON"
  | "CARPENTER"
  | "PAINTER"
  | "AIR_CONDITIONING"
  | "LOCKSMITH"
  | "GLAZIER"
  | "WELDER"
  | "TILER"
  | "OTHER";

export const TRADE_LABELS: Record<ArtisanTrade, string> = {
  PLUMBER: "Plomberie",
  ELECTRICIAN: "Électricité",
  MASON: "Maçonnerie",
  CARPENTER: "Menuiserie",
  PAINTER: "Peinture",
  AIR_CONDITIONING: "Climatisation",
  LOCKSMITH: "Serrurerie",
  GLAZIER: "Vitrerie",
  WELDER: "Soudure",
  TILER: "Carrelage",
  OTHER: "Autre",
};

export const TRADES = Object.keys(TRADE_LABELS) as ArtisanTrade[];

export type ArtisanDirectoryStatus = "PRIVATE" | "PUBLIC" | "REFUSED" | "SUSPENDED";

export const DIRECTORY_STATUS_LABELS: Record<ArtisanDirectoryStatus, string> = {
  PRIVATE: "Carnet privé",
  PUBLIC: "Dans l'annuaire",
  REFUSED: "A refusé l'annuaire",
  SUSPENDED: "Retiré par WARAH",
};

export interface Paginated<T> {
  data: T[];
  page: number;
  limit: number;
  total: number;
}

export interface ArtisanContact {
  id: string;
  displayName: string;
  phone: string;
  trades: ArtisanTrade[];
  zones: string[];
  directoryStatus: ArtisanDirectoryStatus;
  verified: boolean;
  ratingAverage: number;
  ratingCount: number;
  privateNote: string | null;
  canEditDetails: boolean;
  addedAt: string;
  invitationPendingUntil: string | null;
  // Date à laquelle l'artisan a placé son atelier sur la carte (null : pas encore).
  locationUpdatedAt: string | null;
}

export interface ArtisanInput {
  phone?: string;
  displayName?: string;
  trades?: ArtisanTrade[];
  zones?: string[];
  privateNote?: string;
}

export interface ArtisanInvitation {
  url: string;
  expiresAt: string;
  message: string;
  whatsappUrl: string | null;
}

export interface PublicArtisan {
  id: string;
  displayName: string;
  // null sans connexion : le numéro n'est montré qu'aux propriétaires,
  // gestionnaires et à l'admin connectés.
  phone: string | null;
  trades: ArtisanTrade[];
  zones: string[];
  verified: boolean;
  ratingAverage: number;
  ratingCount: number;
  // Atelier sur la carte : exact pour un compte connecté, arrondi à environ
  // 1 km (approximate) pour un visiteur. null : pas encore placé.
  location: MapLocation | null;
  // Distance depuis la position du visiteur (km), si elle a été envoyée.
  distanceKm: number | null;
}

export interface MapLocation {
  latitude: number;
  longitude: number;
  approximate: boolean;
}

export interface ArtisanMapMarker extends MapLocation {
  id: string;
  displayName: string;
  trades: ArtisanTrade[];
  verified: boolean;
  ratingAverage: number;
  ratingCount: number;
}

export interface ArtisanMap {
  markers: ArtisanMapMarker[];
  withoutLocation: number;
}

export interface GeoPoint {
  latitude: number;
  longitude: number;
}

export interface ArtisanLocationPage {
  displayName: string;
  trades: ArtisanTrade[];
  zones: string[];
  location: { latitude: number; longitude: number; updatedAt: string } | null;
  expiresAt: string;
  notice: string;
}

export interface PublicArtisanDetail extends PublicArtisan {
  reviews: Array<{
    id: string;
    rating: number;
    comment: string | null;
    authorName: string;
    trade: ArtisanTrade | null;
    createdAt: string;
  }>;
}

export interface ArtisanConsent {
  displayName: string;
  phoneMasked: string;
  trades: ArtisanTrade[];
  zones: string[];
  directoryStatus: ArtisanDirectoryStatus;
  invitedBy: string;
  expiresAt: string;
  notice: { version: string; text: string };
  locationNotice: string;
}

export interface AdminArtisan extends PublicArtisan {
  phone: string;
  directoryStatus: ArtisanDirectoryStatus;
  suspensionReason: string | null;
  consentChangedAt: string | null;
  contactsCount: number;
  createdByName: string;
  createdAt: string;
}

export interface ArtisanFilters {
  page?: number;
  limit?: number;
  trade?: ArtisanTrade | "";
  zone?: string;
  search?: string;
  status?: ArtisanDirectoryStatus | "";
  // Position du visiteur : tri du plus proche au plus loin.
  near?: GeoPoint | null;
}

// Seuls les textes et nombres partent dans l'URL (la position `near` est
// envoyée à part, en lat/lng, et seulement à l'annuaire).
function qs(filters: Record<string, unknown>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) {
    if ((typeof value === "string" && value !== "") || typeof value === "number") params.set(key, String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : "";
}

// ── Carnet (propriétaire / gestionnaire) ──
export const getArtisanContacts = (f: ArtisanFilters = {}) =>
  api.get<Paginated<ArtisanContact>>(`/artisans${qs({ ...f })}`);
export const createArtisan = (input: ArtisanInput) => api.post<ArtisanContact>("/artisans", input);
export const updateArtisan = (id: string, input: ArtisanInput) =>
  api.patch<ArtisanContact>(`/artisans/${id}`, input);
export const removeArtisan = (id: string) => api.delete<void>(`/artisans/${id}`);
export const inviteArtisan = (id: string) => api.post<ArtisanInvitation>(`/artisans/${id}/invitation`);
// Lien à envoyer à un artisan de l'annuaire pour qu'il place son atelier sur la carte.
export const createArtisanLocationLink = (id: string) =>
  api.post<ArtisanInvitation>(`/artisans/${id}/position-link`);

// ── Annuaire public (sans connexion) ──
// fetch direct : pas de jeton, pas de redirection vers la connexion.
async function publicRequest<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_URL}${path}`, {
    ...init,
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
  });
  const body = res.headers.get("content-type")?.includes("application/json")
    ? await res.json().catch(() => null)
    : null;
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

function directoryQuery(f: ArtisanFilters): string {
  return qs({
    page: f.page,
    limit: f.limit,
    trade: f.trade,
    zone: f.zone,
    search: f.search,
    lat: f.near?.latitude,
    lng: f.near?.longitude,
  });
}

export const getPublicArtisans = (f: ArtisanFilters = {}) =>
  publicRequest<Paginated<PublicArtisan>>(`/public/artisans${directoryQuery(f)}`);
export const getPublicArtisanMap = (trade: ArtisanTrade | "" = "") =>
  publicRequest<ArtisanMap>(`/public/artisans/carte${qs({ trade })}`);
export const getPublicArtisan = (id: string) => publicRequest<PublicArtisanDetail>(`/public/artisans/${id}`);
// Même annuaire, avec les numéros : propriétaire, gestionnaire ou admin connecté.
export const getDirectoryArtisans = (f: ArtisanFilters = {}) =>
  api.get<Paginated<PublicArtisan>>(`/artisans/annuaire${directoryQuery(f)}`);
export const getDirectoryArtisanMap = (trade: ArtisanTrade | "" = "") =>
  api.get<ArtisanMap>(`/artisans/annuaire/carte${qs({ trade })}`);
export const getDirectoryArtisan = (id: string) => api.get<PublicArtisanDetail>(`/artisans/annuaire/${id}`);
export const getArtisanConsent = (token: string) =>
  publicRequest<ArtisanConsent>(`/public/artisan-consent/${encodeURIComponent(token)}`);
export const answerArtisanConsent = (
  token: string,
  decision: "ACCEPT" | "REFUSE",
  noticeVersion: string,
  location?: GeoPoint,
) =>
  publicRequest<{ directoryStatus: ArtisanDirectoryStatus }>(`/public/artisan-consent/${encodeURIComponent(token)}`, {
    method: "POST",
    body: JSON.stringify({ decision, noticeVersion, ...(location ? { location } : {}) }),
  });

// Lien de position ouvert par l'artisan.
export const getArtisanLocation = (token: string) =>
  publicRequest<ArtisanLocationPage>(`/public/artisan-location/${encodeURIComponent(token)}`);
export const setArtisanLocation = (token: string, point: GeoPoint) =>
  publicRequest<ArtisanLocationPage>(`/public/artisan-location/${encodeURIComponent(token)}`, {
    method: "POST",
    body: JSON.stringify(point),
  });
export const clearArtisanLocation = (token: string) =>
  publicRequest<{ cleared: true }>(`/public/artisan-location/${encodeURIComponent(token)}`, { method: "DELETE" });

// ── Admin ──
export const getAdminArtisans = (f: ArtisanFilters = {}) =>
  api.get<Paginated<AdminArtisan>>(`/admin/artisans${qs({ ...f })}`);
export const adminArtisanAction = (id: string, action: "verify" | "unverify" | "reinstate") =>
  api.post<unknown>(`/admin/artisans/${id}/${action}`);
export const adminSuspendArtisan = (id: string, reason: string) =>
  api.post<unknown>(`/admin/artisans/${id}/suspend`, { reason });

// ── Pannes ──
export type SupportRequestStatus = "OPEN" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED" | "CANCELLED";
export type SupportRequestUrgency = "NORMAL" | "URGENT";

export const SUPPORT_STATUS_LABELS: Record<SupportRequestStatus, string> = {
  OPEN: "Signalée",
  ASSIGNED: "Artisan choisi",
  IN_PROGRESS: "En réparation",
  RESOLVED: "Réparée",
  CANCELLED: "Annulée",
};

export const SUPPORT_STATUS_TONES: Record<SupportRequestStatus, "warning" | "info" | "accent" | "success" | "neutral"> = {
  OPEN: "warning",
  ASSIGNED: "info",
  IN_PROGRESS: "accent",
  RESOLVED: "success",
  CANCELLED: "neutral",
};

export interface SupportRequestSummary {
  id: string;
  reference: string;
  status: SupportRequestStatus;
  urgency: SupportRequestUrgency;
  channel: "WEB" | "WHATSAPP";
  trade: ArtisanTrade | null;
  description: string;
  property: { id: string; label: string };
  tenantName: string;
  artisan: { id: string; displayName: string; phone: string; trades: ArtisanTrade[]; verified: boolean } | null;
  photosCount: number;
  createdAt: string;
  assignedAt: string | null;
  resolvedAt: string | null;
}

export interface SupportRequestDetail extends SupportRequestSummary {
  tenantPhone: string | null;
  photos: Array<{ id: string; url: string }>;
  startedAt: string | null;
  cancelledAt: string | null;
  costAmount: number | null;
  costPaidBy: "OWNER" | "TENANT" | null;
  resolutionNote: string | null;
  review: { rating: number; comment: string | null; createdAt: string } | null;
  canManage: boolean;
  artisanWhatsappUrl: string | null;
}

export interface SupportFilters {
  page?: number;
  limit?: number;
  status?: SupportRequestStatus | "";
}

// Locataire
export const getMySupportRequests = (f: SupportFilters = {}) =>
  api.get<Paginated<SupportRequestSummary>>(`/me/support-requests${qs({ ...f })}`);
export const getMySupportRequest = (id: string) => api.get<SupportRequestDetail>(`/me/support-requests/${id}`);
export const createSupportRequest = (form: FormData) => api.post<SupportRequestDetail>("/me/support-requests", form);
export const cancelMySupportRequest = (id: string) =>
  api.post<SupportRequestDetail>(`/me/support-requests/${id}/cancel`);

// Responsable du bien
export const getSupportRequests = (f: SupportFilters = {}) =>
  api.get<Paginated<SupportRequestSummary>>(`/support-requests${qs({ ...f })}`);
export const getSupportRequest = (id: string) => api.get<SupportRequestDetail>(`/support-requests/${id}`);
export const assignSupportRequest = (id: string, artisanId: string) =>
  api.post<SupportRequestDetail>(`/support-requests/${id}/assign`, { artisanId });
export const updateSupportRequestStatus = (
  id: string,
  body: { status: "IN_PROGRESS" | "RESOLVED" | "CANCELLED"; costAmount?: number; costPaidBy?: "OWNER" | "TENANT"; note?: string },
) => api.patch<SupportRequestDetail>(`/support-requests/${id}/status`, body);
export const reviewSupportRequest = (id: string, rating: number, comment?: string) =>
  api.post<SupportRequestDetail>(`/support-requests/${id}/review`, { rating, comment });

export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) {
    const msg = (error.body as { message?: string | string[] } | null)?.message;
    if (Array.isArray(msg)) return msg.join(" · ");
    if (msg) return msg;
  }
  return error instanceof Error ? error.message : "Une erreur est survenue";
}

// « 90 12 34 56 » pour l'affichage.
export function formatPhone(phone: string): string {
  return phone.length === 8 ? phone.replace(/(\d{2})(?=\d)/g, "$1 ").trim() : phone;
}

export function whatsappLink(phone: string, text?: string): string {
  const number = phone.length === 8 ? `228${phone}` : phone.replace(/\D/g, "");
  return `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ""}`;
}

// « 850 m », « 1,2 km » ; « ≈ » quand la position de l'artisan est arrondie.
export function formatDistance(km: number, approximate = false): string {
  const text = km < 1 ? `${Math.max(100, Math.round((km * 1000) / 100) * 100)} m` : `${km.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} km`;
  return approximate ? `≈ ${text}` : text;
}

// Position du téléphone (GPS), avec un message clair en cas de refus.
export function readDevicePosition(): Promise<GeoPoint & { accuracy: number }> {
  return new Promise((resolve, reject) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      reject(new Error("Ce téléphone ou ce navigateur ne donne pas sa position."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ latitude: pos.coords.latitude, longitude: pos.coords.longitude, accuracy: pos.coords.accuracy }),
      (err) => {
        if (err.code === err.PERMISSION_DENIED) {
          reject(new Error("Position refusée : autorisez la localisation pour ce site dans les réglages du navigateur."));
        } else if (err.code === err.TIMEOUT) {
          reject(new Error("La position met trop de temps à arriver : activez le GPS et réessayez, de préférence dehors."));
        } else {
          reject(new Error("Position introuvable : activez le GPS (localisation) du téléphone et réessayez."));
        }
      },
      { enableHighAccuracy: true, timeout: 20_000, maximumAge: 60_000 },
    );
  });
}
