/** Text compared without case or accents: "eloise" finds "Éloïse". */
export function fold(text: string) {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase();
}

/**
 * Whether every word typed is found in one of the fields, in any order:
 * "ozturk yusuf" finds Yusuf Ozturk (056).
 */
export function matchesSearch(fields: Array<string | null | undefined>, query: string) {
  const words = fold(query).split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = fold(fields.filter(Boolean).join(" "));
  return words.every((w) => text.includes(w));
}
