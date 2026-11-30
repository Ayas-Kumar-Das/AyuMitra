// Shows complete purpose-first guide cards. Compact screens expand one section
// at a time; long source text remains readable without mini-pagination.
import { useEffect, useState } from 'react';
import {motion,useReducedMotion} from 'motion/react';
import { ChevronDown } from 'lucide-react';
import { safeWebUrl } from '../services/safe-web-url';
import type { Medicine } from '../services/api';

/** Keep long catalog strength lists readable without hiding ordinary prose. */
export function compactStrengths(value?: string) {
  if (!value) return value;
  const items = value.split(/\s*[·|]\s*|,\s*(?=\d)|\s+\/\s+(?=\d)/u);
  if (items.length <= 4) return value;
  return items.slice(0, 4).join(' · ') + ' + ' + (items.length - 4) + ' more strengths';
}
function GuideCard({
  title,
  items,
  list,
  compact,
  open,
  onToggle,
  reference,
  registry,
  prescription,
  strength,
  index,
}: {
  title: string;
  items: string[];
  list?: boolean;
  compact: boolean;
  open: boolean;
  onToggle: () => void;
  reference?: string;
  registry?: string;
  prescription?: Medicine['prescriptionCategory'];
  strength?: string;
  index: number;
}) {
  const reduced=useReducedMotion();
  const referenceUrl = safeWebUrl(reference),
    registryUrl = safeWebUrl(registry);
  return (
    <motion.article className="medicine-guide-card" data-open={!compact || open} initial={reduced?false:{opacity:0,y:6}} animate={{opacity:1,y:0}} transition={{duration:reduced?0:.22,delay:reduced?0:index*.04,ease:'easeOut'}}>
      <h3>
        {compact ? (
          <button type="button" onClick={onToggle} aria-expanded={open}>
            {title}
            <ChevronDown size={16} />
          </button>
        ) : (
          title
        )}
      </h3>
      {(!compact || open) && (
        <div className="medicine-card-content">
          {list ? (
            <ul>
              {items.map((item, index) => (
                <li key={index}>{item}</li>
              ))}
            </ul>
          ) : (
            items.map((item, index) => <p key={index}>{item}</p>)
          )}
          {strength && <p className="medicine-strength">{strength}</p>}
          {prescription && prescription !== 'unverified' && (
            <span className="medicine-compliance" data-category={prescription}>
              {prescription === 'prescription' ? 'Prescription medicine' : 'Common OTC'}
            </span>
          )}
          {(referenceUrl || registryUrl) && (
            <div className="medicine-card-foot">
              {referenceUrl && (
                <a
                  href={referenceUrl}
                  aria-label="Official medicine reference"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Official reference
                </a>
              )}
              {registryUrl && (
                <a href={registryUrl} target="_blank" rel="noopener noreferrer">
                  ABDM Drug Registry
                </a>
              )}
            </div>
          )}
        </div>
      )}
    </motion.article>
  );
}
export function MedicineGuideCards({ medicine }: { medicine: Medicine }) {
  const [compact, setCompact] = useState(
    () => matchMedia('(max-width: 767px), (max-height: 699px)').matches,
  );
  const [open, setOpen] = useState(0);
  useEffect(() => {
    const media = matchMedia('(max-width: 767px), (max-height: 699px)');
    const update = () => setCompact(media.matches);
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, []);
  useEffect(() => setOpen(0), [medicine.id, medicine.name]);
  const cards = [
    {
      title: 'What this medicine does',
      items: [medicine.uses],
      strength: compactStrengths(medicine.strengthNote),
    },
    {
      title: 'How & when to take it',
      items: [
        medicine.howToTake ??
          'Follow the exact product label and your doctor or pharmacist. Do not guess a dose.',
      ],
    },
    { title: 'Possible side effects', items: medicine.sideEffects, list: true },
    {
      title: 'What to keep in mind',
      items: [
        medicine.precautions,
        ...(medicine.habitForming
          ? [
              'Can become addictive — take only as prescribed. Ask your doctor before stopping; tapering may be needed.',
            ]
          : []),
      ],
    },
    {
      title: 'When to get urgent help',
      items: medicine.urgentSigns ?? ['For severe symptoms, seek urgent medical advice.'],
      list: true,
      reference: medicine.sourceUrl,
      registry: medicine.drugRegistryUrl,
    },
  ];
  return (
    <div className="medicine-guide-grid" data-compact={compact}>
      {cards.map((card, index) => (
        <GuideCard
          key={medicine.id+':'+card.title}
          index={index}
          {...card}
          compact={compact}
          open={open === index}
          onToggle={() => setOpen(open === index ? -1 : index)}
        />
      ))}
    </div>
  );
}
