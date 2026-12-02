// Keeps the conversation scrolled to the newest text while a reply streams or types out.
//
// If the person scrolls up to reread, the feed stops following; scrolling back near the
// bottom starts following again. Without this, replies that type out after the feed has
// scrolled end up hidden under the message box.

/** Scroll-following for the chat message feed. */
import { useEffect, useRef, type RefObject } from 'react';

export function useFeedFollow(
  feedRef: RefObject<HTMLElement | null>,
  {
    sessionId,
    turnCount,
    submitted,
    partial,
    pending,
    voiceActive,
    noMotion,
  }: {
    sessionId?: string;
    turnCount: number;
    submitted: string;
    partial: string;
    pending: string | null;
    voiceActive: boolean;
    noMotion: boolean;
  },
) {
  const pinnedToBottom = useRef(true);
  const hasContent = Boolean(turnCount || submitted || partial);

  // A new message or session jumps to the bottom (or the top of an empty chat).
  useEffect(() => {
    pinnedToBottom.current = true;
    const feed = feedRef.current;
    if (feed)
      feed.scrollTo({
        top: hasContent ? feed.scrollHeight : 0,
        behavior: noMotion ? 'instant' : 'smooth',
      });
  }, [sessionId, turnCount, submitted, pending, noMotion, voiceActive]);

  // While pinned, follow every change in the feed's size or text.
  useEffect(() => {
    const feed = feedRef.current;
    if (!feed) return;
    let lastTop = feed.scrollTop;
    const onScroll = () => {
      const gap = feed.scrollHeight - feed.scrollTop - feed.clientHeight;
      if (feed.scrollTop < lastTop - 4 && gap > 80) pinnedToBottom.current = false;
      else if (gap < 80) pinnedToBottom.current = true;
      lastTop = feed.scrollTop;
    };
    const follow = () => {
      if (pinnedToBottom.current && hasContent) feed.scrollTop = feed.scrollHeight;
    };
    const resize = new ResizeObserver(follow);
    const watch = () => Array.from(feed.children).forEach((child) => resize.observe(child));
    const mutations = new MutationObserver(() => {
      watch();
      follow();
    });
    watch();
    mutations.observe(feed, { childList: true, subtree: true, characterData: true });
    feed.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      resize.disconnect();
      mutations.disconnect();
      feed.removeEventListener('scroll', onScroll);
    };
  }, [feedRef, sessionId, voiceActive, turnCount, submitted, partial, hasContent]);
}
