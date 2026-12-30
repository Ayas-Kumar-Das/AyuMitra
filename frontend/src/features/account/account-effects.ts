// Short movements that answer what a person typed on the sign-up screens: a bounce for each digit,
// a shake when something is wrong and a left-to-right wave when it is right.

const calm = () =>
  matchMedia('(prefers-reduced-motion: reduce)').matches ||
  Boolean(document.querySelector('[data-motion-off="true"]'));

/** How long the green "right" state stays before the next step opens. */
export const celebrate = () =>
  new Promise<void>((resolve) => window.setTimeout(resolve, calm() ? 700 : 1400));

export function bounce(boxes: Element[]) {
  if (calm()) return;
  boxes.forEach((box, index) =>
    box.animate(
      [
        { transform: 'scale(0.93)', easing: 'ease-out' },
        { transform: 'scale(1.06) translateY(-3px)', offset: 0.45, easing: 'ease-in-out' },
        { transform: 'scale(0.99)', offset: 0.75, easing: 'ease-in-out' },
        { transform: 'none' },
      ],
      { duration: 280, delay: index * 45 },
    ),
  );
}

export function shake(element?: Element | null) {
  if (calm()) return;
  element?.animate(
    [0, -7, 6, -4, 3, 0].map((x) => ({ transform: `translateX(${x}px)` })),
    { duration: 360, easing: 'ease-in-out' },
  );
}

export function wave(items: Iterable<Element>, height: number) {
  if (calm()) return;
  [...items].forEach((item, index) =>
    item.animate(
      [
        { transform: 'none', easing: 'ease-out' },
        {
          transform: `translateY(-${height}px) scale(1.05)`,
          offset: 0.4,
          easing: 'ease-in-out',
        },
        { transform: `translateY(${height / 5}px)`, offset: 0.75, easing: 'ease-in-out' },
        { transform: 'none' },
      ],
      { duration: 460, delay: index * 80 },
    ),
  );
}
