// Cleans reference markers out of reply text and builds safe links to cited pages. The shared
// chat uses it to display replies, and AyuTann uses it to show clinical references.

/** Selects references actually cited in a reply and removes internal IDs from
 * answer text before display, copying or voice playback. No source text is changed.
 */
import type { Reply } from '../../services/api';

export function cleanReplyText(text: string) {
  return (
    text
      .replace(/[ \t]*\[ref:[^\]\r\n]*\]/gi, '')
      .replace(/[ \t]*\[ref:[^\]\r\n]*$/gi, '')
      // The hidden "how soon to get care" tag, whole or still arriving at the end of a stream.
      .replace(/\s*\[(?:urgency|danger):[^\]\r\n]*\]/gi, '')
      .replace(/\s*\[d[a-z]{0,5}(?::[a-z]*)?$/i, '')
      .replace(/\s*\[(?:u(?:r(?:g(?:e(?:n(?:c(?:y(?::[a-z]*)?)?)?)?)?)?)?)?$/i, '')
      // AyuTann's tap-to-answer choices, and any hidden tag whose name is still arriving.
      .replace(/\s*\[choices:[^\]]*(?:\]|$)/gi, '')
      .replace(/\s*\[c[a-z]{0,6}$/i, '')
      // AyuTann's hidden ranking of likely causes, whole or still arriving.
      .replace(/\s*\[causes:[^\]]*(?:\]|$)/gi, '')
      // AyuMann's hidden body-language tag for the 3D figure, handled the same way.
      .replace(/\s*\[gesture:[^\]\r\n]*\]/gi, '')
      .replace(/\s*\[g(?:e(?:s(?:t(?:u(?:r(?:e(?::[a-z]*)?)?)?)?)?)?)?$/i, '')
      // Sound marks and the feeling in a voice reply, which only the voice should receive.
      .replace(/[ \t]*\[(?:giggle|laugh|chuckle|sigh|gasp|pause|short pause)s?\]/gi, '')
      .replace(/\s*\[voice:[^\]]*(?:\]|$)/gi, '')
      .replace(
        /\s*\[(?:v[a-z]{0,4}|gi[a-z]{0,4}|ga[a-z]{0,2}|l[a-z]{0,4}|s[a-z ]{0,10}|p[a-z]{0,4})$/i,
        '',
      )
      // The hidden mark AyuMann adds after asking about something it remembered.
      .replace(/\s*\[asked\]/gi, '')
      .replace(/\s*\[a(?:s(?:k(?:e(?:d)?)?)?)?$/i, '')
      .trim()
  );
}

/** The same reply without bold marks, for copying, screen readers and speech. */
export const plainReplyText = (text: string) => text.replace(/\*\*([^*\n]+)\*\*/gu, '$1');

/**
 * Sources are worth showing only on replies that explain something. A short reply that is
 * mostly a follow-up question (for example "Since when? Any fever?") gets no sources list.
 */
export function showsSources(reply: Reply) {
  if (!citedSources(reply).length) return false;
  const text = cleanReplyText(reply.text).trim();
  const sentences = text.split(/(?<=[.!?।])\s+/u).filter(Boolean);
  const statements = sentences.filter((sentence) => !/[?]\s*$/u.test(sentence));
  return statements.length >= 2 || (statements.length === 1 && statements[0].length >= 220);
}

export function citedSources(reply: Reply) {
  const cited = new Set(
    reply.citations?.map((source) => source.id) ?? reply.evidence?.citedIds ?? [],
  );
  const seen = new Set<string>();
  return (reply.citations ?? reply.evidence?.sources ?? []).filter((source) => {
    if (!cited.has(source.id) || seen.has(source.id)) return false;
    seen.add(source.id);
    return true;
  });
}

/** The attribution for text copied unchanged from the NHS website, or null for other sources. */
export const nhsAttribution = (rights?: string | null) =>
  /^Information from the NHS website as at \d{6}/u.exec(rights ?? '')?.[0] ?? null;

// Allow only public web URL schemes. Preserve existing fragments and query strings.
export function referenceLink(url?: string | null, page?: number, documentId?: string) {
  const hasPage = Number.isInteger(page) && Number(page) > 0;
  const label = hasPage ? 'Open source PDF (Page ' + page + ') ↗' : 'Open official guideline ↗';
  if (url) {
    try {
      const target = new URL(url);
      if (!['https:', 'http:'].includes(target.protocol)) return null;
      if (hasPage && !target.hash) target.hash = 'page=' + page;
      return { href: target.href, label };
    } catch {
      return null;
    }
  }
  if (!documentId || !/^[A-Za-z0-9_-]{1,140}$/.test(documentId)) return null;
  return {
    href:
      '/api/dev/ayu/documents/' +
      encodeURIComponent(documentId) +
      '/pdf' +
      (hasPage ? '#page=' + page : ''),
    label,
  };
}
