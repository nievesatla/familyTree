import type { FamilyGraph } from './graph';

export const NODE_W = 168;
export const NODE_H = 64;
const H_GAP = 28;
const PARTNER_GAP = 16;
const V_GAP = 90;

export interface Placed {
  id: string;
  x: number; // top-left corner
  y: number;
  generation: number;
}

export interface Edge {
  kind: 'partner' | 'child';
  path: string; // SVG path data
  dim: boolean; // touches a faded node
}

export interface Layout {
  nodes: Map<string, Placed>;
  edges: Edge[];
  width: number;
  height: number;
}

/**
 * Generations for every node reachable from `root` (parents -1, children +1,
 * partners 0). Used by the tree editor view, which shows a whole tree rather
 * than one person's window. Disconnected groups get their own roots.
 */
export function generationsFrom(graph: FamilyGraph, ids: Iterable<string>, root?: string): Map<string, number> {
  const all = [...ids].filter((id) => graph.nodes.has(id));
  const gen = new Map<string, number>();
  const order = root && graph.nodes.has(root) ? [root, ...all.filter((i) => i !== root)] : all;
  const allowed = new Set(all);
  for (const start of order) {
    if (gen.has(start)) continue;
    gen.set(start, 0);
    const queue = [start];
    while (queue.length) {
      const id = queue.shift()!;
      const g = gen.get(id)!;
      const node = graph.nodes.get(id)!;
      const steps: [Iterable<string>, number][] = [
        [node.parents, -1],
        [node.children, 1],
        [node.partners, 0],
      ];
      for (const [list, delta] of steps) {
        for (const n of list) {
          if (!allowed.has(n) || gen.has(n)) continue;
          gen.set(n, g + delta);
          queue.push(n);
        }
      }
    }
  }
  return gen;
}

/** Groups of partners in one row, kept side by side. */
function couplesInRow(graph: FamilyGraph, row: string[]): string[][] {
  const inRow = new Set(row);
  const seen = new Set<string>();
  const units: string[][] = [];
  for (const id of row) {
    if (seen.has(id)) continue;
    const unit: string[] = [];
    const stack = [id];
    while (stack.length) {
      const cur = stack.pop()!;
      if (seen.has(cur)) continue;
      seen.add(cur);
      unit.push(cur);
      for (const p of graph.nodes.get(cur)?.partners ?? []) {
        if (inRow.has(p) && !seen.has(p)) stack.push(p);
      }
    }
    units.push(unit);
  }
  return units;
}

/**
 * Lays visible people out in rows by generation, ordering each row so that
 * children sit under their parents (a few barycenter sweeps), then draws
 * partner and parent-child connectors.
 */
export function layoutFamily(
  graph: FamilyGraph,
  generations: Map<string, number>,
  dimmed: Set<string> = new Set(),
): Layout {
  const gens = [...new Set(generations.values())].sort((a, b) => a - b);
  const rows = new Map<number, string[][]>();
  for (const g of gens) {
    const row = [...generations].filter(([, v]) => v === g).map(([id]) => id);
    row.sort((a, b) => {
      const pa = graph.nodes.get(a)!.primary;
      const pb = graph.nodes.get(b)!.primary;
      return `${pa.lastName} ${pa.firstName}`.localeCompare(`${pb.lastName} ${pb.firstName}`);
    });
    rows.set(g, couplesInRow(graph, row));
  }

  const x = new Map<string, number>();
  const unitWidth = (u: string[]) => u.length * NODE_W + (u.length - 1) * PARTNER_GAP;

  const place = (g: number, desired?: (u: string[]) => number | undefined) => {
    const units = rows.get(g)!;
    if (desired) {
      const keyed = units.map((u, i) => ({ u, key: desired(u) ?? Number.POSITIVE_INFINITY, i }));
      keyed.sort((a, b) => a.key - b.key || a.i - b.i);
      rows.set(g, keyed.map((k) => k.u));
    }
    let cursor = 0;
    for (const u of rows.get(g)!) {
      const want = desired?.(u);
      const left = Math.max(cursor, want !== undefined ? want - unitWidth(u) / 2 : cursor);
      u.forEach((id, i) => x.set(id, left + i * (NODE_W + PARTNER_GAP) + NODE_W / 2));
      cursor = left + unitWidth(u) + H_GAP;
    }
  };

  const center = (ids: Iterable<string>, rowIds: Set<string>) => {
    const xs = [...ids].filter((id) => rowIds.has(id) && x.has(id)).map((id) => x.get(id)!);
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
  };

  gens.forEach((g) => place(g));
  for (let sweep = 0; sweep < 4; sweep++) {
    // Top-down: place each row under its parents.
    for (let i = 1; i < gens.length; i++) {
      const above = new Set(rows.get(gens[i - 1])!.flat());
      place(gens[i], (u) => center(u.flatMap((id) => [...graph.nodes.get(id)!.parents]), above));
    }
    // Bottom-up: center parents over their children.
    for (let i = gens.length - 2; i >= 0; i--) {
      const below = new Set(rows.get(gens[i + 1])!.flat());
      place(gens[i], (u) => center(u.flatMap((id) => [...graph.nodes.get(id)!.children]), below));
    }
  }

  const nodes = new Map<string, Placed>();
  let minX = Infinity;
  let maxX = -Infinity;
  gens.forEach((g, rowIndex) => {
    for (const id of rows.get(g)!.flat()) {
      const cx = x.get(id)!;
      minX = Math.min(minX, cx - NODE_W / 2);
      maxX = Math.max(maxX, cx + NODE_W / 2);
      nodes.set(id, { id, x: cx - NODE_W / 2, y: rowIndex * (NODE_H + V_GAP), generation: g });
    }
  });
  // Shift so the layout starts at x = 0.
  if (Number.isFinite(minX)) {
    for (const n of nodes.values()) n.x -= minX;
  }

  const edges: Edge[] = [];
  const done = new Set<string>();
  for (const n of nodes.values()) {
    const node = graph.nodes.get(n.id)!;
    for (const p of node.partners) {
      const pn = nodes.get(p);
      const key = [n.id, p].sort().join('|');
      if (!pn || done.has(key) || pn.generation !== n.generation) continue;
      done.add(key);
      const [l, r] = n.x < pn.x ? [n, pn] : [pn, n];
      const y = l.y + NODE_H / 2;
      edges.push({ kind: 'partner', path: `M${l.x + NODE_W},${y} L${r.x},${y}`, dim: dimmed.has(n.id) || dimmed.has(p) });
    }
  }
  for (const child of nodes.values()) {
    const parents = [...graph.nodes.get(child.id)!.parents]
      .map((p) => nodes.get(p))
      .filter((p): p is Placed => !!p && p.generation === child.generation - 1);
    if (!parents.length) continue;
    // Two parents who are partners: one line from the middle of the couple.
    const startX = parents.reduce((s, p) => s + p.x + NODE_W / 2, 0) / parents.length;
    const startY = parents[0].y + (parents.length > 1 ? NODE_H / 2 : NODE_H);
    const endX = child.x + NODE_W / 2;
    const endY = child.y;
    const midY = endY - V_GAP / 2;
    edges.push({
      kind: 'child',
      path: `M${startX},${startY} L${startX},${midY} L${endX},${midY} L${endX},${endY}`,
      dim: dimmed.has(child.id) || parents.some((p) => dimmed.has(p.id)),
    });
  }

  return {
    nodes,
    edges,
    width: Number.isFinite(maxX) ? maxX - minX : 0,
    height: gens.length * (NODE_H + V_GAP) - V_GAP,
  };
}
