import type { PersonInput, Relationship } from './types';

/**
 * Checks for the person form and for new relationships. Messages are written
 * to show next to the field. Each check returns null when the value is fine.
 */

export const NAME_MAX = 50;
export const PLACE_MAX = 100;

/** Collapse runs of spaces and trim, so "  Maya   Chen " saves as "Maya Chen". */
export const tidy = (s: string) => s.replace(/\s+/g, ' ').trim();

// Letters in any language (including accents), plus the marks names use:
// spaces, hyphens, apostrophes and periods (Mary-Kate, O'Brien, Jr.).
const NAME_RE = /^[\p{L}\p{M}][\p{L}\p{M} .'’-]*$/u;
// Places also allow commas, digits, parentheses and slashes: "Ponce, Puerto Rico", "Queens (NY)".
const PLACE_RE = /^[\p{L}\p{M}\p{N} .,'’()/&-]+$/u;

export function checkName(value: string, label: 'First name' | 'Last name'): string | null {
  const v = tidy(value);
  if (!v) return `${label} is needed.`;
  if (v.length > NAME_MAX) return `${label} can be at most ${NAME_MAX} characters.`;
  if (/\p{N}/u.test(v)) return `${label} can't have numbers in it.`;
  if (!NAME_RE.test(v)) return `${label} can only use letters, spaces, hyphens, apostrophes and periods.`;
  if (/[-.'’]{2,}/u.test(v)) return `${label} has punctuation marks in a row.`;
  return null;
}

export function checkPlace(value: string): string | null {
  const v = tidy(value);
  if (!v) return null; // optional
  if (v.length < 2) return 'Place needs at least 2 characters, like a town or country.';
  if (v.length > PLACE_MAX) return `Place can be at most ${PLACE_MAX} characters.`;
  if (!/\p{L}/u.test(v)) return 'Place needs a name, not only numbers or symbols.';
  if (!PLACE_RE.test(v)) return 'Place can use letters, numbers, spaces and , . - \' ( ) / &.';
  if (/^[,.\-/&]|[,\-/&]$/.test(v)) return 'Place starts or ends with a stray mark.';
  return null;
}

export type PersonErrors = Partial<Record<'firstName' | 'lastName' | 'livedIn', string>>;

export function checkPerson(input: PersonInput): PersonErrors {
  const errors: PersonErrors = {};
  const first = checkName(input.firstName, 'First name');
  const last = checkName(input.lastName, 'Last name');
  const place = checkPlace(input.livedIn);
  if (first) errors.firstName = first;
  if (last) errors.lastName = last;
  if (place) errors.livedIn = place;
  return errors;
}

export type RelationKind = 'parent' | 'child' | 'partner';

/**
 * Can `otherId` become this person's parent, child or partner? Blocks
 * yourself, repeats, a third parent, and anything that would make someone
 * their own ancestor.
 */
export function checkRelationship(
  kind: RelationKind,
  personId: string,
  otherId: string,
  relationships: Relationship[],
  nameOf: (id: string) => string,
): string | null {
  if (!otherId) return 'Pick someone first.';
  if (otherId === personId) return 'Someone can’t be their own relative.';
  const other = nameOf(otherId);
  const me = nameOf(personId);
  const parentsOf = (id: string) => relationships.filter((r) => r.type === 'parent' && r.toId === id).map((r) => r.fromId);
  const childrenOf = (id: string) => relationships.filter((r) => r.type === 'parent' && r.fromId === id).map((r) => r.toId);
  const partners = relationships.some(
    (r) => r.type === 'partner' && ((r.fromId === personId && r.toId === otherId) || (r.fromId === otherId && r.toId === personId)),
  );
  const reach = (start: string, next: (id: string) => string[]) => {
    const seen = new Set<string>();
    const stack = [...next(start)];
    while (stack.length) {
      const id = stack.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      stack.push(...next(id));
    }
    return seen;
  };

  if (kind === 'parent') {
    const parents = parentsOf(personId);
    if (parents.includes(otherId)) return `${other} is already ${me}'s parent.`;
    if (reach(personId, childrenOf).has(otherId)) return `${other} is ${me}'s descendant, so can't be their parent.`;
    if (parents.length >= 2) return `${me} already has two parents.`;
    if (partners) return `${other} is ${me}'s partner, so can't be their parent.`;
  }
  if (kind === 'child') {
    if (childrenOf(personId).includes(otherId)) return `${other} is already ${me}'s child.`;
    if (reach(personId, parentsOf).has(otherId)) return `${other} is ${me}'s ancestor, so can't be their child.`;
    if (parentsOf(otherId).length >= 2) return `${other} already has two parents.`;
    if (partners) return `${other} is ${me}'s partner, so can't be their child.`;
  }
  if (kind === 'partner') {
    if (partners) return `${other} is already ${me}'s partner.`;
    if (parentsOf(personId).includes(otherId) || childrenOf(personId).includes(otherId))
      return `${other} is ${me}'s parent or child, so can't be their partner.`;
  }
  return null;
}
