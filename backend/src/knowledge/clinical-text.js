// Cleans up spacing and layout noise in text extracted from clinical documents. The AyuTann
// search and indexing code use it to prepare readable guideline excerpts.

/** Cleans clinical excerpts without discarding negations, units or line boundaries. */
// Remove only standalone page-number/decorative lines, preserving medical words,
// negations, units and line boundaries. Horizontal padding is not clinical data.
export function cleanClinicalExcerpt(text) {
  return text
    .replace(/\f/g, '')
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\s*(?:page\s+\d+(?:\s*(?:of|\/)\s*\d+)?|\d+\s+of\s+\d+)\s*$/i.test(line) &&
        !/^\s*[-_=]{3,}\s*$/.test(line),
    )
    .join('\n')
    .replace(/[ \t]{3,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}
