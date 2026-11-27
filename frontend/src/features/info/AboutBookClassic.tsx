// Presents the product story as a keyboard- and swipe-accessible book with restrained page turns.
import { useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { Modal } from '../../components/Modal';

const spreads = [
  {
    title: 'AyuMitra',
    heading: 'Care & clarity, built for India',
    body: 'Two ways to find a little clarity. One place to begin.',
    cover: true,
  },
  {
    title: 'Our story',
    heading: 'Health questions. Everyday feelings.',
    body: 'A health question and a difficult day ask for different kinds of support. AyuTann makes health information easier to understand. AyuMann makes room for a conversation. Temporary conversations stay in the active session and disappear when it ends or expires.',
  },
  {
    title: 'AyuTann',
    heading: 'Understand the words. See the source.',
    body: 'The local reference library contains 98 indexed records and 4,137 passages, including ICMR, NHM and WHO guidance. AyuTann searches relevant passages and explains the information in everyday language. Cited PDF references link directly to the page, so you can read the source yourself. Its information supports a conversation with a qualified clinician.',
  },
  {
    title: 'AyuMann',
    heading: 'A little space for what’s on your mind.',
    body: 'Talk about work, relationships, studies, good news or a day that feels heavy. AyuMann is an AI companion that aims to respond with warmth, curiosity and honest perspective. Conversations can follow English, Hinglish and Odia, subject to the available language and voice support.',
  },
  {
    title: 'Thank you',
    heading: 'Every story deserves care.',
    body: 'Start with the experience that fits what you need today.',
    last: true,
  },
];
export function AboutBookClassic({ close }: { close: () => void }) {
  const [page, setPage] = useState(0);
  const [direction, setDirection] = useState(1);
  const reduced =
    useReducedMotion() || Boolean(document.querySelector('[data-motion-off="true"]'));
  const move = (offset: number) => {
    setDirection(offset);
    setPage((value) => Math.max(0, Math.min(spreads.length - 1, value + offset)));
  };
  const spread = spreads[page];
  return (
    <Modal
      title="About AyuMitra"
      kind="about-book-dialog w-[min(880px,calc(100vw_-_32px))] max-w-none [background:#f5eddf]"
      onClose={close}
    >
      <div
        className="book-scene"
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
        <AnimatePresence initial={false} mode="wait">
          <motion.article
            key={page}
            className="book-spread grid rounded-[10px] [background:#fffaf2] [box-shadow:0_15px_36px_#3e43321a] [touch-action:pan-y]"
            drag={reduced ? false : 'x'}
            dragConstraints={{ left: 0, right: 0 }}
            dragElastic={0.1}
            onDragEnd={(_, info) => {
              if (Math.abs(info.offset.x) > 45) move(info.offset.x < 0 ? 1 : -1);
            }}
            initial={reduced ? false : { rotateY: direction * 18, opacity: 0 }}
            animate={{ rotateY: 0, opacity: 1 }}
            exit={reduced ? { opacity: 1 } : { rotateY: direction * -18, opacity: 0 }}
            transition={{ duration: reduced ? 0 : 0.28, ease: [0.32, 0.72, 0, 1] }}
          >
            <div className="book-left [background:#ece8db]">
              {spread.cover ? (
                <span className="brand-image block overflow-hidden [aspect-ratio:1062/246] book-logo">
                  <img src="/ayumitra-logo.png" alt="AyuMitra" />
                </span>
              ) : (
                <h3>{spread.title}</h3>
              )}
              <span>
                {page === 0
                  ? 'Flip to explore'
                  : page === 4
                    ? 'With care, AyuMitra'
                    : 'AyuMitra'}
              </span>
            </div>
            <div className="book-right">
              <h3>{spread.heading}</h3>
              <p>{spread.body}</p>
              {spread.last && (
                <button className="primary" onClick={close}>
                  Close book
                </button>
              )}
            </div>
          </motion.article>
        </AnimatePresence>
      </div>
      <nav
        className="book-controls flex items-center justify-between gap-[12px]"
        aria-label="Book pages"
      >
        <button className="secondary" disabled={page === 0} onClick={() => move(-1)}>
          Previous
        </button>
        <span role="status">
          Page {page + 1} of {spreads.length}
        </span>
        <button
          className="secondary"
          disabled={page === spreads.length - 1}
          onClick={() => move(1)}
        >
          Next
        </button>
      </nav>
    </Modal>
  );
}
