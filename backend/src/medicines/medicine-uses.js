// Decides which "commonly used for" entries a generic medicine may show. The source catalog
// labels each brand separately and a few brands carry another medicine's uses (one of 1,838
// Levocetirizine brands lists "Depression"), so a use needs more than one stray brand behind it.

// A use must be listed by this share of the generic's brands...
const MINIMUM_SHARE = 0.05;
// ...or by most brands of one dosage form (eye drops of a medicine that is mostly tablets).
const FORM_SHARE = 0.5;
const FORM_BRANDS = 5;

/** The catalog's "Treatment of X" wording as the short phrase shown to patients. */
export function useLabel(raw) {
  const text = String(raw ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:treatment (?:and prevention )?of|treatment) /i, '');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

// Spellings that differ only in capitals are one use.
const useKey = (label) => label.toLowerCase();

/**
 * One brand's "; "-separated catalog uses, limited to those its generic medicine supports.
 * Falls back to the generic's uses when the brand lists none of them.
 */
export function brandUses(brandText, genericUses) {
  if (!brandText || !genericUses?.length) return brandText;
  const supported = new Set(genericUses.map((use) => useKey(useLabel(use))));
  const kept = String(brandText)
    .split(';')
    .map((use) => use.trim())
    .filter((use) => supported.has(useKey(useLabel(use))));
  return (kept.length ? kept : genericUses).join('; ');
}

/** Collects the uses listed by each brand of one generic. */
export function createUseTally() {
  const all = { brands: 0, uses: new Map() };
  const forms = new Map();
  const labels = new Map();
  const addTo = (group, keys) => {
    group.brands++;
    for (const key of keys) group.uses.set(key, (group.uses.get(key) ?? 0) + 1);
  };
  return {
    add(rawUses, form) {
      const keys = new Set();
      for (const raw of rawUses) {
        const label = useLabel(raw);
        if (!label) continue;
        keys.add(useKey(label));
        if (!labels.has(useKey(label))) labels.set(useKey(label), label);
      }
      if (!keys.size) return;
      addTo(all, keys);
      if (!forms.has(form ?? '')) forms.set(form ?? '', { brands: 0, uses: new Map() });
      addTo(forms.get(form ?? ''), keys);
    },
    get brands() {
      return all.brands;
    },
    has: (use) => all.uses.has(useKey(useLabel(use))),
    /** Supported uses, most common first. */
    supported(limit = 6) {
      return [...all.uses]
        .filter(
          ([key, seen]) =>
            seen / all.brands >= MINIMUM_SHARE ||
            [...forms.values()].some(
              (form) =>
                form.brands >= FORM_BRANDS && (form.uses.get(key) ?? 0) / form.brands >= FORM_SHARE,
            ),
        )
        .sort((a, b) => b[1] - a[1])
        .slice(0, limit)
        .map(([key]) => labels.get(key));
    },
  };
}
