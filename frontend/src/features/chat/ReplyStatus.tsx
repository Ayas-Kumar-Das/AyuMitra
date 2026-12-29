// Small status pieces around an AyuTann reply: live progress steps while it is prepared, the
// "how soon to get care" marker, and the line naming the guidelines it is based on.

/** Live steps, urgency marker and source line for AyuTann replies. */
import { Check, Clock, House, Siren, BookOpenCheck } from 'lucide-react';
import type { Reply, ReplyProgress } from '../../services/api';
import { citedSources, nhsAttribution } from './reply-references';
import './reply-status.css';

const stepText = (step: ReplyProgress) =>
  step.stage === 'understanding'
    ? 'Understanding your question'
    : step.stage === 'searching'
      ? 'Checking trusted health guidelines'
      : step.stage === 'found'
        ? 'Found ' +
          (step.count ?? 0) +
          (step.count === 1 ? ' matching guideline' : ' matching guidelines') +
          (step.publishers?.length ? ' from ' + joinNames(step.publishers.map(shortPublisher)) : '')
        : 'Writing your answer';

/** Steps the server has reported so far; the last one is still in progress. */
export function ReplyProgressSteps({ steps }: { steps: ReplyProgress[] }) {
  return (
    <ol className="reply-progress" aria-label="Preparing your answer">
      {steps.map((step, index) => {
        const done = index < steps.length - 1 || step.stage === 'found';
        return (
          <li key={step.stage} data-done={done}>
            <span className="reply-progress-mark" aria-hidden="true">
              {done ? <Check size={13} strokeWidth={3} /> : null}
            </span>
            {stepText(step)}
            {!done && <span className="sr-only"> (in progress)</span>}
          </li>
        );
      })}
    </ol>
  );
}

const urgencyText = {
  home: { label: 'Okay to care for at home', icon: House },
  soon: { label: 'See a doctor in 1–2 days', icon: Clock },
  now: { label: 'Get medical care now', icon: Siren },
} as const;

/** Green, amber or red marker for how soon to get care. Shown only when AyuTann set one. */
export function UrgencyMarker({ level }: { level: Reply['urgency'] }) {
  if (!level) return null;
  const { label, icon: Icon } = urgencyText[level];
  return (
    <p className="urgency-marker" data-level={level}>
      <Icon size={15} aria-hidden="true" />
      <span>
        <span className="sr-only">How soon to get care: </span>
        {label}
      </span>
    </p>
  );
}

const shortNames: [RegExp, string][] = [
  [/indian council of medical research|\bicmr\b/i, 'ICMR'],
  [/world health organi[sz]ation|\bwho\b/i, 'WHO'],
  [/centers? for disease control|\bcdc\b/i, 'CDC'],
  [/national health mission|\bnhm\b/i, 'NHM'],
  [/ministry of health/i, 'Ministry of Health'],
];
function shortPublisher(name: string) {
  return shortNames.find(([pattern]) => pattern.test(name))?.[1] ?? name;
}
function joinNames(names: string[]) {
  const unique = [...new Set(names)];
  return unique.length <= 1
    ? unique.join('')
    : unique.slice(0, -1).join(', ') + ' and ' + unique.at(-1);
}

/** "Based on ICMR and WHO guidelines", from the publishers the reply actually cites. */
export function SourceBadge({ reply }: { reply: Reply }) {
  // NHS terms allow its name beside the unchanged copy in Sources, not on a reworded answer.
  const publishers = citedSources(reply)
    .filter((source) => !nhsAttribution(source.rights))
    .map((source) => source.publisher)
    .filter(Boolean)
    .map(shortPublisher);
  if (!publishers.length) return null;
  return (
    <p className="source-badge">
      <BookOpenCheck size={15} aria-hidden="true" />
      Based on {joinNames(publishers)} guidelines
    </p>
  );
}
