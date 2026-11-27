// Maps assistant and appearance choices to artwork and prepares images before transitions.

import hand from '../assets/anatomical-hand.webp';
import masculine from '../assets/ayu-masculine.webp';
import feminine from '../assets/ayu-feminine.webp';
import type { Module, Persona } from '../services/api';

export const avatars = {
  masculine: {
    figure: masculine,
    rings: '/assets/rings-blue.png',
    label: 'Masculine Ayu',
  },
  feminine: { figure: feminine, rings: '/assets/rings-brown.png', label: 'Feminine Ayu' },
};
export { hand };

const decodes = new Map<string, Promise<void>>();
function decode(src: string) {
  const cached = decodes.get(src);
  if (cached) return cached;
  const image = new Image();
  image.src = src;
  const loading = image.decode().catch(() => {
    decodes.delete(src);
  });
  decodes.set(src, loading);
  return loading;
}

export async function prepareScene(module: Module, persona: Persona) {
  const avatar = avatars[persona];
  const images = module === 'tann' ? [hand] : [avatar.figure, avatar.rings];
  let timer = 0;
  try {
    await Promise.race([
      Promise.all(images.map(decode)),
      new Promise<void>((resolve) => {
        timer = window.setTimeout(resolve, 1350);
      }),
    ]);
  } finally {
    window.clearTimeout(timer);
  }
}
