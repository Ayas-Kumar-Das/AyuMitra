// Shows the site navigation and connects users to assistant, medicine and profile screens.

import PillNav from './PillNav.jsx';
import GlassSurface from './GlassSurface.jsx';
/** Renders shared navigation, assistant switching and access to account actions. */

import {
  useEffect,
  useId,
  useRef,
  useState,
  type ComponentProps,
  type ReactNode,
} from 'react';
import { Menu, PhoneCall } from 'lucide-react';
import { CircleUserRound } from './animate-ui/icons/circle-user-round';
import { Link } from 'react-router-dom';
import { modules, type Module } from '../services/api';

export const moduleRoutes = { tann: '/', mann: '/ayumann' };

const supportCompose =
  'https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback';

/** Let React Bits render and animate each item while preserving SPA links. */
function PillLink({ href, ...props }: ComponentProps<'a'> & { href: string }) {
  if (href === supportCompose)
    return <a {...props} href={href} target="_blank" rel="noopener noreferrer" />;
  return (
    <Link
      {...props}
      to={href}
      className={
        props['aria-label'] === 'Profile'
          ? props.className + ' account-icon'
          : props.className
      }
    />
  );
}

function HeaderMenu({
  label,
  icon,
  className = '',
  children,
}: {
  label: string;
  icon?: ReactNode;
  className?: string;
  children: (close: () => void) => ReactNode;
}) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => {
    setOpen(false);
    trigger.current?.focus();
  };
  useEffect(() => {
    if (!open) return;
    panel.current
      ?.querySelector<HTMLElement>('button:not(:disabled),a,input,select')
      ?.focus();
    const outside = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false);
    };
    document.addEventListener('pointerdown', outside);
    return () => document.removeEventListener('pointerdown', outside);
  }, [open]);
  return (
    <div
      ref={wrap}
      className="header-menu relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape' && open) {
          e.stopPropagation();
          close();
        }
      }}
    >
      <button
        className={'nav-language ' + className}
        ref={trigger}
        aria-label={label}
        aria-expanded={open}
        aria-controls={id}
        onClick={() => (open ? close() : setOpen(true))}
      >
        {icon ?? label}
      </button>
      <div
        className="header-popover absolute [inset:calc(100%_+_6px)_0_auto_auto] z-6 w-[14rem] [box-shadow:0_10px_32px_#1e32452a]"
        ref={panel}
        id={id}
        data-open={open}
        inert={!open}
      >
        {children(close)}
      </div>
    </div>
  );
}

export function Header({
  active,
  last,
  page,
  onAbout,
  onUrgent,
}: {
  active: Module | null;
  last: Module;
  page: string;
  onHistory: () => void;
  onAbout: () => void;
  onLanguage: () => void;
  onUrgent: () => void;
}) {
  return (
    <header
      className="site-header fixed z-5 [inset:0_0_auto] h-[var(--header)] flex items-center text-ayu-ink"
      data-app={!active}
      data-page={page}
    >
      <Link
        className="wordmark no-underline shrink-0 leading-[1] tracking-[-.005em] inline-flex items-center min-h-[44px]"
        to="/"
        aria-label="AyuMitra home"
        data-header-motion="brand"
      >
        <span className="brand-image block overflow-hidden">
          <img src="/ayumitra-logo.png" alt="AyuMitra" />
        </span>
      </Link>
      <div className="header-pills" data-header-motion="nav">
        <GlassSurface
          className="nav-glass"
          width="max-content"
          height={46}
          borderRadius={23}
          backgroundOpacity={0.14}
          distortionScale={-180}
          displace={0.5}
        >
          <PillNav
            logo={null}
            className="ayu-pill-nav"
            ariaLabel="Main navigation"
            theme="light"
            layout="joined"
            surface="glass"
            collapse="never"
            itemStyle="pill"
            hoverEffect="fill"
            indicator="dot"
            activeHref={
              page === '/medicines' || page === '/profile'
                ? page
                : moduleRoutes[active ?? last]
            }
            linkComponent={PillLink}
            items={[
              { label: modules[active ?? last], href: moduleRoutes[active ?? last] },
              { label: 'Medicines', href: '/medicines' },
              { label: 'About' },
              { label: 'Contact Us', href: supportCompose },
              {
                label: '',
                ariaLabel: 'Profile',
                staticHover: true,
                href: '/profile',
                icon: <CircleUserRound size={21} animateOnHover animation="wave" />,
              },
            ]}
            onItemClick={(item) => {
              if (!item.href) onAbout();
            }}
          />
        </GlassSurface>
      </div>
      <button type="button" className="mobile-urgent" onClick={onUrgent}>
        <PhoneCall size={15} aria-hidden="true" />
        Urgent help
      </button>
      <nav className="mobile-nav" aria-label="Main navigation" data-header-motion="nav">
        <Link to={moduleRoutes[active ?? last]}>{modules[active ?? last]}</Link>
        <HeaderMenu label="Open menu" icon={<Menu size={23} />}>
          {(close) => (
            <>
              <Link to="/medicines" onClick={close}>
                Medicines
              </Link>
              <button
                onClick={() => {
                  close();
                  onAbout();
                }}
              >
                About
              </button>
              <a
                href="https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback"
                target="_blank"
                rel="noopener noreferrer"
              >
                Contact Us
              </a>
              <Link to="/profile" onClick={close}>
                Profile
              </Link>
              <button
                onClick={() => {
                  close();
                  onUrgent();
                }}
              >
                Urgent help
              </button>
            </>
          )}
        </HeaderMenu>
      </nav>
    </header>
  );
}
