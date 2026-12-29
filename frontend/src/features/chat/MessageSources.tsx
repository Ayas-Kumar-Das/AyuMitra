// Shows the clinical references attached to an AyuTann reply. The chat dialog uses it to
// display source excerpts and links where the user can read more.

/** Shows only cited AyuTann references in a keyboard-accessible disclosure.
 * The answer and voice payload stay separate from the reference excerpts.
 */
import { useId, useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';
import { BookOpen } from '../../components/animate-ui/icons/AnimatedIcons';
import type { Module, Reply } from '../../services/api';
import { citedSources, nhsAttribution, referenceLink } from './reply-references';
import { NhsCredit } from './NhsCredit';

export function MessageSources({
  module,
  reply,
  actions,
}: {
  module: Module;
  reply: Reply;
  actions?: ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const sources = citedSources(reply);
  if (module !== 'tann' || !sources.length) return null;
  return (
    <div className="message-sources max-w-[min(62ch,_100%)] min-w-0 text-ayu-deep">
      <div className="source-actions-row">
        <button
          type="button"
          className="sources-toggle inline-flex items-center gap-[.4rem] min-h-[36px] p-[.3rem_.65rem] text-ayu-deep text-[.8rem]"
          aria-expanded={open}
          aria-controls={id}
          onClick={() => setOpen((value) => !value)}
        >
          <BookOpen size={14} />
          Sources ({sources.length})
          <ChevronDown
            size={14}
            aria-hidden="true"
            className={open ? 'sources-chevron is-open' : 'sources-chevron'}
          />
        </button>
        {actions}
      </div>
      <div id={id} hidden={!open} className="sources-panel leading-[1.6] [overflow-wrap:anywhere]">
        <ol>
          {sources.map((source) => {
            const link = referenceLink(source.url, source.page, source.documentId);
            const nhs = nhsAttribution(source.rights);
            const location =
              Number.isInteger(source.page) && Number(source.page) > 0
                ? 'Page ' + source.page
                : null;
            return (
              <li key={source.id}>
                <strong>{source.title}</strong>
                {location && (
                  <span className="source-location inline-block p-[.1rem_.45rem] [background:#e2ebe7] rounded-[.3rem] text-[.75rem]">
                    {location}
                  </span>
                )}
                {nhs && (
                  <>
                    {source.section && <p className="m-0 text-xs">{source.section}</p>}
                    <blockquote className="m-0 text-sm whitespace-pre-line">
                      {source.excerpt}
                    </blockquote>
                    <NhsCredit attribution={nhs} url={source.url} />
                  </>
                )}
                {link && !nhs && (
                  <a
                    href={link.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[#02456d]/20 bg-[#f4f7f8] px-3 py-1 text-xs font-medium text-[#02456d] no-underline hover:bg-[#e5eef2]"
                  >
                    {link.label}
                  </a>
                )}
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
