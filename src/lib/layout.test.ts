import { describe, expect, it } from 'vitest';
import { buildGraph } from './graph';
import { generationsFrom, layoutFamily, NODE_W } from './layout';
import { family } from './fixtures.test-helpers';

describe('layoutFamily', () => {
  const f = family();
  f.add('dad');
  f.add('mom');
  f.partners('dad', 'mom');
  f.line('dad', 'kid1');
  f.child('mom', 'kid1');
  f.add('kid2');
  f.child('dad', 'kid2');
  f.child('mom', 'kid2');
  const graph = buildGraph(f.people, f.relationships);
  const gens = generationsFrom(graph, graph.nodes.keys(), 't1/kid1');
  const layout = layoutFamily(graph, gens);

  it('puts parents one row above children', () => {
    expect(gens.get('t1/dad')).toBe(-1);
    expect(layout.nodes.get('t1/dad')!.y).toBeLessThan(layout.nodes.get('t1/kid1')!.y);
  });

  it('does not overlap people in a row', () => {
    const a = layout.nodes.get('t1/kid1')!;
    const b = layout.nodes.get('t1/kid2')!;
    expect(Math.abs(a.x - b.x)).toBeGreaterThanOrEqual(NODE_W);
  });

  it('draws one spouse link and one family line for both children', () => {
    const partner = layout.edges.filter((e) => e.kind === 'partner');
    expect(partner).toHaveLength(1);
    expect(partner[0].marker).toBeDefined();
    const family = layout.edges.filter((e) => e.kind === 'child');
    expect(family).toHaveLength(1);
    expect(family[0].tone).toBe('blood');
  });
});

describe('in-laws in the sample family (as Jordan)', async () => {
  const { sampleFamily } = await import('../data/localBackend');
  const { computeVisibility, isMarriedIn } = await import('./kinship');
  const d = sampleFamily();
  const graph = buildGraph(Object.values(d.people), Object.values(d.relationships), Object.values(d.links), 'reyes');
  const vis = computeVisibility(graph, graph.canonical('reyes/jordan')!);
  const gens = new Map([...vis.values()].map((v) => [v.id, v.generation]));
  const marriedIn = new Set([...vis.values()].filter((v) => isMarriedIn(v.kind)).map((v) => v.id));
  const layout = layoutFamily(graph, gens, new Set(), marriedIn);
  const at = (key: string) => layout.nodes.get(graph.canonical(key)!)!;
  const cx = (key: string) => at(key).x + NODE_W / 2;
  const busYs = (path: string) => [...path.matchAll(/M[\d.]+,([\d.]+) L[\d.]+,\1/g)].map((m) => Number(m[1]));

  it("puts Maya on the side of Jordan nearer her own parents", () => {
    const mayaParents = (cx('chen/wei') + cx('chen/grace')) / 2;
    const jordanParents = (cx('reyes/luis') + cx('reyes/elena')) / 2;
    const mayaSide = Math.sign(cx('reyes/maya') - cx('reyes/jordan'));
    expect(mayaSide).toBe(Math.sign(mayaParents - jordanParents));
  });

  it("draws Maya's line from her own parents, in the in-law style", () => {
    const mayaX = cx('reyes/maya');
    const lines = layout.edges.filter((e) => e.kind === 'child' && e.path.includes(`M${mayaX},`));
    expect(lines).toHaveLength(1);
    expect(lines[0].tone).toBe('inlaw');
    const drop = (cx('chen/wei') + cx('chen/grace')) / 2;
    expect(lines[0].path.startsWith(`M${drop},`)).toBe(true);
  });

  it('gives every family between two rows its own bar height', () => {
    const byRow = new Map<number, number[]>();
    for (const e of layout.edges.filter((e) => e.kind === 'child')) {
      const childY = Number(/L[\d.]+,([\d.]+)$/.exec(e.path)![1]);
      const bar = busYs(e.path)[0];
      byRow.set(childY, [...(byRow.get(childY) ?? []), bar]);
    }
    for (const bars of byRow.values()) expect(new Set(bars).size).toBe(bars.length);
  });

  it("never lines a child's line up with another family's drop line", () => {
    const fams = layout.edges.filter((e) => e.kind === 'child');
    const drops = fams.map((e) => Number(/^M([\d.]+),/.exec(e.path)![1]));
    const rowOf = fams.map((e) => Number(/,([\d.]+)$/.exec(e.path)![1]));
    fams.forEach((e, i) => {
      const verticals = [...e.path.matchAll(/M([\d.]+),[\d.]+ L\1,[\d.]+/g)].slice(1).map((m) => Number(m[1]));
      for (const v of verticals)
        for (const [j, d] of drops.entries()) if (j !== i && rowOf[j] === rowOf[i]) expect(Math.abs(v - d)).toBeGreaterThanOrEqual(18);
    });
  });

  it('marks the spouse link between Jordan and Maya', () => {
    const y = at('reyes/jordan').y + 32;
    const spouse = layout.edges.find((e) => e.kind === 'partner' && e.marker?.y === y && Math.abs(e.marker.x - (cx('reyes/jordan') + cx('reyes/maya')) / 2) < 1);
    expect(spouse).toBeDefined();
  });
});
