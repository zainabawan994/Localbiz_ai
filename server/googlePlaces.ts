const PLACES_API_BASE = 'https://places.googleapis.com/v1';
const SOLUTION_ID = 'gmp_mcp_codeassist_v1_aistudio';

export class GooglePlacesQuotaError extends Error {
  constructor(message = 'Google Maps Platform quota reached.') {
    super(message);
    this.name = 'GooglePlacesQuotaError';
  }
}

export class GooglePlacesConfigError extends Error {
  constructor(message = 'Google Maps Platform API key is not configured on the server.') {
    super(message);
    this.name = 'GooglePlacesConfigError';
  }
}

export interface GooglePlaceCandidate {
  place_id: string;
  name: string;
  formatted_address: string;
  rating: number | null;
  user_rating_count: number | null;
  google_maps_uri: string | null;
  reviews_uri: string | null;
  write_a_review_uri: string | null;
}

export interface GooglePlaceReview {
  external_id: string;
  rating: number;
  text: string;
  author_name: string | null;
  author_uri: string | null;
  author_photo_uri: string | null;
  review_uri: string | null;
  relative_time: string | null;
  publish_time: string;
}

export interface GooglePlaceDetailsResult {
  place_id: string;
  name: string;
  formatted_address: string | null;
  rating: number | null;
  user_rating_count: number | null;
  google_maps_uri: string | null;
  reviews_uri: string | null;
  write_a_review_uri: string | null;
  reviews: GooglePlaceReview[];
}

function getServerMapsApiKey(): string {
  const key = process.env.GOOGLE_MAPS_API_KEY || process.env.VITE_GOOGLE_MAPS_API_KEY || '';
  if (!key) {
    throw new GooglePlacesConfigError();
  }
  return key;
}

async function parsePlacesError(res: Response): Promise<never> {
  let payloadText = '';
  let errorStatus = '';
  let errorMessage = '';
  try {
    payloadText = await res.text();
    const parsed = JSON.parse(payloadText);
    errorStatus = parsed?.error?.status || '';
    errorMessage = parsed?.error?.message || '';
  } catch {
    errorMessage = payloadText || `Places API error (${res.status})`;
  }

  if (res.status === 429 || errorStatus === 'RESOURCE_EXHAUSTED') {
    throw new GooglePlacesQuotaError(errorMessage || 'Google Maps Platform quota reached.');
  }

  throw new Error(errorMessage || `Google Places request failed (${res.status})`);
}

export async function searchGooglePlaces(textQuery: string): Promise<GooglePlaceCandidate[]> {
  const apiKey = getServerMapsApiKey();
  const fieldMask = [
    'places.id',
    'places.displayName',
    'places.formattedAddress',
    'places.rating',
    'places.userRatingCount',
    'places.googleMapsUri',
    'places.googleMapsLinks',
  ].join(',');

  const res = await fetch(`${PLACES_API_BASE}/places:searchText`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
      'X-Goog-Maps-Solution-ID': SOLUTION_ID,
    },
    body: JSON.stringify({
      textQuery: textQuery.trim(),
      pageSize: 6,
    }),
  });

  if (!res.ok) {
    await parsePlacesError(res);
  }

  const data = (await res.json()) as {
    places?: Array<{
      id?: string;
      displayName?: { text?: string };
      formattedAddress?: string;
      rating?: number;
      userRatingCount?: number;
      googleMapsUri?: string;
      googleMapsLinks?: {
        reviewsUri?: string;
        writeAReviewUri?: string;
        placeUri?: string;
      };
    }>;
  };

  return (data.places ?? [])
    .filter((p) => Boolean(p.id))
    .map((p) => ({
      place_id: p.id!,
      name: p.displayName?.text || 'Unnamed Place',
      formatted_address: p.formattedAddress || '',
      rating: typeof p.rating === 'number' ? p.rating : null,
      user_rating_count: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
      google_maps_uri: p.googleMapsUri || p.googleMapsLinks?.placeUri || null,
      reviews_uri: p.googleMapsLinks?.reviewsUri || null,
      write_a_review_uri: p.googleMapsLinks?.writeAReviewUri || null,
    }));
}

export async function fetchGooglePlaceReviews(placeId: string): Promise<GooglePlaceDetailsResult> {
  const apiKey = getServerMapsApiKey();
  const sanitizedId = placeId.trim();
  if (!/^[A-Za-z0-9_-]{8,200}$/.test(sanitizedId)) {
    throw new Error('Invalid Google Place ID format');
  }

  const fieldMask = [
    'id',
    'displayName',
    'formattedAddress',
    'rating',
    'userRatingCount',
    'googleMapsUri',
    'googleMapsLinks',
    'reviews',
  ].join(',');

  const res = await fetch(`${PLACES_API_BASE}/places/${encodeURIComponent(sanitizedId)}`, {
    method: 'GET',
    headers: {
      'Content-Type': 'application/json',
      'X-Goog-Api-Key': apiKey,
      'X-Goog-FieldMask': fieldMask,
      'X-Goog-Maps-Solution-ID': SOLUTION_ID,
    },
  });

  if (!res.ok) {
    await parsePlacesError(res);
  }

  const data = (await res.json()) as {
    id?: string;
    displayName?: { text?: string };
    formattedAddress?: string;
    rating?: number;
    userRatingCount?: number;
    googleMapsUri?: string;
    googleMapsLinks?: {
      reviewsUri?: string;
      writeAReviewUri?: string;
      placeUri?: string;
    };
    reviews?: Array<{
      name?: string;
      rating?: number;
      text?: { text?: string };
      originalText?: { text?: string };
      authorAttribution?: {
        displayName?: string;
        uri?: string;
        photoUri?: string;
      };
      publishTime?: string;
      relativePublishTimeDescription?: string;
      googleMapsUri?: string;
    }>;
  };

  const reviews: GooglePlaceReview[] = (data.reviews ?? []).map((r, idx) => {
    const rawText = r.originalText?.text || r.text?.text || '';
    const externalId =
      r.name || `${sanitizedId}::${r.publishTime || idx}::${r.authorAttribution?.displayName || 'anon'}`;
    return {
      external_id: externalId,
      rating: typeof r.rating === 'number' ? Math.max(1, Math.min(5, Math.round(r.rating))) : 3,
      text: rawText.trim(),
      author_name: r.authorAttribution?.displayName || null,
      author_uri: r.authorAttribution?.uri || null,
      author_photo_uri: r.authorAttribution?.photoUri || null,
      review_uri: r.googleMapsUri || null,
      relative_time: r.relativePublishTimeDescription || null,
      publish_time: r.publishTime || new Date().toISOString(),
    };
  });

  return {
    place_id: data.id || sanitizedId,
    name: data.displayName?.text || '',
    formatted_address: data.formattedAddress || null,
    rating: typeof data.rating === 'number' ? data.rating : null,
    user_rating_count: typeof data.userRatingCount === 'number' ? data.userRatingCount : null,
    google_maps_uri: data.googleMapsUri || data.googleMapsLinks?.placeUri || null,
    reviews_uri: data.googleMapsLinks?.reviewsUri || null,
    write_a_review_uri: data.googleMapsLinks?.writeAReviewUri || null,
    reviews,
  };
}
