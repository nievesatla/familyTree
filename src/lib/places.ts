/**
 * "Where they lived" must be a real place, written as
 *   City, Country             (Madrid, Spain)
 *   State, Country            (Ontario, Canada)
 *   City, State, Country      (Queens, New York, United States)
 *
 * Real places come from a place search (OpenStreetMap data through the free
 * Photon service). Offline we can still check the shape and that the last
 * part is a real country, using the country names built into the browser.
 */

const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’'.]/g, '')
    .replace(/\s+/g, ' ')
    .trim();

/** Region codes that aren't countries or territories. */
const NOT_COUNTRIES = new Set(['EU', 'EZ', 'QO', 'UN', 'XA', 'XB', 'ZZ']);

/** Other common names people (and the place search) use for a country. */
const ALIASES: Record<string, string[]> = {
  US: ['USA', 'US', 'United States of America', 'America'],
  GB: ['UK', 'England', 'Scotland', 'Wales', 'Northern Ireland', 'Great Britain'],
  HK: ['Hong Kong'],
  MO: ['Macao', 'Macau'],
  CZ: ['Czech Republic'],
  CI: ['Ivory Coast', 'Côte d’Ivoire', "Cote d'Ivoire"],
  MM: ['Burma'],
  CV: ['Cape Verde'],
  SZ: ['Swaziland'],
  TR: ['Turkey', 'Türkiye'],
  KR: ['Korea', 'Republic of Korea'],
  RU: ['Russian Federation'],
  VA: ['Vatican City', 'Vatican'],
  PS: ['Palestine'],
  CD: ['DR Congo', 'Democratic Republic of the Congo'],
  CG: ['Republic of the Congo'],
};

let countryIndex: Map<string, string> | null = null;

/** Folded country name -> two-letter code. */
function countries(): Map<string, string> {
  if (countryIndex) return countryIndex;
  const map = new Map<string, string>();
  let names: Intl.DisplayNames | null = null;
  try {
    names = new Intl.DisplayNames(['en'], { type: 'region', fallback: 'none' });
  } catch {
    names = null;
  }
  if (names) {
    for (let a = 65; a <= 90; a++)
      for (let b = 65; b <= 90; b++) {
        const code = String.fromCharCode(a, b);
        if (NOT_COUNTRIES.has(code)) continue;
        const name = names.of(code);
        if (name && name !== code) map.set(fold(name), code);
      }
  }
  for (const [code, list] of Object.entries(ALIASES)) for (const n of list) map.set(fold(n), code);
  countryIndex = map;
  return map;
}

export function isCountry(name: string): boolean {
  return countries().has(fold(name));
}

const PART_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’()-]*$/u;

/**
 * Check the shape of a place: 2 or 3 parts separated by commas, words only
 * (no numbers), and the last part a real country.
 */
export function checkPlaceFormat(value: string): string | null {
  const parts = value.split(',').map((p) => p.replace(/\s+/g, ' ').trim());
  if (parts.length < 2 || parts.length > 3 || parts.some((p) => !p))
    return 'Write it as City, Country or City, State, Country.';
  if (parts.some((p) => /\p{N}/u.test(p))) return 'Place can’t have numbers in it.';
  if (parts.some((p) => !PART_RE.test(p))) return 'Place can only use letters, spaces, hyphens, apostrophes and periods.';
  if (!isCountry(parts[parts.length - 1])) return `“${parts[parts.length - 1]}” isn’t a country we know. End with the country.`;
  return null;
}

/** Countries where people normally write the state or province too. */
const WITH_STATE = new Set(['US', 'CA', 'AU', 'MX', 'BR', 'IN']);

export interface PhotonFeature {
  properties: {
    name?: string;
    type?: string;
    city?: string;
    district?: string;
    county?: string;
    state?: string;
    country?: string;
    countrycode?: string;
  };
}

/**
 * Turn a place search result into "City, State, Country" (or a shorter
 * form). Returns null for results that aren't a town, city, region or state.
 */
export function formatPlace(f: PhotonFeature): string | null {
  const p = f.properties;
  const name = p.name?.trim();
  const country = p.country?.trim();
  const code = (p.countrycode ?? '').toUpperCase();
  if (!name || !country) return null;
  const type = p.type ?? '';
  if (type === 'country' || type === 'house' || type === 'street') return null;

  // A territory the search files under another country (Puerto Rico under
  // the United States): use the territory as the country, as people say it.
  const state = p.state?.trim();
  const stateIsCountry = !!state && isCountry(state) && fold(state) !== fold(country);
  const outer = stateIsCountry ? state! : country;

  if (type === 'state') return stateIsCountry ? null : `${name}, ${outer}`;
  if (fold(name) === fold(outer)) return null;
  const middle = !stateIsCountry && state && WITH_STATE.has(code) && fold(state) !== fold(name) ? state : null;
  return middle ? `${name}, ${middle}, ${outer}` : `${name}, ${outer}`;
}

const PHOTON = 'https://photon.komoot.io/api/';
const LAYERS = ['city', 'district', 'locality', 'county', 'state'];

/** Look up real places matching what was typed. */
export async function searchPlaces(query: string, signal?: AbortSignal, fetchImpl: typeof fetch = fetch): Promise<string[]> {
  const q = query.replace(/\s+/g, ' ').trim();
  if (q.length < 2) return [];
  const url = `${PHOTON}?q=${encodeURIComponent(q)}&limit=12&lang=en&${LAYERS.map((l) => `layer=${l}`).join('&')}`;
  const res = await fetchImpl(url, { signal });
  if (!res.ok) throw new Error(`Place search answered ${res.status}`);
  const data = (await res.json()) as { features?: PhotonFeature[] };
  const seen = new Set<string>();
  const out: string[] = [];
  for (const f of data.features ?? []) {
    const label = formatPlace(f);
    if (!label || checkPlaceFormat(label)) continue;
    const key = fold(label);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(label);
    if (out.length >= 6) break;
  }
  return out;
}
