// Search tokens let Firestore do simple "starts with" name search with an
// array-contains query, without a search service.

export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // strip accents: "Muñoz" -> "munoz"
    .toLowerCase()
    .replace(/[^a-z0-9\s'-]/g, ' ')
    .trim();
}

/**
 * Every prefix (2+ characters) of each name word, plus the full name.
 * "Ana María" -> ["an", "ana", "ma", "mar", "mari", "maria", "ana maria", ...]
 */
export function searchTokens(firstName: string, lastName: string): string[] {
  const words = normalize(`${firstName} ${lastName}`)
    .split(/[\s'-]+/)
    .filter(Boolean);
  const tokens = new Set<string>();
  for (const word of words) {
    for (let i = 2; i <= Math.min(word.length, 20); i++) {
      tokens.add(word.slice(0, i));
    }
  }
  const full = words.join(' ');
  if (full) tokens.add(full);
  return [...tokens].slice(0, 100);
}

/** The single token to query with for what the user typed. */
export function queryToken(input: string): string | null {
  const words = normalize(input).split(/[\s'-]+/).filter(Boolean);
  if (words.length === 0) return null;
  if (words.length === 1) {
    const w = words[0].slice(0, 20);
    return w.length >= 2 ? w : null;
  }
  return words.join(' ');
}

/** Client-side match, used for people in trees you already belong to. */
export function matchesQuery(firstName: string, lastName: string, input: string): boolean {
  const token = queryToken(input);
  if (!token) return false;
  return searchTokens(firstName, lastName).includes(token) ||
    normalize(`${firstName} ${lastName}`).includes(token);
}
