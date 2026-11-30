// Shows the medicine search box, suggestions and patient guide cards. It calls the medicine
// search route and gives users a way to look up products they may discuss with AyuTann.

/** Patient-first brand/generic search with a curated explore state and gradual
 * transitions. Only an explicit suggestion, Enter or topic choice selects a guide. */
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { ArrowLeft, Search, X } from 'lucide-react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { errorText, publicApi, type Medicine } from '../services/api';
import { usePopoverDismiss } from '../hooks/usePopoverDismiss';
import { MedicineGuideCards } from './MedicineGuideCards';
import { MedicineComparison } from './MedicineComparison';
import { MedicineExplore, commonMedicineSuggestions } from './MedicineExplore';

export default function MedicinesPage({ back }: { back: string }) {
  const [input, setInput] = useState(''),
    [query, setQuery] = useState(''),
    [attempt, setAttempt] = useState(0);
  const [comparison, setComparison] = useState<Medicine[]>([]);
  const [resolvedQuery, setResolvedQuery] = useState('');
  const [didYouMean, setDidYouMean] = useState<string[]>([]);
  const [results, setResults] = useState<Medicine[]>([]),
    [guide, setGuide] = useState<Medicine | null>(null);
  const [state, setState] = useState<'idle' | 'loading' | 'error' | 'ready'>('idle'),
    [error, setError] = useState('');
  const [suggestions, setSuggestions] = useState(false);
  const searchArea = useRef<HTMLDivElement>(null),
    intent = useRef<string | null>(null);
  const reduced = useReducedMotion();
  usePopoverDismiss(suggestions, searchArea, () => setSuggestions(false));
  useEffect(() => {
    const timer = setTimeout(() => setQuery(input.trim()), 120);
    return () => clearTimeout(timer);
  }, [input]);
  useEffect(() => {
    if (!query) {
      setResults([]);
      setState('idle');
      return;
    }
    const controller = new AbortController();
    setState('loading');
    setError('');
    publicApi
      .medicines(query, controller.signal)
      .then(({ results: matches, didYouMean: alternatives }) => {
        if (controller.signal.aborted) return;
        setResults(matches);
        setDidYouMean(alternatives ?? []);
        setResolvedQuery(query);
        if (intent.current === query) {
          setGuide(matches[0] ?? null);
          intent.current = null;
        }
        setState('ready');
      })
      .catch((failure) => {
        if (!controller.signal.aborted) {
          setState('error');
          setError(errorText(failure));
        }
      });
    return () => controller.abort();
  }, [query, attempt]);
  const choose = (name: string) => {
    intent.current = name;
    setInput(name);
    setQuery(name);
    setSuggestions(false);
    if (query === name) setAttempt((value) => value + 1);
  };
  const select = (medicine: Medicine) => {
    setGuide(medicine);
    choose(medicine.searchTerm ?? medicine.catalogName ?? medicine.name);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSuggestions(false);
    if (results.length && resolvedQuery === input.trim()) select(results[0]);
    else choose(input.trim());
  };
  const clear = () => {
    intent.current = null;
    setInput('');
    setQuery('');
    setGuide(null);
    setSuggestions(false);
    setError('');
  };
  const matches = resolvedQuery === input.trim() ? results : [];
  const instant =
    query === input.trim() &&
    input.trim() &&
    !matches.length &&
    !(state === 'ready' && resolvedQuery === query)
      ? commonMedicineSuggestions(query)
      : [];
  const dropdown =
    suggestions && state !== 'error' && Boolean(matches.length || instant.length);
  return (
    <main
      className="utility medicines-page medicine-guide-page"
      data-reading={Boolean(guide)}
      id="main"
      tabIndex={-1}
    >
      <Link to={back} className="back-link">
        <ArrowLeft size={16} /> Back
      </Link>
      <header className="utility-heading">
        <h1>Medicines</h1>
        <p>Understand your medicine and what to watch for.</p>
      </header>
      <div className="medicine-search-area" ref={searchArea}>
        <form className="medicine-search-pill" role="search" onSubmit={submit}>
          <Search size={19} aria-hidden="true" />
          <label className="sr-only" htmlFor="medicine-query">
            Medicine name
          </label>
          <input
            id="medicine-query"
            type="search"
            placeholder="Search a brand or generic name"
            value={input}
            maxLength={100}
            aria-controls={dropdown ? 'medicine-suggestions' : undefined}
            onClick={() => {
              if (input.trim()) setSuggestions(true);
            }}
            onFocus={() => {
              if (input.trim()) setSuggestions(true);
            }}
            onChange={(event) => {
              intent.current = null;
              setInput(event.target.value);
              setSuggestions(true);
            }}
          />
          {!!input && (
            <button
              type="button"
              className="icon-button"
              aria-label="Clear search"
              onClick={clear}
            >
              <X size={18} />
            </button>
          )}
        </form>
        <AnimatePresence>
          {dropdown && (
            <motion.div
              key="suggestions"
              id="medicine-suggestions"
              className="medicine-suggestions"
              aria-label="Medicine suggestions"
              initial={reduced ? false : { opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: reduced ? 0 : -4 }}
              transition={
                reduced
                  ? { duration: 0 }
                  : { type: 'spring', stiffness: 420, damping: 32 }
              }
            >
              {instant.map((name) => (
                <button type="button" key={name} onClick={() => choose(name)}>
                  <span>{name}</span>
                </button>
              ))}
              {matches.slice(0, 6).map((medicine) => (
                <button type="button" key={medicine.id} onClick={() => select(medicine)}>
                  <span>{medicine.name}</span>
                  <small>
                    {medicine.compositionSubtitle ??
                      medicine.catalogComposition ??
                      medicine.genericName}
                  </small>
                  {!!medicine.brandExamples?.length && (
                    <small className="suggestion-brands">
                      {medicine.brandExamples.join(' · ')}
                    </small>
                  )}
                </button>
              ))}
            </motion.div>
          )}
        </AnimatePresence>
      </div>
      <section
        className="medicine-guide-results"
        aria-label="Medicine search results"
        aria-busy={state === 'loading'}
        inert={dropdown}
        data-obscured={dropdown}
      >
        {state === 'loading' && (
          <p className="medicine-query-status" role="status">
            Finding your medicine guide…
          </p>
        )}
        {state === 'error' && (
          <div className="medicine-query-status">
            <p role="alert" className="error">
              {error}
            </p>
            <button
              className="secondary"
              onClick={() => setAttempt((value) => value + 1)}
            >
              Retry
            </button>
          </div>
        )}
        {state === 'ready' && resolvedQuery === input.trim() && !results.length && (
          <div className="medicine-query-status">
            <p role="status">No matches for “{query}”. Check the name on the pack.</p>
            {didYouMean.length > 0 && (
              <div>
                Did you mean{' '}
                {didYouMean.map((name) => (
                  <button
                    key={name}
                    type="button"
                    className="secondary"
                    onClick={() => choose(name)}
                  >
                    {name}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        {comparison.length > 0 && (
          <MedicineComparison
            medicines={comparison}
            onRemove={(id) =>
              setComparison((items) => items.filter((item) => item.id !== id))
            }
          />
        )}
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            className="medicine-view"
            key={guide ? 'guide-' + guide.id : 'explore'}
            initial={reduced ? false : { opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: reduced ? 0 : -4 }}
            transition={{ duration: reduced ? 0 : 0.16, ease: 'easeOut' }}
          >
            {guide ? (
              <>
                <div className="medicine-guide-title">
                  <div className="medicine-product-heading">
                    {guide.imageUrl && (
                      <img
                        key={guide.imageUrl}
                        className="medicine-pack-photo"
                        src={guide.imageUrl}
                        alt={`${guide.name} pack`}
                        loading="lazy"
                        referrerPolicy="no-referrer"
                        onError={(event) => {
                          event.currentTarget.hidden = true;
                        }}
                      />
                    )}
                    <div>
                      <h2>{guide.name}</h2>
                      {(guide.compositionSubtitle ?? guide.genericName)?.trim().toLowerCase()!==guide.name.trim().toLowerCase()&&<p>{guide.compositionSubtitle ?? guide.genericName}</p>}
                      <div className="medicine-patient-badges">
                        {guide.therapeuticCategory && (
                          <span>{guide.therapeuticCategory}</span>
                        )}
                        {guide.prescriptionCategory !== 'unverified' &&
                          guide.prescriptionCategory && (
                            <span>
                              {guide.prescriptionCategory === 'prescription'
                                ? 'Prescription medicine'
                                : 'Common OTC'}
                            </span>
                          )}
                        {guide.habitForming && (
                          <span className="medicine-habit-warning">
                            Can become addictive — take only as prescribed
                          </span>
                        )}
                      </div>
                    </div>
                  </div>
                  {!!(
                    guide.brandExamples?.length || guide.verifiedSubstitutes?.length
                  ) && (
                    <div
                      className="medicine-brand-strip"
                      aria-label="Same-ingredient Indian brands"
                    >
                      <span>Same-ingredient Indian brands</span>
                      <ul>
                        {[
                          ...new Set([
                            ...(guide.brandExamples ?? []),
                            ...(guide.verifiedSubstitutes ?? []),
                          ]),
                        ].map((name) => (
                          <li key={name}>{name}</li>
                        ))}
                      </ul>
                      <p>
                        Same active ingredient — confirm strength with your pharmacist
                        before switching.
                      </p>
                    </div>
                  )}
                  <button
                    type="button"
                    className="secondary"
                    disabled={
                      comparison.length >= 3 ||
                      comparison.some(
                        (item) =>
                          item.name === guide.name &&
                          item.catalogName === guide.catalogName,
                      )
                    }
                    onClick={() =>
                      setComparison((items) =>
                        [
                          ...items,
                          {
                            ...guide,
                            id:
                              String(guide.id) + ':' + (guide.catalogName ?? guide.name),
                          },
                        ].slice(0, 3),
                      )
                    }
                  >
                    + Check with another medicine
                  </button>
                  {guide.status !== 'reviewed-summary' && (
                    <p className="medicine-dataset-note">
                      {guide.status === 'guide-unavailable'
                        ? 'Uses not confirmed.'
                        : guide.status === 'catalog-summary'
                          ? 'Public dataset summary — check the current pack and pharmacist.'
                          : guide.status === 'ingredient-references'
                            ? 'Ingredient information; full combination not confirmed.'
                            : guide.status === 'source-grounded-summary'
                              ? 'Simplified label; review pending.'
                              : 'Label excerpt; review pending.'}
                    </p>
                  )}
                </div>
                <MedicineGuideCards medicine={guide} />
              </>
            ) : (
              <MedicineExplore onChoose={choose} />
            )}
          </motion.div>
        </AnimatePresence>
      </section>
    </main>
  );
}
