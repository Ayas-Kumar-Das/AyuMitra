// Bottom tab bar for phones: the four main places in AyuMitra plus a "More" sheet for the
// About, contact, FAQ and legal pages. Desktop keeps the pill navigation in the header.

/** Phone navigation shaped like an app tab bar, so a future app can reuse the same layout. */
import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { CircleUserRound, HeartHandshake, HeartPulse, Menu, Pill, X } from 'lucide-react';

const tabs = [
  { to: '/', label: 'AyuTann', icon: HeartPulse },
  { to: '/ayumann', label: 'AyuMann', icon: HeartHandshake },
  { to: '/medicines', label: 'Medicines', icon: Pill },
  { to: '/profile', label: 'Profile', icon: CircleUserRound },
] as const;

const contact =
  'https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback';

export function MobileTabBar({
  page,
  onAbout,
  onFaq,
  onPrivacy,
  onTerms,
}: {
  page: string;
  onAbout: () => void;
  onFaq: () => void;
  onPrivacy: () => void;
  onTerms: () => void;
}) {
  const [more, setMore] = useState(false);
  const sheet = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!more) return;
    sheet.current?.querySelector<HTMLElement>('button, a')?.focus();
    const key = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setMore(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [more]);
  const choose = (action: () => void) => () => {
    setMore(false);
    action();
  };

  return (
    <>
      <nav className="mobile-tabbar" aria-label="Main navigation">
        {tabs.map(({ to, label, icon: Icon }) => {
          const current = page === to;
          return (
            <Link
              key={to}
              to={to}
              className="mobile-tab"
              aria-current={current ? 'page' : undefined}
            >
              <Icon size={22} strokeWidth={current ? 2.2 : 1.8} aria-hidden="true" />
              <span>{label}</span>
            </Link>
          );
        })}
        <button
          ref={trigger}
          type="button"
          className="mobile-tab"
          aria-expanded={more}
          aria-controls="mobile-more-sheet"
          onClick={() => setMore((open) => !open)}
        >
          <Menu size={22} strokeWidth={1.8} aria-hidden="true" />
          <span>More</span>
        </button>
      </nav>
      {more && (
        <div className="mobile-sheet-backdrop" onClick={() => setMore(false)}>
          <div
            ref={sheet}
            id="mobile-more-sheet"
            className="mobile-sheet"
            role="dialog"
            aria-label="More"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mobile-sheet-head">
              <span>More</span>
              <button type="button" aria-label="Close" onClick={() => setMore(false)}>
                <X size={20} aria-hidden="true" />
              </button>
            </div>
            <button type="button" onClick={choose(onAbout)}>
              About AyuMitra
            </button>
            <a
              href={contact}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => setMore(false)}
            >
              Contact us
            </a>
            <button type="button" onClick={choose(onFaq)}>
              FAQs
            </button>
            <button type="button" onClick={choose(onPrivacy)}>
              Privacy Policy
            </button>
            <button type="button" onClick={choose(onTerms)}>
              Terms &amp; Conditions
            </button>
          </div>
        </div>
      )}
    </>
  );
}
