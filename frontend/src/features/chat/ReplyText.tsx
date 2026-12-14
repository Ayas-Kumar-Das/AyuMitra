// Displays assistant replies as readable chat text for AyuTann and AyuMann. The chat dialog
// uses it for complete replies and for text as it arrives.

/** Reveals completed responses in words, while urgent guidance and streamed text stay immediately readable. */
import { useEffect, useState } from 'react';
import { useReducedMotion } from 'motion/react';
import { plainReplyText } from './reply-references';

/** Shows **headings** in bold. A heading still arriving is shown without its marks. */
function formatted(text: string) {
  return text
    .split(/(\*\*[^*\n]+\*\*)/u)
    .map((part, index) =>
      /^\*\*[^*\n]+\*\*$/u.test(part) ? (
        <strong key={index}>{part.slice(2, -2)}</strong>
      ) : (
        part.replace(/\*\*?/gu, (marks, at) =>
          marks === '**' || at + 1 === part.length ? '' : marks,
        )
      ),
    );
}

export function ReplyText({ text, immediate = false }: { text: string; immediate?: boolean }) {
  const reduced = useReducedMotion();
  const [visible, setVisible] = useState(immediate || reduced ? text.length : 0);
  useEffect(() => {
    if (immediate || reduced || document.querySelector('[data-motion-off="true"]')) {
      setVisible(text.length);
      return;
    }
    const words = [...text.matchAll(/\S+\s*/gu)];
    let index = 0;
    const perTick = Math.max(1, Math.ceil(words.length / 90));
    setVisible(0);
    const timer = window.setInterval(() => {
      index = Math.min(index + perTick, words.length);
      const word = words[index - 1];
      setVisible(word ? word.index! + word[0].length : text.length);
      if (index === words.length) window.clearInterval(timer);
    }, 18);
    return () => window.clearInterval(timer);
  }, [text, immediate, reduced]);
  return (
    <div className="reply-content">
      <span aria-hidden="true">{formatted(text.slice(0, visible))}</span>
      <span className="sr-only">{plainReplyText(text)}</span>
    </div>
  );
}
