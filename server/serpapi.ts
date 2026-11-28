/**
 * Nearby business search through SerpAPI's Google Maps engine.
 * Docs: https://serpapi.com/google-maps-api
 *
 * Results are cached in memory because the free SerpAPI plan only allows a
 * limited number of searches per month.
 */

const SERPAPI_URL = 'https://serpapi.com/search.json';
const CACHE_TTL_MS = 30 * 60_000;
const CACHE_MAX_ENTRIES = 300;
const REQUEST_TIMEOUT_MS = 12_000;

export class SerpApiConfigError extends Error {
  constructor() {
    super('Nearby search is not configured on the server.');
    this.name = 'SerpApiConfigError';
  }
}

export class SerpApiQuotaError extends Error {
  constructor() {
    super('Nearby search limit reached for now. Please try again later.');
    this.name = 'SerpApiQuotaError';
  }
}

export interface NearbyPlace {
  place_id: string;
  name: string;
  category: string | null;
  address: string | null;
  rating: number | null;
  review_count: number | null;
  phone: string | null;
  website: string | null;
  open_state: string | null;
  latitude: number | null;
  longitude: number | null;
  distance_km: number | null;
  google_maps_uri: string;
}

export function isSerpApiConfigured(): boolean {
  return Boolean(process.env.SERPAPI_KEY?.trim());
}

const cache = new Map<string, { at: number; places: NearbyPlace[] }>();

function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)) * 10) / 10;
}

function httpsOrNull(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.toString() : null;
  } catch {
    return null;
  }
}

type SerpLocalResult = {
  place_id?: string;
  data_cid?: string;
  title?: string;
  type?: string;
  address?: string;
  rating?: number;
  reviews?: number;
  phone?: string;
  website?: string;
  open_state?: string;
  gps_coordinates?: { latitude?: number; longitude?: number };
};

export async function searchNearbyPlaces(params: {
  query: string;
  lat: number | null;
  lng: number | null;
}): Promise<NearbyPlace[]> {
  const apiKey = process.env.SERPAPI_KEY?.trim();
  if (!apiKey) throw new SerpApiConfigError();

  const query = params.query.trim();
  const hasCoords = params.lat !== null && params.lng !== null;

  // Round coordinates (about 1 km) so nearby repeat searches hit the cache.
  const cacheKey = [
    query.toLowerCase(),
    hasCoords ? params.lat!.toFixed(2) : '-',
    hasCoords ? params.lng!.toFixed(2) : '-',
  ].join('|');
  const cached = cache.get(cacheKey);
  if (cached && Date.now() - cached.at < CACHE_TTL_MS) return cached.places;

  const url = new URL(SERPAPI_URL);
  url.searchParams.set('engine', 'google_maps');
  url.searchParams.set('type', 'search');
  url.searchParams.set('q', query);
  url.searchParams.set('hl', 'en');
  if (hasCoords) url.searchParams.set('ll', `@${params.lat},${params.lng},14z`);
  url.searchParams.set('api_key', apiKey);

  let res: Response;
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS) });
  } catch (err) {
    throw new Error(`SerpAPI request failed: ${err instanceof Error ? err.message : String(err)}`);
  }

  const data = (await res.json().catch(() => ({}))) as {
    error?: string;
    local_results?: SerpLocalResult[];
    place_results?: SerpLocalResult;
  };

  if (res.status === 429 || /run out of searches|rate limit/i.test(data.error || '')) {
    throw new SerpApiQuotaError();
  }
  // SerpAPI reports "no results" as an error string; treat it as an empty list.
  if (data.error && /hasn't returned any results/i.test(data.error)) {
    cache.set(cacheKey, { at: Date.now(), places: [] });
    return [];
  }
  if (!res.ok || data.error) {
    // Never include the request URL here: it contains the API key.
    throw new Error(`SerpAPI error (${res.status}): ${data.error || 'unknown error'}`);
  }

  // A very specific query can return one place instead of a list.
  const raw = data.local_results ?? (data.place_results ? [data.place_results] : []);

  const places: NearbyPlace[] = raw
    .filter((r) => r.title && (r.place_id || r.data_cid))
    .slice(0, 20)
    .map((r) => {
      const lat = typeof r.gps_coordinates?.latitude === 'number' ? r.gps_coordinates.latitude : null;
      const lng = typeof r.gps_coordinates?.longitude === 'number' ? r.gps_coordinates.longitude : null;
      const placeId = String(r.place_id || r.data_cid);
      return {
        place_id: placeId,
        name: String(r.title),
        category: r.type || null,
        address: r.address || null,
        rating: typeof r.rating === 'number' ? r.rating : null,
        review_count: typeof r.reviews === 'number' ? r.reviews : null,
        phone: r.phone || null,
        website: httpsOrNull(r.website),
        open_state: r.open_state || null,
        latitude: lat,
        longitude: lng,
        distance_km:
          hasCoords && lat !== null && lng !== null ? haversineKm(params.lat!, params.lng!, lat, lng) : null,
        google_maps_uri: r.place_id
          ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(String(r.title))}&query_place_id=${encodeURIComponent(r.place_id)}`
          : `https://www.google.com/maps?cid=${encodeURIComponent(String(r.data_cid))}`,
      };
    });

  if (hasCoords) {
    places.sort((a, b) => (a.distance_km ?? Infinity) - (b.distance_km ?? Infinity));
  }

  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(cacheKey, { at: Date.now(), places });
  return places;
}
