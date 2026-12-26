import type { FamilyGraph } from './graph';

export const NODE_W = 168;
export const NODE_H = 64;
const H_GAP = 28;
/** Wide enough to show the spouse line and its ring marker between partners. */
export const PARTNER_GAP = 48;
const V_GAP = 110;

export interface Placed {
  id: string;
  x: number; // top-left corner
  y: number;
  generation: number;
}

export interface Edge {
  /** partner: the spouse link. child: one family's line from parents to children. */
  kind: 'partner' | 'child';
  path: string; // SVG path data
  dim: boolean; // touches a faded node
  /** inlaw when the line belongs to someone who married into the family. */
  tone: 'blood' | 'inlaw';
  /** Center of the spouse link, where the ring marker is drawn. */
  marker?: { x: number; y: number };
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
  /** People who married into the family (partners and in-laws). */
  marriedIn: Set<string> = new Set(),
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

  /**
   * Places one row. `desired` gives each person's ideal x (the middle of
   * their parents, or of their children). Couples are kept together, and
   * within a couple each partner sits on the side nearer their own family,
   * so a spouse never ends up between their in-laws and their partner.
   */
  const place = (g: number, desired?: (id: string) => number | undefined) => {
    const units = rows.get(g)!;
    if (desired) {
      const unitKey = (u: string[]) => {
        const xs = u.map(desired).filter((v): v is number => v !== undefined);
        return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
      };
      for (const u of units) {
        const keyed = u.map((id, i) => ({ id, key: desired(id), i }));
        if (keyed.some((k) => k.key !== undefined)) {
          const fallback = unitKey(u)!;
          keyed.sort((a, b) => (a.key ?? fallback) - (b.key ?? fallback) || a.i - b.i);
          u.splice(0, u.length, ...keyed.map((k) => k.id));
        }
      }
      const keyed = units.map((u, i) => ({ u, key: unitKey(u) ?? Number.POSITIVE_INFINITY, i }));
      keyed.sort((a, b) => a.key - b.key || a.i - b.i);
      rows.set(g, keyed.map((k) => k.u));
    }
    let cursor = 0;
    for (const u of rows.get(g)!) {
      const xs = desired ? u.map(desired).filter((v): v is number => v !== undefined) : [];
      const want = xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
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
      place(gens[i], (id) => center(graph.nodes.get(id)!.parents, above));
    }
    // Bottom-up: center parents over their children.
    for (let i = gens.length - 2; i >= 0; i--) {
      const below = new Set(rows.get(gens[i + 1])!.flat());
      place(gens[i], (id) => center(graph.nodes.get(id)!.children, below));
    }
  }

  // Finish top-down, so every row ends up placed under its parents as they
  // finally stand (and each partner on the side of their own parents).
  for (let i = 1; i < gens.length; i++) {
    const above = new Set(rows.get(gens[i - 1])!.flat());
    place(gens[i], (id) => center(graph.nodes.get(id)!.parents, above));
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
  // Spouse links: a solid double line with a ring marker in the middle.
  for (const n of nodes.values()) {
    const node = graph.nodes.get(n.id)!;
    for (const p of node.partners) {
      const pn = nodes.get(p);
      const key = [n.id, p].sort().join('|');
      if (!pn || done.has(key) || pn.generation !== n.generation) continue;
      done.add(key);
      const [l, r] = n.x < pn.x ? [n, pn] : [pn, n];
      const y = l.y + NODE_H / 2;
      const x1 = l.x + NODE_W;
      const x2 = r.x;
      edges.push({
        kind: 'partner',
        path: `M${x1},${y - 3} L${x2},${y - 3} M${x1},${y + 3} L${x2},${y + 3}`,
        dim: dimmed.has(n.id) || dimmed.has(p),
        tone: 'inlaw',
        marker: { x: (x1 + x2) / 2, y },
      });
    }
  }

  // Families: children grouped by their (visible) parents. Each family gets
  // its own horizontal bar at its own height, spanning only its parents'
  // drop point and its children, so lines from different families never
  // merge into one and nobody looks like the child of someone else's parents.
  const families = new Map<string, { parents: Placed[]; children: Placed[] }>();
  for (const child of nodes.values()) {
    const parents = [...graph.nodes.get(child.id)!.parents]
      .map((p) => nodes.get(p))
      .filter((p): p is Placed => !!p && p.generation === child.generation - 1)
      .sort((a, b) => a.x - b.x);
    if (!parents.length) continue;
    const key = parents.map((p) => p.id).join('|');
    const fam = families.get(key) ?? { parents, children: [] };
    fam.children.push(child);
    families.set(key, fam);
  }
  const byGap = new Map<number, { parents: Placed[]; children: Placed[] }[]>();
  for (const fam of families.values()) {
    const g = fam.children[0].generation;
    byGap.set(g, [...(byGap.get(g) ?? []), fam]);
  }
  for (const fams of byGap.values()) {
    const dropX = (f: { parents: Placed[] }) => f.parents.reduce((s, p) => s + p.x + NODE_W / 2, 0) / f.parents.length;
    fams.sort((a, b) => dropX(a) - dropX(b));
    const drops = fams.map(dropX);
    fams.forEach((fam, slot) => {
      const px = dropX(fam);
      // A child's line must never continue straight on from another
      // family's drop line, or the child reads as theirs. Move it aside.
      const childX = (c: Placed) => {
        const mid = c.x + NODE_W / 2;
        const clash = drops.find((d, i) => i !== slot && Math.abs(d - mid) < 18);
        return clash === undefined ? mid : mid + (mid <= clash ? -40 : 40);
      };
      const childY = fam.children[0].y;
      const topY = fam.parents[0].y + (fam.parents.length > 1 ? NODE_H / 2 : NODE_H);
      // Spread the bars of this gap between 20% and 80% of its height.
      const busY = childY - V_GAP * (0.2 + (0.6 * (slot + 0.5)) / fams.length);
      const xs = fam.children.map(childX);
      const minX = Math.min(px, ...xs);
      const maxX = Math.max(px, ...xs);
      const parts = [`M${px},${topY} L${px},${busY}`, `M${minX},${busY} L${maxX},${busY}`];
      for (const cx of xs) parts.push(`M${cx},${busY} L${cx},${childY}`);
      const ids = [...fam.parents, ...fam.children].map((n) => n.id);
      edges.push({
        kind: 'child',
        path: parts.join(' '),
        dim: ids.some((id) => dimmed.has(id)),
        // A family line is the in-law side's when the children married in.
        tone: fam.children.every((c) => marriedIn.has(c.id)) ? 'inlaw' : 'blood',
      });
    });
  }

  return {
    nodes,
    edges,
    width: Number.isFinite(maxX) ? maxX - minX : 0,
    height: gens.length * (NODE_H + V_GAP) - V_GAP,
  };
}
