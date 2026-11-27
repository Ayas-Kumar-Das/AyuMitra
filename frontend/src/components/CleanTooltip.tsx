// Pill tooltips use the top layer so modal dialogs cannot obscure them.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
export function CleanTooltip({
  label,
  shortcut,
  children,
}: {
  label: string;
  shortcut?: string;
  children: ReactNode;
}) {
  return (
    <span className="clean-tooltip-anchor" data-tooltip={label} data-shortcut={shortcut}>
      {children}
    </span>
  );
}
export function CleanTooltipLayer() {
  const [tip, setTip] = useState<{
    label: string;
    shortcut?: string;
    x: number;
    y: number;
    side?: string;
  } | null>(null);
  const tooltip = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    try {
      const element = tooltip.current;
      if (!element || !tip) return;
      if (!element.matches(':popover-open')) element.showPopover();
      if (tip.side === 'left' || tip.side === 'right') {
        const left = tip.side === 'left' ? tip.x - element.offsetWidth : tip.x;
        const room = left >= 8 ? left : tip.x + 60;
        element.style.left =
          Math.max(8, Math.min(innerWidth - element.offsetWidth - 8, room)) + 'px';
        return;
      }
      const half = element.offsetWidth / 2;
      element.style.left =
        Math.max(half + 8, Math.min(innerWidth - half - 8, tip.x)) + 'px';
    } catch {
      /* Fixed-position fallback on older browsers. */
    }
  }, [tip]);
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>,
      active: Element | null = null;
    const hide = () => {
      clearTimeout(timer);
      active = null;
      setTip(null);
    };
    const show = (event: Event) => {
      if (event instanceof PointerEvent && event.pointerType !== 'mouse') return;
      const node = event.target as Element;
      const target =
        node.closest<HTMLElement>('[data-tooltip]') ||
        node.closest<HTMLElement>('button[aria-label],a[aria-label]');
      if (!target || target === active) return;
      if (node.closest('[data-tooltip-disabled]')) {
        hide();
        return;
      }
      active = target;
      clearTimeout(timer);
      const anchor = target.matches('button,a')
          ? target
          : target.querySelector('button,a') || target,
        r = anchor.getBoundingClientRect();
      const side = target.dataset.tooltipSide;
      timer = setTimeout(
        () =>
          setTip({
            side,
            label: target.dataset.tooltip || target.getAttribute('aria-label') || '',
            shortcut: target.dataset.shortcut,
            x:
              side === 'left'
                ? r.left - 10
                : side === 'right'
                  ? r.right + 10
                  : r.x + r.width / 2,
            y: side
              ? r.y + r.height / 2
              : r.bottom + 42 > innerHeight
                ? r.top - 38
                : r.bottom + 8,
          }),
        150,
      );
    };
    const leave = (event: Event) => {
      if (event instanceof PointerEvent && active?.contains(event.relatedTarget as Node))
        return;
      hide();
    };
    document.addEventListener('pointerover', show);
    document.addEventListener('focusin', show);
    document.addEventListener('pointerout', leave);
    for (const name of ['focusout', 'pointerdown', 'scroll', 'keydown'])
      document.addEventListener(name, hide, true);
    return () => {
      hide();
      document.removeEventListener('pointerover', show);
      document.removeEventListener('focusin', show);
      document.removeEventListener('pointerout', leave);
      for (const name of ['focusout', 'pointerdown', 'scroll', 'keydown'])
        document.removeEventListener(name, hide, true);
    };
  }, []);
  return tip
    ? createPortal(
        <span
          ref={tooltip}
          popover="manual"
          role="tooltip"
          data-side={tip.side}
          data-motion-off={Boolean(document.querySelector('[data-motion-off="true"]'))}
          className="clean-tooltip"
          style={{ left: tip.x, top: tip.y }}
        >
          {tip.label}
          {tip.shortcut && <kbd>{tip.shortcut}</kbd>}
        </span>,
        document.body,
      )
    : null;
}
