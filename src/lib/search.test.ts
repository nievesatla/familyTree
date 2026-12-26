import { describe, expect, it } from 'vitest';
import { matchesQuery, queryToken, searchTokens } from './search';

describe('search tokens', () => {
  it('strips accents and builds prefixes', () => {
    const t = searchTokens('José', 'Muñoz');
    expect(t).toContain('jo');
    expect(t).toContain('jose');
    expect(t).toContain('mun');
    expect(t).toContain('jose munoz');
  });
  it('builds the query token', () => {
    expect(queryToken('  MUÑ ')).toBe('mun');
    expect(queryToken('j')).toBeNull();
    expect(queryToken('Jose Munoz')).toBe('jose munoz');
  });
  it('matches client-side', () => {
    expect(matchesQuery('Ana María', 'Nieves', 'mari')).toBe(true);
    expect(matchesQuery('Ana', 'Nieves', 'zz')).toBe(false);
  });
});
