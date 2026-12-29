import { describe, expect, it, vi } from 'vitest';
import { checkPlaceFormat, formatPlace, isCountry, searchPlaces } from './places';

describe('countries', () => {
  it('knows real countries and common other names, but not made-up ones', () => {
    for (const c of ['Spain', 'United States', 'USA', 'Puerto Rico', 'Canada', 'Dominican Republic', 'UK', 'Türkiye', 'Mexico'])
      expect(isCountry(c), c).toBe(true);
    for (const c of ['Narnia', 'Europe', 'Unknown Region', 'New York']) expect(isCountry(c), c).toBe(false);
  });
});

describe('place format', () => {
  it('accepts City, Country / State, Country / City, State, Country', () => {
    for (const p of ['Madrid, Spain', 'Ponce, Puerto Rico', 'Ontario, Canada', 'Queens, New York, United States', 'Mayagüez, Puerto Rico'])
      expect(checkPlaceFormat(p), p).toBeNull();
  });
  it('rejects one part, too many parts, numbers and made-up countries', () => {
    expect(checkPlaceFormat('Spain')).toMatch(/City, Country/);
    expect(checkPlaceFormat('Astoria, Queens, New York, United States')).toMatch(/City, Country/);
    expect(checkPlaceFormat('Queens, New York 11105, United States')).toMatch(/numbers/);
    expect(checkPlaceFormat('Queens, New York')).toMatch(/isn’t a country/);
    expect(checkPlaceFormat('Gotham, Narnia')).toMatch(/isn’t a country/);
    expect(checkPlaceFormat('Ponce, , Puerto Rico')).toMatch(/City, Country/);
  });
});

describe('formatting search results', () => {
  it('adds the state for the US and similar countries, not elsewhere', () => {
    expect(formatPlace({ properties: { name: 'Queens', type: 'district', state: 'New York', country: 'United States', countrycode: 'US' } })).toBe(
      'Queens, New York, United States',
    );
    expect(formatPlace({ properties: { name: 'Madrid', type: 'city', state: 'Community of Madrid', country: 'Spain', countrycode: 'ES' } })).toBe('Madrid, Spain');
    expect(formatPlace({ properties: { name: 'Ontario', type: 'state', country: 'Canada', countrycode: 'CA' } })).toBe('Ontario, Canada');
  });
  it('uses Puerto Rico as the country when the search files it under the United States', () => {
    expect(formatPlace({ properties: { name: 'Ponce', type: 'city', state: 'Puerto Rico', country: 'United States', countrycode: 'US' } })).toBe(
      'Ponce, Puerto Rico',
    );
  });
  it('skips countries alone, streets and houses', () => {
    expect(formatPlace({ properties: { name: 'Spain', type: 'country', country: 'Spain' } })).toBeNull();
    expect(formatPlace({ properties: { name: 'Main St', type: 'street', country: 'United States' } })).toBeNull();
  });
});

describe('searchPlaces', () => {
  it('turns results into unique, well-formed labels', async () => {
    const features = [
      { properties: { name: 'Ponce', type: 'city', state: 'Puerto Rico', country: 'United States', countrycode: 'US' } },
      { properties: { name: 'Ponce', type: 'city', state: 'Puerto Rico', country: 'United States', countrycode: 'US' } },
      { properties: { name: 'Ponce de Leon', type: 'city', state: 'Florida', country: 'United States', countrycode: 'US' } },
      { properties: { name: 'Spain', type: 'country', country: 'Spain' } },
    ];
    const fetchImpl = vi.fn(async (_url: string) => new Response(JSON.stringify({ features }), { status: 200 }));
    expect(await searchPlaces('ponce', undefined, fetchImpl as unknown as typeof fetch)).toEqual([
      'Ponce, Puerto Rico',
      'Ponce de Leon, Florida, United States',
    ]);
    expect(String(fetchImpl.mock.calls[0][0])).toContain('q=ponce');
  });
  it('asks nothing for one letter and reports a failed lookup', async () => {
    const fetchImpl = vi.fn(async (_url: string) => new Response('', { status: 503 }));
    expect(await searchPlaces('p', undefined, fetchImpl as unknown as typeof fetch)).toEqual([]);
    await expect(searchPlaces('ponce', undefined, fetchImpl as unknown as typeof fetch)).rejects.toThrow(/503/);
  });
});
