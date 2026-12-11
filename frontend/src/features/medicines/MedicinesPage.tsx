// Medicines page: search by brand or generic name and read one medicine at a time in plain
// language. Built on generic medicines (one active-ingredient combination), so "Dolo 650",
// "Calpol" and "Crocin" all open the same Paracetamol page with their brands listed inside.
//
// Desktop layout fits one screen: the search and everyday list on the left, the selected
// medicine on the right with tabs (Uses, How to take, Side effects, Brands & strengths, Safety).
// Doses are never shown; strengths are listed only as what is sold.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import { ArrowLeft, Pill, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import {
  errorText,
  publicApi,
  type GenericMedicine,
  type GenericSuggestion,
} from '../../services/api';
import { usePopoverDismiss } from '../../hooks/usePopoverDismiss';
import { safeWebUrl } from '../../services/safe-web-url';
import './medicines-page.css';

type Tab = 'uses' | 'take' | 'effects' | 'brands' | 'safety';
const tabs: { id: Tab; label: string }[] = [
  { id: 'uses', label: 'Uses' },
  { id: 'take', label: 'How to take' },
  { id: 'effects', label: 'Side effects' },
  { id: 'brands', label: 'Brands & strengths' },
  { id: 'safety', label: 'Safety' },
];

export default function MedicinesPage({ back }: { back: string }) {
  const [input, setInput] = useState('');
  const [suggestions, setSuggestions] = useState<GenericSuggestion[]>([]);
  const [hint, setHint] = useState('');
  const [fuzzy, setFuzzy] = useState(false);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [searching, setSearching] = useState(false);
  const [groups, setGroups] = useState<{ title: string; items: { key: string; name: string }[] }[]>(
    [],
  );
  const [medicine, setMedicine] = useState<GenericMedicine | null>(null);
  const [loadingKey, setLoadingKey] = useState('');
  const [error, setError] = useState('');
  const [tab, setTab] = useState<Tab>('uses');
  const searchArea = useRef<HTMLDivElement>(null);
  const reduced = useReducedMotion();
  usePopoverDismiss(open, searchArea, () => setOpen(false));

  useEffect(() => {
    const controller = new AbortController();
    publicApi
      .everydayMedicines(controller.signal)
      .then(({ groups: list }) => setGroups(list))
      .catch(() => {});
    return () => controller.abort();
  }, []);

  // Suggestions follow typing after a short pause; one row per generic medicine.
  useEffect(() => {
    const text = input.trim();
    if (text && text === chosenText.current) return;
    chosenText.current = '';
    if (text.length < 2) {
      setSuggestions([]);
      setHint('');
      return;
    }
    const controller = new AbortController();
    const timer = setTimeout(() => {
      setSearching(true);
      publicApi
        .suggestMedicines(text, controller.signal)
        .then((response) => {
          setSuggestions(response.results);
          setFuzzy(response.fuzzy);
          setHint(response.hint ?? '');
          setActive(response.results.length ? 0 : -1);
          setOpen(true);
        })
        .catch((failure) => {
          if (!controller.signal.aborted) {
            setSuggestions([]);
            setHint(errorText(failure));
            setOpen(true);
          }
        })
        .finally(() => !controller.signal.aborted && setSearching(false));
    }, 160);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [input]);

  // After a choice the box shows the chosen name; that text change must not reopen the list.
  const chosenText = useRef('');
  async function openMedicine(key: string, label?: string) {
    setOpen(false);
    if (label) {
      chosenText.current = label;
      setInput(label);
    }
    setError('');
    setLoadingKey(key);
    try {
      const { medicine: value } = await publicApi.genericMedicine(key);
      setMedicine(value);
      setTab('uses');
      // Phones stack the list above the details, so bring the chosen medicine into view.
      if (matchMedia('(max-width: 760px)').matches)
        requestAnimationFrame(() =>
          document
            .querySelector('.medicines-panel')
            ?.scrollIntoView({ block: 'start', behavior: 'smooth' }),
        );
    } catch (failure) {
      setError(errorText(failure));
    } finally {
      setLoadingKey('');
    }
  }

  function onKey(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' && suggestions.length) {
      event.preventDefault();
      setOpen(true);
      setActive((value) => (value + 1) % suggestions.length);
    } else if (event.key === 'ArrowUp' && suggestions.length) {
      event.preventDefault();
      setActive((value) => (value <= 0 ? suggestions.length - 1 : value - 1));
    } else if (event.key === 'Enter' && !suggestions.length && input.trim().length >= 2) {
      // Enter pressed before suggestions arrived: look the name up now and open the best match.
      event.preventDefault();
      const text = input.trim();
      void publicApi
        .suggestMedicines(text)
        .then(({ results, hint: message }) => {
          if (results[0])
            void openMedicine(results[0].key, results[0].matchedBrand ?? results[0].name);
          else {
            setHint(message ?? '');
            setOpen(true);
          }
        })
        .catch((failure) => {
          setHint(errorText(failure));
          setOpen(true);
        });
    } else if (event.key === 'Enter' && suggestions[Math.max(0, active)]) {
      event.preventDefault();
      void openMedicine(
        suggestions[Math.max(0, active)].key,
        suggestions[Math.max(0, active)].matchedBrand ?? suggestions[Math.max(0, active)].name,
      );
    } else if (event.key === 'Escape') setOpen(false);
  }

  return (
    <main className="medicines-page">
      <aside className="medicines-rail">
        <Link to={back} className="medicines-back">
          <ArrowLeft size={18} aria-hidden="true" /> Back
        </Link>
        <h1 className="medicines-title">Medicines</h1>
        <p className="medicines-lede">
          Search a brand or the name on the strip to see what it is for and what to watch for.
        </p>
        <div className="medicines-search" ref={searchArea}>
          <Search size={19} aria-hidden="true" className="medicines-search-icon" />
          <input
            type="search"
            value={input}
            placeholder="Dolo 650, Pan-D, paracetamol…"
            aria-label="Search medicines by brand or generic name"
            role="combobox"
            aria-expanded={open}
            aria-controls="medicine-suggestions"
            aria-activedescendant={active >= 0 ? 'medicine-option-' + active : undefined}
            autoComplete="off"
            onChange={(event) => setInput(event.target.value)}
            onFocus={() => input.trim().length >= 2 && setOpen(true)}
            onKeyDown={onKey}
          />
          {input && (
            <button
              type="button"
              className="medicines-clear"
              aria-label="Clear search"
              onClick={() => {
                setInput('');
                setOpen(false);
              }}
            >
              <X size={17} />
            </button>
          )}
          {open && input.trim().length >= 2 && !searching && (
            <div className="medicines-suggestions" id="medicine-suggestions" role="listbox">
              {fuzzy && suggestions.length > 0 && (
                <p className="medicines-suggestions-note">Closest matches</p>
              )}
              {suggestions.map((item, index) => (
                <button
                  type="button"
                  role="option"
                  id={'medicine-option-' + index}
                  aria-selected={index === active}
                  key={item.key}
                  className="medicines-suggestion"
                  onMouseEnter={() => setActive(index)}
                  onClick={() => void openMedicine(item.key, item.matchedBrand ?? item.name)}
                >
                  <span className="medicines-suggestion-name">{item.name}</span>
                  <span className="medicines-suggestion-meta">
                    {item.matchedBrand
                      ? 'Sold as ' + item.matchedBrand
                      : (item.category ?? 'Medicine')}
                  </span>
                </button>
              ))}
              {!suggestions.length && (
                <p className="medicines-empty-hint">
                  {hint || 'No match yet. Try the ingredient name printed on the strip.'}
                </p>
              )}
            </div>
          )}
        </div>
        <nav className="medicines-everyday" aria-label="Everyday medicines">
          {groups.map((group) => (
            <section key={group.title}>
              <h2>{group.title}</h2>
              <ul>
                {group.items.map((item) => (
                  <li key={item.key}>
                    <button
                      type="button"
                      aria-current={medicine?.key === item.key ? 'true' : undefined}
                      onClick={() => void openMedicine(item.key, item.name)}
                    >
                      {item.name}
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </nav>
      </aside>

      <section className="medicines-panel" aria-live="polite" aria-busy={Boolean(loadingKey)}>
        {error && <p className="medicines-error">{error}</p>}
        <AnimatePresence mode="wait" initial={false}>
          {medicine ? (
            <motion.article
              key={medicine.key}
              className="medicine-sheet"
              initial={reduced ? false : { opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={reduced ? undefined : { opacity: 0 }}
              transition={{ duration: 0.22 }}
            >
              <MedicineStrip medicine={medicine} />
              <div className="medicine-tabs" role="tablist" aria-label="About this medicine">
                {tabs.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    role="tab"
                    id={'tab-' + item.id}
                    aria-selected={tab === item.id}
                    aria-controls="medicine-tabpanel"
                    onClick={() => setTab(item.id)}
                  >
                    {item.label}
                  </button>
                ))}
              </div>
              <div
                className="medicine-tabpanel"
                id="medicine-tabpanel"
                role="tabpanel"
                aria-labelledby={'tab-' + tab}
              >
                <TabContent tab={tab} medicine={medicine} />
              </div>
            </motion.article>
          ) : (
            <motion.div key="empty" className="medicines-start" initial={false}>
              <Pill size={34} aria-hidden="true" />
              <p>
                {loadingKey
                  ? 'Opening…'
                  : 'Pick a medicine or search for one. You will see what it is for, how it is usually taken, side effects and its brands.'}
              </p>
            </motion.div>
          )}
        </AnimatePresence>
      </section>
    </main>
  );
}

/** The medicine's label strip: picture, name, ingredients and quick facts. */
function MedicineStrip({ medicine }: { medicine: GenericMedicine }) {
  const [imageFailed, setImageFailed] = useState(false);
  useEffect(() => setImageFailed(false), [medicine.key]);
  const isCombination = medicine.ingredients.length > 1;
  return (
    <header className="medicine-strip">
      <div className="medicine-strip-image">
        {medicine.imageUrl && !imageFailed ? (
          <img
            src={medicine.imageUrl}
            alt=""
            loading="lazy"
            referrerPolicy="no-referrer"
            onError={() => setImageFailed(true)}
          />
        ) : (
          <Pill size={38} aria-hidden="true" />
        )}
      </div>
      <div className="medicine-strip-text">
        <h2>{medicine.name}</h2>
        <p className="medicine-strip-sub">
          {isCombination
            ? 'A combination of ' + medicine.ingredients.join(' and ')
            : 'Generic medicine'}
          {medicine.category ? ' for ' + medicine.category.toLowerCase() : ''}
        </p>
        <ul className="medicine-facts">
          <li>{medicine.brandCount.toLocaleString('en-IN')} brands in India</li>
          {medicine.forms.length > 0 && <li>{medicine.forms.slice(0, 4).join(', ')}</li>}
          {medicine.foodTiming && <li>{capitalize(medicine.foodTiming)}</li>}
          {medicine.habitForming && <li className="is-warning">Can be habit forming</li>}
        </ul>
      </div>
    </header>
  );
}

const capitalize = (text: string) => text.charAt(0).toUpperCase() + text.slice(1);

function TabContent({ tab, medicine }: { tab: Tab; medicine: GenericMedicine }) {
  if (tab === 'uses')
    return (
      <div className="medicine-columns">
        <div>
          {medicine.reviewed?.uses && <p className="medicine-lead">{medicine.reviewed.uses}</p>}
          <h3>Commonly used for</h3>
          {medicine.uses.length ? (
            <ul className="medicine-list">
              {medicine.uses.map((use) => (
                <li key={use}>{use}</li>
              ))}
            </ul>
          ) : (
            <p className="medicine-muted">
              Uses are not listed for this medicine. Ask your pharmacist.
            </p>
          )}
        </div>
        {medicine.howItWorks && (
          // The source wording is technical, so it sits behind a toggle; the plain summary leads.
          <details className="medicine-aside medicine-detail">
            <summary>How it works in the body</summary>
            <p>{medicine.howItWorks}</p>
          </details>
        )}
      </div>
    );
  if (tab === 'take')
    return (
      <div className="medicine-columns">
        <div>
          <h3>With food?</h3>
          <p className={medicine.foodNote ? 'medicine-food' : 'medicine-muted'}>
            {medicine.foodNote ??
              'Food timing is not listed for this medicine. Check the label or ask your pharmacist.'}
          </p>
          <h3>Tips</h3>
          {medicine.howToTake.length ? (
            <ul className="medicine-list">
              {medicine.howToTake.map((tip) => (
                <li key={tip}>{tip}</li>
              ))}
            </ul>
          ) : (
            <p className="medicine-muted">Follow the instructions on the label.</p>
          )}
        </div>
        <div className="medicine-aside">
          <h3>How much and how often</h3>
          <p>
            Your doctor decides the dose and how long to take it, based on age, weight and health.
            If you are unsure, check the prescription or ask a pharmacist.
          </p>
        </div>
      </div>
    );
  if (tab === 'effects')
    return (
      <div className="medicine-columns">
        <div>
          <h3>Possible side effects</h3>
          {medicine.sideEffects.length ? (
            <ul className="medicine-chips">
              {medicine.sideEffects.map((effect) => (
                <li key={effect}>{effect}</li>
              ))}
            </ul>
          ) : (
            <p className="medicine-muted">No common side effects are listed.</p>
          )}
          <p className="medicine-muted">
            Not everyone gets these. Many settle as the body adjusts.
          </p>
        </div>
        {(medicine.seriousSigns || medicine.reviewed?.urgentSigns) && (
          <div className="medicine-alert">
            <h3>Get medical help if</h3>
            <p>{medicine.reviewed?.urgentSigns ?? medicine.seriousSigns}</p>
          </div>
        )}
      </div>
    );
  if (tab === 'brands') return <BrandsTab medicine={medicine} />;
  return <SafetyTab medicine={medicine} />;
}

function BrandsTab({ medicine }: { medicine: GenericMedicine }) {
  // Strengths grouped by form: "Tablet: 500mg, 650mg".
  const byForm = useMemo(() => {
    const groups = new Map<string, string[]>();
    for (const item of medicine.strengths) {
      const form = item.form ?? 'Other';
      groups.set(form, [...(groups.get(form) ?? []), item.strength]);
    }
    return [...groups.entries()];
  }, [medicine]);
  const shown = medicine.brands.slice(0, 12);
  return (
    <div className="medicine-columns">
      <div>
        <h3>Strengths sold</h3>
        {byForm.length ? (
          <dl className="medicine-strengths">
            {byForm.map(([form, strengths]) => (
              <div key={form}>
                <dt>{form}</dt>
                <dd>
                  <ul className="medicine-chips is-small">
                    {strengths.map((strength) => (
                      <li key={strength}>{strength}</li>
                    ))}
                  </ul>
                </dd>
              </div>
            ))}
          </dl>
        ) : (
          <p className="medicine-muted">Strengths are not listed.</p>
        )}
        <p className="medicine-muted">
          A higher number is not always a stronger choice for you. Your doctor picks the strength.
        </p>
      </div>
      <div>
        <h3>Brands with the same ingredients</h3>
        <ul className="medicine-brands">
          {shown.map((brand) => (
            <li key={brand.name}>
              <span>{brand.name}</span>
              {brand.strength && <small>{brand.strength}</small>}
            </li>
          ))}
        </ul>
        {medicine.brandCount > shown.length && (
          <p className="medicine-muted">
            And {(medicine.brandCount - shown.length).toLocaleString('en-IN')} more. Brands with the
            same ingredients and strength work the same way; check the strength with your pharmacist
            before switching.
          </p>
        )}
      </div>
    </div>
  );
}

const safetyRows: [keyof GenericMedicine['warnings'], string][] = [
  ['pregnancy', 'Pregnancy'],
  ['breastfeeding', 'Breastfeeding'],
  ['children', 'Children'],
  ['elderly', 'Older adults'],
  ['alcohol', 'Alcohol'],
  ['driving', 'Driving'],
  ['kidney', 'Kidney problems'],
  ['liver', 'Liver problems'],
  ['heart', 'Heart problems'],
];
const verdictTone = (verdict: string) =>
  /^safe|probably safe/i.test(verdict)
    ? 'is-safe'
    : /unsafe|not to be used|not recommended/i.test(verdict)
      ? 'is-unsafe'
      : 'is-caution';

function SafetyTab({ medicine }: { medicine: GenericMedicine }) {
  const rows = safetyRows.filter(([key]) => medicine.warnings[key]);
  return (
    <div className="medicine-columns">
      <div>
        <h3>Who should be careful</h3>
        {rows.length ? (
          <dl className="medicine-safety">
            {rows.map(([key, label]) => {
              const warning = medicine.warnings[key]!;
              return (
                <div key={key}>
                  <dt>{label}</dt>
                  <dd>
                    <span className={'medicine-verdict ' + verdictTone(warning.verdict)}>
                      {warning.verdict}
                    </span>
                    {warning.note && <span className="medicine-note">{warning.note}</span>}
                  </dd>
                </div>
              );
            })}
          </dl>
        ) : (
          <p className="medicine-muted">
            We do not have checked safety details for this medicine yet. Ask a doctor or pharmacist
            before use in pregnancy or breastfeeding, for children or older adults, or with kidney,
            liver or heart problems.
          </p>
        )}
      </div>
      <div className="medicine-aside">
        {medicine.reviewed?.precautions && (
          <>
            <h3>Good to know</h3>
            <p>{medicine.reviewed.precautions}</p>
          </>
        )}
        {medicine.habitForming && (
          <p className="medicine-warning-text">
            This medicine can be habit forming. Take it only as prescribed.
          </p>
        )}
        <h3>Sources</h3>
        <p className="medicine-muted">{medicine.sources.join('; ')}.</p>
        <p className="medicine-links">
          {/* Only http(s) links from reviewed guides are shown. */}
          {safeWebUrl(medicine.reviewed?.sourceUrl) && (
            <a
              href={safeWebUrl(medicine.reviewed?.sourceUrl)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              Official medicine reference
            </a>
          )}
          {safeWebUrl(medicine.reviewed?.drugRegistryUrl) && (
            <a
              href={safeWebUrl(medicine.reviewed?.drugRegistryUrl)!}
              target="_blank"
              rel="noopener noreferrer"
            >
              ABDM drug registry
            </a>
          )}
        </p>
        <p className="medicine-muted">
          This page helps you understand a medicine. It does not replace your doctor or pharmacist.
        </p>
      </div>
    </div>
  );
}
