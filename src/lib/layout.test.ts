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

  it('draws one partner line and one line per child', () => {
    expect(layout.edges.filter((e) => e.kind === 'partner')).toHaveLength(1);
    expect(layout.edges.filter((e) => e.kind === 'child')).toHaveLength(2);
  });
});
