/** Renders shared navigation, assistant switching and access to account actions. */

import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Menu } from 'lucide-react'
import { CircleUserRound } from './animate-ui/icons/circle-user-round'
import { AnimateIcon } from '@animate-ui/react/icons'
import { Link } from 'react-router-dom'
import { modules, type Module } from '../services/api'

export const moduleRoutes = { tann: '/', mann: '/ayumann' }

function HeaderMenu({ label, icon, className = '', children }: {
  label: string; icon?: ReactNode; className?: string; children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const wrap = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const id = useId()
  const close = () => { setOpen(false); trigger.current?.focus() }
  useEffect(() => {
    if (!open) return
    panel.current?.querySelector<HTMLElement>('button:not(:disabled),a,input,select')?.focus()
    const outside = (event: PointerEvent) => {
      if (!wrap.current?.contains(event.target as Node)) setOpen(false)
    }
    document.addEventListener('pointerdown', outside)
    return () => document.removeEventListener('pointerdown', outside)
  }, [open])
  return <div ref={wrap} className="header-menu relative" onBlur={e => { if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false) }}
    onKeyDown={e => { if (e.key === 'Escape' && open) { e.stopPropagation(); close() } }}>
    <button className={'nav-language ' + className} ref={trigger} aria-label={label}
      aria-expanded={open} aria-controls={id} onClick={() => open ? close() : setOpen(true)}>{icon ?? label}</button>
    <div className="header-popover absolute [inset:calc(100%_+_6px)_0_auto_auto] z-6 w-[14rem] [box-shadow:0_10px_32px_#1e32452a]" ref={panel} id={id} data-open={open} inert={!open}>{children(close)}</div>
  </div>
}

export function Header({ active, last, page, onHistory, onAbout, onLanguage, onUrgent }: {
  active: Module | null; last: Module; page: string; onHistory: () => void; onAbout: () => void;
  onLanguage: () => void; onUrgent: () => void
}) {
  return <header className="site-header fixed z-5 [inset:0_0_auto] h-[var(--header)] flex items-center text-ayu-ink" data-app={!active} data-page={page}>
    <Link className="wordmark no-underline shrink-0 leading-[1] tracking-[-.005em] inline-flex items-center min-h-[44px]" to="/" aria-label="AyuMitra home" data-header-motion="brand"><span className="brand-image block overflow-hidden"><img src="/ayumitra-logo.png" alt="AyuMitra" /></span></Link>
    <nav className="desktop-nav" aria-label="Main navigation" data-header-motion="nav">
      <Link to={moduleRoutes[active ?? last]}>{modules[active ?? last]}</Link>
      <Link to="/medicines" aria-current={page === '/medicines' ? 'page' : undefined}>Medicines</Link>
      <button onClick={onAbout}>About</button>
      <a href="https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback" target="_blank" rel="noopener noreferrer">Contact Us</a>
      <AnimateIcon asChild animateOnHover animation="wave"><Link className="account-icon flex h-9 w-9 aspect-square shrink-0 rounded-full items-center justify-center p-0" aria-label="Profile" to="/profile"><CircleUserRound size={23} animateOnHover animation="wave" /></Link></AnimateIcon>
    </nav>
    <nav className="mobile-nav" aria-label="Main navigation" data-header-motion="nav">
      <Link to={moduleRoutes[active ?? last]}>{modules[active ?? last]}</Link>
      <HeaderMenu label="Open menu" icon={<Menu size={23} />}>{close => <>
        <Link to="/medicines" onClick={close}>Medicines</Link>
        <button onClick={() => { close(); onAbout() }}>About</button>
        <a href="https://mail.google.com/mail/?view=cm&fs=1&to=ayuumitra%40gmail.com&su=AyuMitra%20Feedback" target="_blank" rel="noopener noreferrer">Contact Us</a>
        <Link to="/profile" onClick={close}>Profile</Link>
        <button onClick={() => { close(); onUrgent() }}>Urgent help</button>
      </>}</HeaderMenu>
    </nav>
  </header>
}
