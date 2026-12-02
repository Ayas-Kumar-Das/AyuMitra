// Shows measurements printed in an uploaded or pasted report for AyuTann as a quick visual
// check: each value gets a coloured Low / Normal / High (or Borderline) label, a small bar
// showing where it sits in the lab's printed range, and a plain-language note on what the
// test checks and what this result usually means. Text labels always accompany colours.
import type { LabMarker } from '../../services/api';

type Level = 'low' | 'high' | 'normal' | 'borderline' | 'info';

const labels: Record<Level, string> = {
  low: 'Low',
  high: 'High',
  normal: 'Normal',
  borderline: 'Borderline',
  info: 'No range given',
};
const pill: Record<Level, string> = {
  low: 'bg-amber-100 text-amber-900',
  high: 'bg-rose-100 text-rose-900',
  normal: 'bg-emerald-100 text-emerald-900',
  borderline: 'bg-yellow-100 text-yellow-900',
  info: 'bg-slate-100 text-slate-800',
};
const edge: Record<Level, string> = {
  low: 'border-l-amber-500',
  high: 'border-l-rose-500',
  normal: 'border-l-emerald-500',
  borderline: 'border-l-yellow-500',
  info: 'border-l-slate-300',
};
const dot: Record<Level, string> = {
  low: 'bg-amber-500',
  high: 'bg-rose-500',
  normal: 'bg-emerald-500',
  borderline: 'bg-yellow-500',
  info: 'bg-slate-400',
};
// Out-of-range values first, so the things to look at are at the top.
const order: Level[] = ['high', 'low', 'borderline', 'normal', 'info'];

/** Reads the first number in a printed value, such as "9.8 g/dL" or "1,50,000 /µL". */
function numberIn(text: string): number | undefined {
  const match = text.replace(/(\d),(?=\d)/g, '$1').match(/-?\d+(?:\.\d+)?/);
  return match ? Number(match[0]) : undefined;
}

/** Reads a printed range such as "12-15.5", "12 – 15.5", "< 200" or "> 40". */
function rangeIn(text: string): { min?: number; max?: number } | undefined {
  const clean = text.replace(/(\d),(?=\d)/g, '$1');
  const between = clean.match(/(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)/i);
  if (between) return { min: Number(between[1]), max: Number(between[2]) };
  const below = clean.match(/(?:<|≤|up to|upto|less than|below)\s*(\d+(?:\.\d+)?)/i);
  if (below) return { max: Number(below[1]) };
  const above = clean.match(/(?:>|≥|more than|above|over)\s*(\d+(?:\.\d+)?)/i);
  if (above) return { min: Number(above[1]) };
  return undefined;
}

/**
 * Decides Low / High / Normal for one value. The printed range decides the direction; the
 * model's status is used when the range cannot be read (for example "Negative").
 */
function levelOf(marker: LabMarker) {
  const value = numberIn(marker.value);
  const range = marker.referenceRange ? rangeIn(marker.referenceRange) : undefined;
  if (value !== undefined && range) {
    const level: Level =
      range.min !== undefined && value < range.min
        ? 'low'
        : range.max !== undefined && value > range.max
          ? 'high'
          : marker.status === 'borderline'
            ? 'borderline'
            : 'normal';
    return { level, value, range };
  }
  const level: Level =
    marker.status === 'normal'
      ? 'normal'
      : marker.status === 'borderline'
        ? 'borderline'
        : marker.status === 'out_of_range'
          ? 'high'
          : 'info';
  // Without a readable range the direction is unknown; say "Outside range" rather than guess.
  return { level, value, range, unknownDirection: marker.status === 'out_of_range' };
}

/** A small bar: the shaded middle is the lab's normal range, the dot is this result. */
function RangeBar({
  value,
  min,
  max,
  level,
}: {
  value: number;
  min?: number;
  max?: number;
  level: Level;
}) {
  if (min === undefined || max === undefined || max <= min) return null;
  const span = max - min;
  const start = min - span * 0.5;
  const width = span * 2;
  const position = Math.min(100, Math.max(0, ((value - start) / width) * 100));
  return (
    <div
      className="relative mt-2 h-2 w-full max-w-[16rem] rounded-full bg-slate-200"
      aria-hidden="true"
    >
      <div className="absolute inset-y-0 left-1/4 w-1/2 rounded-full bg-emerald-200" />
      <div
        className={
          'absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full ring-2 ring-white ' +
          dot[level]
        }
        style={{ left: position + '%' }}
      />
    </div>
  );
}

export function LabReportCard({ markers }: { markers?: LabMarker[] }) {
  if (!markers?.length) return null;
  const rows = markers
    .map((marker) => ({ marker, ...levelOf(marker) }))
    .sort((a, b) => order.indexOf(a.level) - order.indexOf(b.level));
  const count = (level: Level) => rows.filter((row) => row.level === level).length;
  const summary = (['high', 'low', 'borderline', 'normal'] as Level[])
    .filter((level) => count(level))
    .map((level) => ({ level, text: count(level) + ' ' + labels[level].toLowerCase() }));
  return (
    <section
      aria-label="Lab report breakdown"
      className="my-3 max-w-[62ch] rounded-xl border border-ayu-deep/15 p-4"
    >
      <h4 className="mb-1 font-semibold">Your report at a glance</h4>
      <p className="mb-3 flex flex-wrap gap-2 text-xs">
        {summary.map(({ level, text }) => (
          <span key={level} className={'rounded px-2 py-0.5 ' + pill[level]}>
            {text}
          </span>
        ))}
      </p>
      <ul className="space-y-3">
        {rows.map(({ marker, level, value, range, unknownDirection }, index) => (
          <li key={index} className={'border-l-4 pl-3 ' + edge[level]}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <strong>{marker.name}</strong>
              <span className={'rounded px-2 py-0.5 text-xs font-medium ' + pill[level]}>
                {unknownDirection ? 'Outside range' : labels[level]}
              </span>
            </div>
            <p className="text-sm">
              Your result: <strong>{marker.value}</strong>
              <span className="text-xs">
                {' '}
                · Normal range: {marker.referenceRange || 'not printed'}
              </span>
            </p>
            {value !== undefined && (
              <RangeBar value={value} min={range?.min} max={range?.max} level={level} />
            )}
            <p className="mt-1 text-sm">{marker.plainMeaning}</p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-xs">
        This is a guide to help you read your report, not a diagnosis. Normal ranges differ between
        labs, so check these results with your doctor.
      </p>
    </section>
  );
}
