import { describe, expect, it } from 'vitest';
import type { Relationship } from './types';
import { checkName, checkPerson, checkPlace, checkRelationship, tidy } from './validation';

describe('names', () => {
  it('accepts real-world names', () => {
    for (const n of ['Maya', 'Mary-Kate', "O'Brien", 'O’Neil', 'José', 'Nguyễn', 'De la Cruz', 'Jr.', '김'])
      expect(checkName(n, 'First name'), n).toBeNull();
  });
  it('rejects empty, numbers, symbols, doubled marks and long names', () => {
    expect(checkName('   ', 'First name')).toMatch(/needed/);
    expect(checkName('Maya2', 'First name')).toMatch(/numbers/);
    expect(checkName('Maya!', 'First name')).toMatch(/only use/);
    expect(checkName('-Maya', 'First name')).toMatch(/only use/);
    expect(checkName('Ma--ya', 'First name')).toMatch(/in a row/);
    expect(checkName('a'.repeat(51), 'Last name')).toMatch(/at most 50/);
  });
});

describe('places', () => {
  it('accepts common places and allows blank', () => {
    for (const p of ['', 'Ponce, Puerto Rico', 'Queens (NY)', 'St. Paul', 'Astoria, Queens, NY 11105', 'Trinidad & Tobago'])
      expect(checkPlace(p), p).toBeNull();
  });
  it('rejects junk', () => {
    expect(checkPlace('x')).toMatch(/at least 2/);
    expect(checkPlace('12345')).toMatch(/needs a name/);
    expect(checkPlace('Ponce; DROP')).toMatch(/can use/);
    expect(checkPlace('Ponce,')).toMatch(/stray/);
    expect(checkPlace('a'.repeat(101))).toMatch(/at most 100/);
  });
});

it('checkPerson collects every field error and tidy collapses spaces', () => {
  expect(checkPerson({ firstName: '', lastName: 'Chen2', livedIn: '!', isLiving: true })).toEqual({
    firstName: expect.any(String),
    lastName: expect.any(String),
    livedIn: expect.any(String),
  });
  expect(tidy('  Maya   Chen ')).toBe('Maya Chen');
});

describe('relationships', () => {
  const rel = (type: 'parent' | 'partner', fromId: string, toId: string): Relationship =>
    ({ id: `${type}_${fromId}_${toId}`, type, fromId, toId }) as Relationship;
  // grandma -> mom -> kid; mom + dad partners, dad -> kid
  const rels = [rel('parent', 'grandma', 'mom'), rel('parent', 'mom', 'kid'), rel('parent', 'dad', 'kid'), rel('partner', 'mom', 'dad')];
  const name = (id: string) => id;
  const check = (kind: 'parent' | 'child' | 'partner', a: string, b: string) => checkRelationship(kind, a, b, rels, name);

  it('allows a sensible new link', () => {
    expect(check('parent', 'dad', 'grandpa')).toBeNull();
    expect(check('child', 'mom', 'kid2')).toBeNull();
    expect(check('partner', 'kid', 'someone')).toBeNull();
  });
  it('blocks self, repeats, a third parent and loops', () => {
    expect(check('partner', 'mom', 'mom')).toMatch(/own relative/);
    expect(check('parent', 'kid', 'mom')).toMatch(/already/);
    expect(check('parent', 'kid', 'grandma')).toMatch(/two parents/);
    expect(check('parent', 'grandma', 'kid')).toMatch(/descendant/);
    expect(check('child', 'kid', 'grandma')).toMatch(/ancestor/);
    expect(check('child', 'grandma', 'kid')).toMatch(/two parents/);
    expect(check('partner', 'dad', 'mom')).toMatch(/already/);
    expect(check('partner', 'mom', 'kid')).toMatch(/parent or child/);
    expect(check('parent', 'mom', 'dad')).toMatch(/partner/);
  });
});
