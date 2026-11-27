// Animates separate SVG paths while preserving upright, recognizable icon geometry.
import { motion, useReducedMotion } from 'motion/react';
import {
  Image as ImageIcon,
  FileText as FileTextIcon,
  Pause as PauseIcon,
  Play as PlayIcon,
  Square as SquareIcon,
  X as XIcon,
  Check as CheckIcon,
  BookOpen as BookOpenIcon,
  ExternalLink as ExternalLinkIcon,
  type LucideIcon,
} from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode } from 'react';
type Props = { size?: number; active?: boolean };
const spring = { type: 'spring' as const, stiffness: 320, damping: 25 };
// Watch the whole owning button so its padded edges trigger the same feedback as the SVG.
function useButtonMotion() {
  const ref = useRef<SVGSVGElement | null>(null);
  const [state, setState] = useState('rest');
  useEffect(() => {
    const button = ref.current?.closest('button,a');
    if (!button) return;
    const enter = (event: Event) => {
      setState(
        event instanceof PointerEvent && event.pointerType !== 'mouse' ? 'rest' : 'hover',
      );
    };
    const rest = () => setState('rest'),
      press = () => setState('press');
    const handlers: [string, EventListener][] = [
      ['pointerenter', enter],
      ['pointerleave', rest],
      ['focus', enter],
      ['blur', rest],
      ['pointerdown', press],
      ['pointerup', enter],
      ['pointercancel', rest],
    ];
    handlers.forEach(([name, handler]) => button.addEventListener(name, handler));
    return () =>
      handlers.forEach(([name, handler]) => button.removeEventListener(name, handler));
  }, []);
  return { ref, state };
}
function Frame({ size = 20, active = false, children }: Props & { children: ReactNode }) {
  const { ref, state } = useButtonMotion();
  const reduced =
    useReducedMotion() || Boolean(document.querySelector('[data-motion-off="true"]'));
  return (
    <motion.svg
      ref={ref}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.7}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      className="block shrink-0 overflow-visible"
      initial={false}
      animate={reduced ? 'rest' : state !== 'rest' ? state : active ? 'active' : 'rest'}
    >
      {children}
    </motion.svg>
  );
}
const lift = {
  rest: { y: 0 },
  hover: { y: -2.5, transition: spring },
  press: { y: -3, transition: spring },
};
export function Upload(props: Props) {
  return (
    <Frame {...props}>
      <path d="M4 15v5h16v-5" />
      <motion.path variants={lift} d="m7 8 5-5 5 5" />
      <motion.line variants={lift} x1="12" y1="3" x2="12" y2="16" />
    </Frame>
  );
}
export function Send(props: Props) {
  return (
    <Frame {...props}>
      <motion.path
        variants={{
          rest: { x: 0, y: 0, opacity: 1 },
          hover: { x: 2, y: -2, transition: spring },
          press: { x: 4, y: -4, opacity: 0.6, transition: { duration: 0.12 } },
        }}
        d="m21 3-7 18-4-8-8-4 19-6Zm-11 10 6-6"
      />
    </Frame>
  );
}
export function Mic(props: Props) {
  return (
    <Frame {...props}>
      <motion.rect
        variants={{
          rest: { y: 0, scaleY: 1 },
          hover: { y: -2, transition: spring },
          active: {
            y: [0, -1, 0],
            scaleY: [1, 1.1, 1],
            transition: { duration: 1.2, repeat: Infinity },
          },
        }}
        x="9"
        y="2"
        width="6"
        height="12"
        rx="3"
        style={{ transformOrigin: '12px 8px' }}
      />
      <path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8" />
    </Frame>
  );
}
export function AudioLines(props: Props) {
  return (
    <Frame {...props}>
      {[4, 8, 12, 16, 20].map((x, i) => (
        <motion.line
          key={x}
          x1={x}
          x2={x}
          y1={7 - (i % 3)}
          y2={17 + (i % 3)}
          style={{ transformOrigin: `${x}px 12px` }}
          variants={{
            rest: { scaleY: 1 },
            hover: {
              scaleY: [0.65, 1.2, 0.85, 1],
              transition: { duration: 0.65, delay: i * 0.06 },
            },
            active: {
              scaleY: [0.6, 1.25, 0.8, 0.6],
              transition: { duration: 0.9, delay: i * 0.08, repeat: Infinity },
            },
          }}
        />
      ))}
    </Frame>
  );
}
export function PanelLeft(props: Props) {
  return (
    <Frame {...props}>
      <rect x="3" y="3" width="18" height="18" rx="3" />
      <motion.path
        variants={{
          rest: { x: 0 },
          hover: { x: -2, transition: spring },
          active: { x: -2, transition: spring },
        }}
        d="M9 3v18"
      />
    </Frame>
  );
}
function animated(Icon: LucideIcon) {
  return function Control({ size = 20 }: Props) {
    return (
      <Frame size={size}>
        <motion.g
          variants={{
            rest: { scale: 1 },
            hover: { scale: 1.08, transition: spring },
            press: { scale: 0.94, transition: spring },
          }}
          style={{ transformOrigin: '12px 12px' }}
        >
          <Icon size={24} strokeWidth={1.7} aria-hidden="true" />
        </motion.g>
      </Frame>
    );
  };
}
export function Copy(props: Props) {
  return (
    <Frame {...props}>
      <motion.g
        variants={{ rest: { x: 0, y: 0 }, hover: { x: 1, y: -1, transition: spring } }}
      >
        <rect x="8" y="8" width="12" height="12" rx="2" />
        <path d="M15 5V4a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h1" />
      </motion.g>
    </Frame>
  );
}
export const Image = animated(ImageIcon),
  FileText = animated(FileTextIcon),
  Pause = animated(PauseIcon),
  Play = animated(PlayIcon),
  Square = animated(SquareIcon),
  X = animated(XIcon),
  Check = animated(CheckIcon),
  BookOpen = animated(BookOpenIcon),
  ExternalLink = animated(ExternalLinkIcon);
