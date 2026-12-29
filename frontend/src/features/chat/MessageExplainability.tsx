// Explains the inputs and safety checks for a reply in everyday language.
// The optional disclosure keeps details out of the main conversation.
import { useId, useState } from 'react';
import type { Reply } from '../../services/api';
import { NhsCredit } from './NhsCredit';
import { nhsAttribution } from './reply-references';
function SupportExplainability({ reply }: { reply: Reply }) {
  const [open, setOpen] = useState(false),
    id = useId();
  const info = reply.explainability;
  if (!info) return null;
  const support = info.mode === 'support_grounded',
    vision = info.visionScreening;
  return (
    <div className="message-sources max-w-[min(62ch,_100%)] min-w-0 text-ayu-deep">
      <button
        type="button"
        className="sources-toggle min-h-[36px] px-3 py-1 text-sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        {support ? 'Why AyuMann responded this way' : 'Why AyuTann said this'}
      </button>
      <div
        id={id}
        hidden={!open}
        className="sources-panel space-y-4 leading-relaxed [overflow-wrap:anywhere]"
      >
        <section>
          <h4>What {support ? 'AyuMann' : 'AyuTann'} Looked At</h4>
          <ul>
            {(
              info.lookedAt ??
              (support ? ['Your question', 'Supportive conversation patterns'] : ['Your question'])
            ).map((item) => (
              <li key={item}>{item}</li>
            ))}
          </ul>
          {vision?.topPredictions.length ? (
            <div className="mt-3">
              <h5>Visual Pattern Check</h5>
              <ul className="space-y-2">
                {vision.topPredictions.map((prediction, index) => (
                  <li key={index}>
                    <div className="flex flex-wrap justify-between gap-2 text-sm">
                      <span>
                        {prediction.displayLabel ?? prediction.condition} · {prediction.domain}
                      </span>
                      <span>{Math.round(prediction.confidence * 100)}% visual match</span>
                    </div>
                    <progress
                      className="h-2 w-full accent-[#02456d]"
                      max={1}
                      value={prediction.confidence}
                      aria-label={prediction.condition + ' visual match'}
                    />
                  </li>
                ))}
              </ul>
              <p className="text-xs">
                These are visual similarities. A photo cannot confirm a diagnosis.
              </p>
              <small className="text-xs opacity-70">
                EfficientNet-B0 · {vision.classCount} classes · {vision.inferenceMs}ms
              </small>
            </div>
          ) : null}
        </section>
        <section>
          <h4>Safety Checks Applied</h4>
          <div className="flex flex-wrap gap-2 text-xs">
            <span>✓ Urgent warning signs checked</span>
            <span>✓ No unprescribed medicines</span>
            {info.safetyChecks.some((row) => /Pediatric|pregnancy/.test(row.rule)) && (
              <span>✓ Extra care for children and pregnancy</span>
            )}
          </div>
        </section>
        {!support && (
          <section>
            <h4>When to Get Urgent Help</h4>
            <p>
              Get emergency help for severe trouble breathing, chest pain with sweating, fainting or
              bleeding that will not stop. In India, call 112; seek a doctor promptly for worsening
              symptoms.
            </p>
          </section>
        )}
      </div>
    </div>
  );
}

// Disclose only concrete inputs used on this turn, with excerpts close to their sources.
export function MessageExplainability({ reply }: { reply: Reply }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const info = reply.explainability;
  if (!info) return null;
  if (info.mode === 'support_grounded') return <SupportExplainability reply={reply} />;
  const evidence = info.evidence ?? [];
  const predictions = info.visionScreening?.topPredictions ?? [];
  const factors = info.featureImportance.filter((row) =>
    /medicine|profile|lab|age group/i.test(row.factor),
  );
  const meaningful =
    info.hasSupportingContext ??
    Boolean(evidence.length || predictions.length || reply.labMarkers?.length || factors.length);
  const showEmergencyNotice =
    reply.status === 'safety_response' ||
    info.safetyChecks?.some((row) => /emergency|urgent|red flag/i.test(row.rule));
  if (!meaningful && !showEmergencyNotice) return null;
  return (
    <div className="message-sources max-w-[min(62ch,_100%)] min-w-0 text-ayu-deep">
      <button
        type="button"
        className="sources-toggle min-h-[36px] px-3 py-1 text-sm"
        aria-expanded={open}
        aria-controls={id}
        onClick={() => setOpen(!open)}
      >
        Sources &amp; reasoning
      </button>
      <div
        id={id}
        hidden={!open}
        className="sources-panel space-y-3 text-sm leading-relaxed [overflow-wrap:anywhere]"
      >
        <p className="text-xs">Reply language · {info.languageLabel}</p>
        {factors.length > 0 && (
          <ul className="space-y-1">
            {factors.map((row) => (
              <li key={row.factor + row.detail}>{row.detail}</li>
            ))}
          </ul>
        )}
        {predictions.length > 0 && (
          <ul className="space-y-1">
            {predictions.map((row) => (
              <li key={row.domain + row.condition}>
                {row.displayLabel ?? row.condition} · {row.domain} visual similarity
              </li>
            ))}
          </ul>
        )}
        {evidence.map((source) => (
          <section key={source.id} className="space-y-1">
            <h4 className="font-medium">{source.title}</h4>
            <p className="text-xs">
              {[source.publisher, source.section, source.page ? 'Page ' + source.page : undefined]
                .filter(Boolean)
                .join(' · ')}
            </p>
            <blockquote className="m-0 text-sm">{source.excerpt}</blockquote>
            {nhsAttribution(source.rights) && (
              <NhsCredit attribution={nhsAttribution(source.rights)!} />
            )}
          </section>
        ))}
        {showEmergencyNotice && (
          <p className="text-xs">
            For severe breathing trouble, fainting or uncontrolled bleeding, seek emergency care. In
            India, call 112.
          </p>
        )}
      </div>
    </div>
  );
}
