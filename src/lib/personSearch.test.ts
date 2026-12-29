import { describe, expect, it } from 'vitest';
import { fold, matchScore, searchPeople } from './personSearch';

const people = [
  { name: 'Maya Chen', extra: 'Queens, New York' },
  { name: 'Miguel Reyes', extra: 'Ponce, Puerto Rico' },
  { name: 'Tomás Reyes', extra: 'Ponce, Puerto Rico' },
  { name: 'Ana Reyes', extra: 'Miami, Florida' },
  { name: 'Mei Chen', extra: 'San Francisco, California' },
];
const names = (q: string) => searchPeople(q, people).map((p) => p.name);

describe('person search', () => {
  it('folds accents, case and apostrophes', () => {
    expect(fold("  José  O’Neil ")).toBe('jose oneil');
  });
  it('matches the start of any word, ignoring accents', () => {
    expect(names('tom')).toEqual(['Tomás Reyes']);
    expect(names('tomas')).toEqual(['Tomás Reyes']);
    expect(names('reyes')).toEqual(['Ana Reyes', 'Miguel Reyes', 'Tomás Reyes']);
    expect(names('chen')).toEqual(['Maya Chen', 'Mei Chen']);
  });
  it('needs every typed word to match', () => {
    expect(names('m chen')).toEqual(['Maya Chen', 'Mei Chen']);
    expect(names('ma ch')).toEqual(['Maya Chen']);
    expect(names('maya reyes')).toEqual([]);
  });
  it('ranks first-name and exact matches higher, and also searches places', () => {
    expect(names('m')[0]).toMatch(/^M/);
    expect(names('ponce')).toEqual(['Miguel Reyes', 'Tomás Reyes']);
    expect(matchScore('maya chen', people[0])).toBeGreaterThan(matchScore('maya', people[0]));
  });
  it('returns nothing for an empty query and respects the limit', () => {
    expect(names('  ')).toEqual([]);
    expect(searchPeople('r', people, 2)).toHaveLength(2);
  });
});
