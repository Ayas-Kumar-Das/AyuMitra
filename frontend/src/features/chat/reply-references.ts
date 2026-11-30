// Cleans reference markers out of reply text and builds safe links to cited pages. The shared
// chat uses it to display replies, and AyuTann uses it to show clinical references.

/** Selects references actually cited in a reply and removes internal IDs from
 * answer text before display, copying or voice playback. No source text is changed.
 */
import type { Reply } from '../../services/api';

export function cleanReplyText(text: string) {
  return text
    .replace(/[ \t]*\[ref:[^\]\r\n]*\]/gi, '')
    .replace(/[ \t]*\[ref:[^\]\r\n]*$/gi, '')
    .trim();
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

// Allow only public web URL schemes. Preserve existing fragments and query strings.
export function referenceLink(url?: string | null, page?: number, documentId?: string) {
  if (documentId && /^[A-Za-z0-9_-]{1,140}$/.test(documentId)) {
    const hasPage = Number.isInteger(page) && Number(page) > 0;
    return {
      href:
        '/api/dev/ayu/documents/' +
        encodeURIComponent(documentId) +
        '/pdf' +
        (hasPage ? '#page=' + page : ''),
      label: hasPage ? 'Open source PDF (Page ' + page + ')' : 'Open official guideline',
    };
  }
  if (!url) return null;
  try {
    const target = new URL(url);
    if (!['https:', 'http:'].includes(target.protocol)) return null;
    const pdf = /\.pdf$/i.test(target.pathname);
    const hasPage = Number.isInteger(page) && Number(page) > 0;
    if (pdf && hasPage && !target.hash) target.hash = 'page=' + page;
    return {
      href: target.href,
      label: pdf && hasPage ? 'Open source PDF (Page ' + page + ')' : 'Open official guideline',
    };
  } catch {
    return null;
  }
}
