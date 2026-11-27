// Props used by AyuMitra's React Bits glass controls.
import type { ReactNode } from 'react';
export default function GlassSurface(props: {
  children: ReactNode;
  className?: string;
  width: number | string;
  height: number;
  borderRadius: number;
  distortionScale?: number;
  displace?: number;
  backgroundOpacity?: number;
}): ReactNode;
