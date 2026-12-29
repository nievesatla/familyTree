/**
 * Type-to-search over a list of people: accent- and case-insensitive, matching
 * the start of any word in the name, with closer matches first.
 */

/** "José  Núñez" -> "jose nunez". */
export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

export interface Searchable {
  /** Name shown and matched, e.g. "Maya Chen". */
  name: string;
  /** Extra text that also matches, e.g. a place. Weighted below the name. */
  extra?: string;
}

/**
 * Score how well `query` matches. Higher is better; 0 means no match.
 * Every word typed must match the start of some word (name or extra).
 */
export function matchScore(query: string, item: Searchable): number {
  const q = fold(query);
  if (!q) return 0;
  const name = fold(item.name);
  const nameWords = name.split(' ');
  const extraWords = item.extra ? fold(item.extra).split(/[ ,()/]+/).filter(Boolean) : [];
  let score = 0;
  for (const word of q.split(' ')) {
    const inName = nameWords.findIndex((w) => w.startsWith(word));
    if (inName >= 0) {
      score += nameWords[inName] === word ? 30 : 20; // whole word beats prefix
      if (inName === 0) score += 5; // first name first
      continue;
    }
    if (extraWords.some((w) => w.startsWith(word))) {
      score += 5;
      continue;
    }
    return 0;
  }
  if (name.startsWith(q)) score += 15;
  if (name === q) score += 25;
  return score;
}

export function searchPeople<T extends Searchable>(query: string, items: T[], limit = 8): T[] {
  return items
    .map((item) => ({ item, score: matchScore(query, item) }))
    .filter((x) => x.score > 0)
    .sort((a, b) => b.score - a.score || a.item.name.localeCompare(b.item.name))
    .slice(0, limit)
    .map((x) => x.item);
}
