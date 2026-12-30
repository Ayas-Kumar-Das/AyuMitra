// Turns real layered paper sheets in perspective while preserving keyboard and touch access.
import { accountsOn } from '../../services/accountClient';
import { useState, useRef, useEffect } from 'react';
import { motion, useReducedMotion } from 'motion/react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Modal } from '../../components/Modal';

const pages = [
  {
    title: 'AyuMitra',
    heading: 'Care & clarity, built for India',
    body: 'Two gentle spaces—one for your health, one for your mind.',
    cover: true,
  },
  {
    title: 'Our story',
    heading: 'A little clarity. A little company.',
    body:
      "When you're worried about a fever or just having a heavy day, you shouldn't have to dig through scary internet search results or feel judged. AyuMitra gives you two separate spaces—one that explains health clearly, and one that listens like a trusted friend" +
      (accountsOn ? '.' : '—without saving your private chats.'),
  },
  {
    title: 'AyuTann',
    heading: 'Health, in words you understand.',
    body: "Medical words can feel overwhelming when you're already unwell. AyuTann looks up trusted Indian and global health guides, explains what matters in plain everyday words, and lets you open the exact official page yourself so you always know where the answer came from.",
  },
  {
    title: 'AyuMann',
    heading: 'Room for what’s on your mind.',
    body: "Sometimes you don't need a lecture—you just need someone who listens. Whether you're stressed about exams, family, or relationships, AyuMann talks with warmth and honesty in English, Hinglish, or Odia, keeping your space private and judgment-free.",
  },
  {
    title: 'Thank you',
    heading: 'Every story deserves care.',
    body: 'Start with the space that feels right for you today.',
  },
];

export function AboutBook({ close }: { close: () => void }) {
  const gesture = useRef({ x: 0, y: 0, until: 0 });
  const [page, setPage] = useState(0);
  const [turn, setTurn] = useState<{
    from: number;
    to: number;
    direction: number;
  } | null>(null);
  const reduced = useReducedMotion() || Boolean(document.querySelector('[data-motion-off="true"]'));
  const move = (direction: number) => {
    if (turn) return;
    const target = Math.max(0, Math.min(pages.length - 1, page + direction));
    if (target === page) return;
    setPage(target);
    if (!reduced) setTurn({ from: page, to: target, direction });
  };
  useEffect(() => {
    const key = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        move(event.key === 'ArrowRight' ? 1 : -1);
      }
    };
    document.addEventListener('keydown', key);
    return () => document.removeEventListener('keydown', key);
  }, [page, turn, reduced]);
  const content = (index: number) => {
    const spread = pages[index];
    return (
      <>
        <div className="flip-page-left">
          {spread.cover ? (
            <span className="brand-image block overflow-hidden book-logo">
              <img src="/ayumitra-logo.png" alt="AyuMitra" />
            </span>
          ) : (
            <h3>{spread.title}</h3>
          )}
        </div>
        <div className="flip-page-right">
          <h3>{spread.heading}</h3>
          <p>{spread.body}</p>
        </div>
      </>
    );
  };
  return (
    <Modal title="About AyuMitra" kind="about-book-dialog" onClose={close}>
      <div
        className="flip-book-scene"
        onKeyDown={(event) => {
          if (event.key === 'ArrowRight') {
            event.preventDefault();
            move(1);
          }
          if (event.key === 'ArrowLeft') {
            event.preventDefault();
            move(-1);
          }
        }}
      >
        <div className="flip-book-stage" aria-busy={Boolean(turn)}>
          <div className="paper-edges" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <span key={i} style={{ transform: `translateX(${i * 2}px)` }} />
            ))}
          </div>
          <article
            className="flip-page"
            onClick={(event) => {
              if (
                performance.now() > gesture.current.until &&
                !(event.target as HTMLElement).closest('button,a')
              )
                move((event.target as HTMLElement).closest('.flip-page-left') ? -1 : 1);
            }}
            onPointerDown={(event) => {
              gesture.current.x = event.clientX;
              gesture.current.y = event.clientY;
            }}
            onPointerUp={(event) => {
              const delta = event.clientX - gesture.current.x;
              if (
                Math.abs(delta) > 45 &&
                Math.abs(delta) > Math.abs(event.clientY - gesture.current.y)
              ) {
                gesture.current.until = performance.now() + 350;
                move(delta < 0 ? 1 : -1);
              }
            }}
          >
            {content(page)}
            {page < pages.length - 1 && (
              <button
                className="page-corner"
                aria-label="Turn to next page"
                disabled={Boolean(turn)}
                onClick={() => move(1)}
              />
            )}
          </article>
          {turn && (
            <motion.div
              key={`${turn.from}-${turn.to}`}
              className="flip-leaf"
              aria-hidden="true"
              inert
              initial={{ rotateY: turn.direction > 0 ? 0 : -180 }}
              animate={{ rotateY: turn.direction > 0 ? -180 : 0 }}
              transition={{ duration: 0.28, ease: [0.32, 0.72, 0, 1] }}
              onAnimationComplete={() => setTurn(null)}
            >
              <div className="flip-leaf-front">
                {content(turn.direction > 0 ? turn.from : turn.to)}
              </div>
              <div className="flip-leaf-back" />
              <motion.div
                className="flip-spine-shadow"
                initial={{ opacity: 0 }}
                animate={{ opacity: [0, 0.28, 0] }}
                transition={{ duration: 0.28 }}
              />
            </motion.div>
          )}
        </div>
      </div>
      <nav className="book-controls" aria-label="Book pages">
        <button
          className="book-arrow"
          aria-label="Previous page"
          disabled={page === 0 || Boolean(turn)}
          onClick={() => move(-1)}
        >
          <ArrowLeft size={18} />
        </button>
        <span role="status">
          Page {page + 1} of {pages.length}
        </span>
        <button
          className="book-arrow"
          aria-label="Next page"
          disabled={page === pages.length - 1 || Boolean(turn)}
          onClick={() => move(1)}
        >
          <ArrowRight size={18} />
        </button>
      </nav>
    </Modal>
  );
}
