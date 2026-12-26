import { personKey, type Person, type PersonLink, type Relationship } from './types';

/**
 * One human in the merged family graph. Several person records (from
 * different trees) can be the same human, joined by accepted links or by
 * belonging to the same signed-in user.
 */
export interface FamilyNode {
  id: string; // canonical person key, "treeId/personId"
  primary: Person;
  records: Person[];
  parents: Set<string>;
  children: Set<string>;
  partners: Set<string>;
}

export interface FamilyGraph {
  nodes: Map<string, FamilyNode>;
  /** Maps any "treeId/personId" to its canonical node id. */
  canonical: (key: string) => string | undefined;
}

class UnionFind {
  private parent = new Map<string, string>();
  find(x: string): string {
    let root = this.parent.get(x) ?? x;
    if (root !== x) {
      root = this.find(root);
      this.parent.set(x, root);
    }
    return root;
  }
  union(a: string, b: string) {
    const ra = this.find(a);
    const rb = this.find(b);
    if (ra === rb) return;
    // Deterministic: the smaller key wins, so ids are stable between renders.
    if (ra < rb) this.parent.set(rb, ra);
    else this.parent.set(ra, rb);
  }
}

export function buildGraph(
  people: Person[],
  relationships: Relationship[],
  links: PersonLink[] = [],
  /** Prefer records from this tree as the displayed "primary" record. */
  preferTreeId?: string,
): FamilyGraph {
  const uf = new UnionFind();
  const known = new Set(people.map((p) => personKey(p.treeId, p.id)));

  for (const link of links) {
    if (link.status !== 'accepted') continue;
    const a = personKey(link.fromTreeId, link.fromPersonId);
    const b = personKey(link.toTreeId, link.toPersonId);
    if (known.has(a) && known.has(b)) uf.union(a, b);
  }
  const byUser = new Map<string, string>();
  for (const p of people) {
    if (!p.linkedUid) continue;
    const key = personKey(p.treeId, p.id);
    const first = byUser.get(p.linkedUid);
    if (first) uf.union(first, key);
    else byUser.set(p.linkedUid, key);
  }

  const nodes = new Map<string, FamilyNode>();
  for (const p of people) {
    const id = uf.find(personKey(p.treeId, p.id));
    let node = nodes.get(id);
    if (!node) {
      node = { id, primary: p, records: [], parents: new Set(), children: new Set(), partners: new Set() };
      nodes.set(id, node);
    }
    node.records.push(p);
    if (preferTreeId && p.treeId === preferTreeId && node.primary.treeId !== preferTreeId) {
      node.primary = p;
    }
  }

  for (const r of relationships) {
    const a = uf.find(personKey(r.treeId, r.fromId));
    const b = uf.find(personKey(r.treeId, r.toId));
    const na = nodes.get(a);
    const nb = nodes.get(b);
    if (!na || !nb || a === b) continue;
    if (r.type === 'parent') {
      na.children.add(b);
      nb.parents.add(a);
    } else {
      na.partners.add(b);
      nb.partners.add(a);
    }
  }

  return {
    nodes,
    canonical: (key) => (known.has(key) ? uf.find(key) : undefined),
  };
}
