import { describe, expect, it } from 'vitest';
import { buildGraph } from './graph';
import { computeVisibility, kinshipLabel } from './kinship';
import { family } from './fixtures.test-helpers';

const k = (id: string) => `t1/${id}`;

function bigFamily() {
  const f = family();
  // Your direct line up to a great-great-great-grandparent (5 levels up).
  f.add('me');
  f.add('mom');
  f.child('mom', 'me');
  f.add('gm');
  f.child('gm', 'mom');
  f.add('ggm');
  f.child('ggm', 'gm');
  f.add('gggm'); // great-great-grandmother: shared with 3rd cousins
  f.child('gggm', 'ggm');
  f.add('ggggm'); // shared with 4th cousins
  f.child('ggggm', 'gggm');

  f.line('mom', 'sister');
  f.line('sister', 'niece', 'grandniece', 'greatgrandniece', 'gggrandniece');
  f.line('gm', 'aunt', 'cousin1');
  f.line('ggm', 'greataunt', 'c2parent', 'cousin2');
  f.line('gggm', 'ggaunt', 'c3gp', 'c3parent', 'cousin3');
  f.line('cousin3', 'cousin3kid', 'cousin3grandkid', 'cousin3greatgrandkid');
  f.line('ggggm', 'x1', 'x2', 'x3', 'x4', 'cousin4');
  f.line('me', 'kid', 'grandkid', 'greatgrandkid', 'gggrandkid');

  // Partners.
  f.add('aunt_husband');
  f.partners('aunt', 'aunt_husband');
  f.add('wife');
  f.partners('me', 'wife');
  f.add('wife_mom');
  f.child('wife_mom', 'wife');
  f.line('wife_mom', 'wife_brother', 'wife_niece');
  f.add('wife_gm');
  f.child('wife_gm', 'wife_mom');
  f.line('wife_gm', 'wife_aunt', 'wife_cousin1');
  f.add('wife_ggm');
  f.child('wife_ggm', 'wife_gm');
  f.line('wife_ggm', 'wife_ga', 'wife_c2p', 'wife_cousin2');
  f.add('wife_gggm');
  f.child('wife_gggm', 'wife_ggm');
  f.line('wife_gggm', 'w1', 'w2', 'w3', 'wife_cousin3');
  return f;
}

describe('computeVisibility (default rules)', () => {
  const f = bigFamily();
  const graph = buildGraph(f.people, f.relationships);
  const vis = computeVisibility(graph, k('me'));
  const kind = (id: string) => vis.get(k(id))?.kind;

  it('shows you and your blood relatives up to 3rd cousins', () => {
    expect(kind('me')).toBe('self');
    for (const id of ['mom', 'gm', 'ggm', 'sister', 'aunt', 'cousin1', 'cousin2', 'cousin3']) {
      expect(kind(id), id).toBe('blood');
    }
    expect(vis.get(k('cousin3'))?.label).toBe('3rd cousin');
  });

  it('hides 4th cousins and anything beyond 3 generations', () => {
    expect(kind('cousin4')).toBeUndefined();
    expect(kind('gggrandkid')).toBeUndefined();
    expect(kind('gggrandniece')).toBeUndefined();
    expect(vis.get(k('cousin3greatgrandkid'))?.generation).toBe(3);
    expect(kind('greatgrandkid')).toBe('blood');
    expect(kind('cousin3grandkid')).toBe('blood');
    expect(vis.get(k('cousin3grandkid'))?.label).toBe('3rd cousin twice removed');
  });

  it('shows the great-great-grandparent shared with 3rd cousins as a connector', () => {
    expect(kind('gggm')).toBe('connector');
    expect(vis.get(k('gggm'))?.generation).toBe(-4);
    expect(kind('ggggm')).toBeUndefined();
  });

  it('shows in-laws up to 2nd cousins, same generation only', () => {
    expect(kind('wife')).toBe('partner');
    expect(kind('wife_brother')).toBe('inlaw');
    expect(kind('wife_cousin1')).toBe('inlaw');
    expect(kind('wife_cousin2')).toBe('inlaw');
    expect(vis.get(k('wife_cousin2'))?.label).toBe('2nd cousin-in-law');
    expect(kind('wife_cousin3')).toBeUndefined();
    expect(kind('wife_niece')).toBeUndefined();
  });

  it("shows your partner's parents and grandparents as in-laws", () => {
    expect(kind('wife_mom')).toBe('inlaw');
    expect(vis.get(k('wife_mom'))?.label).toBe('Parent-in-law');
    expect(vis.get(k('wife_mom'))?.generation).toBe(-1);
    expect(kind('wife_gm')).toBe('inlaw');
    expect(vis.get(k('wife_gm'))?.label).toBe('Grandparent-in-law');
  });

  it("keeps the rest of the in-laws' line only as faded connectors", () => {
    expect(kind('wife_ggm')).toBe('connector');
    expect(kind('wife_c2p')).toBe('connector');
    expect(kind('wife_aunt')).toBe('connector');
    expect(kind('wife_gggm')).toBeUndefined();
  });

  it("shows partners of your blood relatives", () => {
    expect(kind('aunt_husband')).toBe('relativePartner');
    expect(vis.get(k('aunt_husband'))?.generation).toBe(-1);
  });

  it('assigns generations relative to you', () => {
    expect(vis.get(k('gm'))?.generation).toBe(-2);
    expect(vis.get(k('niece'))?.generation).toBe(1);
    expect(vis.get(k('cousin2'))?.generation).toBe(0);
  });

  it('can turn connectors off', () => {
    const strict = computeVisibility(graph, k('me'), {
      bloodAncestorDepth: 4,
      bloodGenerationWindow: 3,
      inLawAncestorDepth: 3,
      inLawGenerationWindow: 0,
      inLawAncestorsShown: 0,
      showRelativesPartners: false,
      showConnectors: false,
    });
    expect(strict.get(k('gggm'))).toBeUndefined();
    expect(strict.get(k('wife_mom'))).toBeUndefined();
    expect(strict.get(k('aunt_husband'))).toBeUndefined();
  });
});

describe('kinshipLabel', () => {
  it.each([
    [0, 1, 'Child'],
    [0, 2, 'Grandchild'],
    [0, 3, 'Great-grandchild'],
    [1, 0, 'Parent'],
    [3, 0, 'Great-grandparent'],
    [4, 0, 'great-great-grandparent'.replace('great-great', '2x great')],
    [1, 1, 'Sibling'],
    [2, 1, 'Aunt/Uncle'],
    [3, 1, 'Great-aunt/uncle'],
    [4, 1, 'Great-great-aunt/uncle'],
    [1, 2, 'Niece/Nephew'],
    [1, 3, 'Grandniece/nephew'],
    [2, 2, '1st cousin'],
    [2, 3, '1st cousin once removed'],
    [4, 4, '3rd cousin'],
    [3, 5, '2nd cousin twice removed'],
  ])('d=%i k=%i -> %s', (d, kk, label) => {
    expect(kinshipLabel(d, kk)).toBe(label);
  });
});

describe('buildGraph merging', () => {
  it('treats linked records in two trees as one person', () => {
    const a = family('A');
    a.add('me', { linkedUid: 'u1' });
    a.add('dad');
    a.child('dad', 'me');
    const b = family('B');
    b.add('me2', { linkedUid: 'u1' });
    b.add('mom');
    b.child('mom', 'me2');
    b.add('grandpa');
    b.child('grandpa', 'mom');
    const c = family('C');
    c.add('grandpa_c');
    c.add('ggp');
    c.child('ggp', 'grandpa_c');
    const graph = buildGraph(
      [...a.people, ...b.people, ...c.people],
      [...a.relationships, ...b.relationships, ...c.relationships],
      [
        {
          id: 'l1', fromTreeId: 'B', fromPersonId: 'grandpa', fromName: '', toTreeId: 'C', toPersonId: 'grandpa_c',
          toName: '', status: 'accepted', requestedBy: 'u1', respondedBy: 'u2',
        },
      ],
    );
    const me = graph.canonical('A/me')!;
    expect(graph.canonical('B/me2')).toBe(me);
    const vis = computeVisibility(graph, me);
    expect(vis.get(graph.canonical('A/dad')!)?.label).toBe('Parent');
    expect(vis.get(graph.canonical('B/mom')!)?.label).toBe('Parent');
    expect(vis.get(graph.canonical('C/ggp')!)?.label).toBe('Great-grandparent');
  });

  it('ignores pending links', () => {
    const a = family('A');
    a.add('x');
    const b = family('B');
    b.add('y');
    const graph = buildGraph([...a.people, ...b.people], [], [
      { id: 'l', fromTreeId: 'A', fromPersonId: 'x', fromName: '', toTreeId: 'B', toPersonId: 'y', toName: '', status: 'pending', requestedBy: 'u', respondedBy: null },
    ]);
    expect(graph.canonical('A/x')).not.toBe(graph.canonical('B/y'));
  });
});
