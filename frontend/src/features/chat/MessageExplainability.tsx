// Shows the evidence and checks recorded for an AyuTann reply.
// The chat thread displays this optional panel beside the existing references.
import { useId, useState } from 'react';
import type { Reply } from '../../services/api';

export function MessageExplainability({ reply }: { reply: Reply }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const info = reply.explainability;
  if (!info) return null;
  return (
    <div className="message-sources max-w-[min(62ch,_100%)] min-w-0 text-ayu-deep">
      <button
        type="button"
        className="sources-toggle min-h-[36px] px-3 py-1 text-sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {info.mode === 'support_grounded'
          ? 'Why AyuMann responded this way'
          : 'Why AyuTann said this'}
      </button>
      <div
        id={id}
        hidden={!open}
        className="sources-panel space-y-4 leading-relaxed [overflow-wrap:anywhere]"
      >
        <p className="text-xs">
          {info.mode === 'support_grounded'
            ? 'Optional counseling patterns informed the reply. This attribution describes reference use, not the model’s internal reasoning.'
            : 'Recorded inputs and checks · ' +
              info.languageLabel +
              '. Evidence match scores describe retrieval relevance and are not confidence in medical accuracy.'}
        </p>
        <section>
          <h4>Feature Importance (Key Inputs)</h4>
          <ul>
            {info.featureImportance.map((row, i) => (
              <li key={i}>
                <strong>{row.factor}</strong> · {row.detail}
              </li>
            ))}
          </ul>
        </section>
        <section>
          <h4>Safety Guardrails Verified</h4>
          <p className="text-xs">
            Active means included in the instructions. Checks cannot guarantee clinical
            accuracy.
          </p>
          <ul>
            {info.safetyChecks.map((row) => (
              <li key={row.rule}>
                ✓ {row.rule} · {row.status}
              </li>
            ))}
          </ul>
        </section>
        {info.evidence.length > 0 && (
          <section>
            <h4>Evidence &amp; Highlighted Excerpts</h4>
            {info.evidence.map((source) => (
              <div key={source.id}>
                <strong>{source.title}</strong>
                <span className="text-xs"> · {source.matchPercent}% retrieval match</span>
                <p className="text-xs">
                  {[
                    source.publisher,
                    source.section,
                    source.page ? 'Page ' + source.page : null,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                <blockquote>
                  <mark className="bg-amber-50 text-inherit">{source.excerpt}</mark>
                </blockquote>
              </div>
            ))}
          </section>
        )}
        {info.visionScreening?.topPredictions.length ? (
          <section aria-label="Visual pattern screening">
            <h4>Visual Pattern Screening (EfficientNet-B0)</h4>
            <p className="text-xs">
              EfficientNet-B0 · {info.visionScreening.classCount ?? 25} classes ·{' '}
              {info.visionScreening.inferenceMs}ms
            </p>
            <ul className="space-y-2">
              {info.visionScreening.topPredictions.map((prediction, index) => (
                <li key={index}>
                  <div className="flex justify-between gap-2 text-sm">
                    <span>
                      {prediction.condition} · {prediction.domain}
                    </span>
                    <span>{Math.round(prediction.confidence * 100)}%</span>
                  </div>
                  <progress
                    className="h-2 w-full accent-[#02456d]"
                    max={1}
                    value={prediction.confidence}
                    aria-label={prediction.condition + ' visual similarity'}
                  />
                </li>
              ))}
            </ul>
            <p className="text-xs">
              Visual similarity scores only — not a medical diagnosis. The model can be
              confidently wrong on unfamiliar images.
            </p>
          </section>
        ) : null}
        {info.counterfactual && (
          <section>
            <h4>What Would Change This Guidance?</h4>
            <p>{info.counterfactual}</p>
          </section>
        )}
      </div>
    </div>
  );
}
