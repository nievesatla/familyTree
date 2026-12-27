import type { FamilyGraph } from './graph';

/**
 * Who you can see, measured from "you" (the person record linked to your
 * account). Kinship is counted through a common ancestor:
 *
 *   common ancestor depth d (how far up from you), and
 *   k steps down from that ancestor to the relative.
 *
 *   d=1 siblings, d=2 first cousins, d=3 second cousins, d=4 third cousins.
 *   The relative's generation relative to you is k - d (negative = older).
 *
 * Defaults encode Alex's MVP rule:
 *   - Blood relatives: up to third cousins (common ancestor up to 4 levels
 *     up), within 3 generations above or below you.
 *   - In-laws (your partner's blood relatives): up to second cousins
 *     (common ancestor up to 3 levels above your partner), same generation
 *     as you only, plus your partner's parents and grandparents.
 *   - Your partner(s) and the partners of your visible blood relatives are
 *     shown so that children connect to both parents.
 *   - "Connector" people are ancestors outside the window that are needed to
 *     draw the line to someone visible (for example the great-great-
 *     grandparents shared with a third cousin). They show as faded name-only
 *     nodes. Turn them off with showConnectors: false.
 *
 * The same window applies everywhere in the app: what you can see, and
 * which records you can edit (with an editor role on their tree).
 */
export interface VisibilityRules {
  bloodAncestorDepth: number;
  bloodGenerationWindow: number;
  inLawAncestorDepth: number;
  inLawGenerationWindow: number;
  /** Your partner's direct ancestors shown as full in-laws (2 = parents and grandparents). */
  inLawAncestorsShown: number;
  showRelativesPartners: boolean;
  showConnectors: boolean;
}

export const DEFAULT_RULES: VisibilityRules = {
  bloodAncestorDepth: 4,
  bloodGenerationWindow: 3,
  inLawAncestorDepth: 3,
  inLawGenerationWindow: 0,
  inLawAncestorsShown: 2,
  showRelativesPartners: true,
  showConnectors: true,
};

export type VisibleKind =
  | 'self'
  | 'blood'
  | 'partner'
  | 'inlaw'
  | 'relativePartner'
  | 'connector';

/**
 * In-law styling rule: your partner, your partner's relatives, and the
 * partners of your blood relatives all married into (or were born outside)
 * your bloodline, so they are drawn as in-laws.
 */
export function isMarriedIn(kind: VisibleKind): boolean {
  return kind === 'partner' || kind === 'inlaw' || kind === 'relativePartner';
}

export interface VisiblePerson {
  id: string;
  generation: number; // 0 = your generation, -1 = parents, +1 = children
  kind: VisibleKind;
  label: string; // "1st cousin once removed", "Sister-in-law (by partner)"...
}

interface Walk {
  depth: Map<string, number>;
  /** For each reached node, the node we came from (towards the start). */
  via: Map<string, string>;
}

function walk(
  graph: FamilyGraph,
  start: string,
  maxDepth: number,
  next: (id: string) => Iterable<string>,
): Walk {
  const depth = new Map<string, number>([[start, 0]]);
  const via = new Map<string, string>();
  let frontier = [start];
  for (let d = 1; d <= maxDepth && frontier.length; d++) {
    const nextFrontier: string[] = [];
    for (const id of frontier) {
      for (const n of next(id)) {
        if (depth.has(n) || !graph.nodes.has(n)) continue;
        depth.set(n, d);
        via.set(n, id);
        nextFrontier.push(n);
      }
    }
    frontier = nextFrontier;
  }
  return { depth, via };
}

const up = (g: FamilyGraph) => (id: string) => g.nodes.get(id)?.parents ?? [];
const down = (g: FamilyGraph) => (id: string) => g.nodes.get(id)?.children ?? [];

function pathTo(w: Walk, id: string): string[] {
  const out: string[] = [];
  let cur: string | undefined = id;
  while (cur !== undefined) {
    out.push(cur);
    cur = w.via.get(cur);
  }
  return out; // id ... start
}

const ORDINALS = ['', '1st', '2nd', '3rd', '4th', '5th', '6th'];
const greats = (n: number) => (n <= 0 ? '' : n === 1 ? 'great-' : `${n}x great-`);
const removed = (n: number) =>
  n === 0 ? '' : n === 1 ? ' once removed' : n === 2 ? ' twice removed' : ` ${n}x removed`;

/** English label for common ancestor d levels up, k levels down. */
export function kinshipLabel(d: number, k: number): string {
  const label = rawLabel(d, k);
  return label[0].toUpperCase() + label.slice(1);
}

function rawLabel(d: number, k: number): string {
  if (d === 0 && k === 0) return 'You';
  if (d === 0) return k === 1 ? 'Child' : `${greats(k - 2)}grandchild`;
  if (k === 0) return d === 1 ? 'Parent' : `${greats(d - 2)}grandparent`;
  if (d === 1 && k === 1) return 'Sibling';
  if (k === 1) return d === 2 ? 'Aunt/Uncle' : `${greats(d - 3)}great-aunt/uncle`;
  if (d === 1) return k === 2 ? 'Niece/Nephew' : `${greats(k - 3)}grandniece/nephew`;
  const degree = Math.min(d, k) - 1;
  return `${ORDINALS[degree] ?? `${degree}th`} cousin${removed(Math.abs(d - k))}`;
}

interface Found {
  generation: number;
  d: number;
  k: number;
  ancestorWalk: Walk;
  ancestor: string;
  downWalk: Walk;
}

function relativesOf(
  graph: FamilyGraph,
  base: string,
  ancestorDepth: number,
  window: number,
): Map<string, Found> {
  const ancestors = walk(graph, base, ancestorDepth, up(graph));
  const found = new Map<string, Found>();
  // Closest common ancestors first, so the nearest kinship wins.
  const byDepth = [...ancestors.depth].sort((a, b) => a[1] - b[1]);
  for (const [ancestor, d] of byDepth) {
    const downWalk = walk(graph, ancestor, d + window, down(graph));
    for (const [rel, k] of downWalk.depth) {
      const generation = k - d;
      if (Math.abs(generation) > window || found.has(rel)) continue;
      found.set(rel, { generation, d, k, ancestorWalk: ancestors, ancestor, downWalk });
    }
  }
  return found;
}

export function computeVisibility(
  graph: FamilyGraph,
  selfId: string,
  rules: VisibilityRules = DEFAULT_RULES,
): Map<string, VisiblePerson> {
  const visible = new Map<string, VisiblePerson>();
  if (!graph.nodes.has(selfId)) return visible;

  const connectors = new Map<string, number>(); // id -> generation
  const addConnectorPath = (f: Found, rel: string, baseGeneration: number) => {
    if (!rules.showConnectors) return;
    // Up from the base person to the common ancestor, then down to rel.
    const upPath = pathTo(f.ancestorWalk, f.ancestor); // ancestor ... base
    upPath.forEach((id, i) => {
      connectors.set(id, baseGeneration - (f.d - i));
    });
    const downPath = pathTo(f.downWalk, rel); // rel ... ancestor
    downPath.forEach((id, i) => {
      connectors.set(id, baseGeneration + f.generation - i);
    });
  };

  // You and your blood relatives.
  const blood = relativesOf(graph, selfId, rules.bloodAncestorDepth, rules.bloodGenerationWindow);
  for (const [id, f] of blood) {
    visible.set(id, {
      id,
      generation: f.generation,
      kind: id === selfId ? 'self' : 'blood',
      label: kinshipLabel(f.d, f.k),
    });
    if (f.d > rules.bloodGenerationWindow) addConnectorPath(f, id, 0);
  }

  // Your partner(s) and their relatives (in-laws).
  const partners = [...(graph.nodes.get(selfId)?.partners ?? [])];
  for (const partner of partners) {
    if (!visible.has(partner)) {
      visible.set(partner, { id: partner, generation: 0, kind: 'partner', label: 'Spouse / partner' });
    }
    const ancestors = walk(graph, partner, rules.inLawAncestorsShown, up(graph));
    for (const [id, d] of ancestors.depth) {
      if (d === 0 || visible.has(id)) continue;
      visible.set(id, { id, generation: -d, kind: 'inlaw', label: `${kinshipLabel(d, 0)}-in-law` });
    }
    const inlaws = relativesOf(graph, partner, rules.inLawAncestorDepth, rules.inLawGenerationWindow);
    for (const [id, f] of inlaws) {
      if (visible.has(id)) continue;
      visible.set(id, {
        id,
        generation: f.generation,
        kind: 'inlaw',
        label: `${kinshipLabel(f.d, f.k)}-in-law`,
      });
      addConnectorPath(f, id, 0);
    }
  }

  // Partners of your blood relatives (aunt's husband, sibling's wife...).
  if (rules.showRelativesPartners) {
    for (const [id, f] of blood) {
      if (id === selfId) continue;
      for (const p of graph.nodes.get(id)?.partners ?? []) {
        if (visible.has(p)) continue;
        visible.set(p, {
          id: p,
          generation: f.generation,
          kind: 'relativePartner',
          label: `Partner of ${graph.nodes.get(id)?.primary.firstName ?? 'relative'}`,
        });
      }
    }
  }

  for (const [id, generation] of connectors) {
    if (visible.has(id)) continue;
    visible.set(id, { id, generation, kind: 'connector', label: 'Connects the family' });
  }

  return visible;
}
