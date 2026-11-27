// Groups medicine search results by active ingredients and keeps track of differences in form
// and strength. Medicine Search uses that grouping to show distinct options without treating
// all brands as interchangeable.

/** Search groups share ingredient sets across strengths. Individual catalog
 * formulations remain attached so grouping never implies interchangeability. */
import { ingredientNames } from './medicine-formulation.js';
export const medicineSearchKey = (value) =>
  String(value)
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
export const cleanComposition = (value) =>
  String(value)
    .replace(/\(\s*(?:NA|N\/A|not available|unknown)\s*\)/gi, '')
    .replace(/\s+/g, ' ')
    .trim();
export const ingredientSetKey = (value) =>
  ingredientNames(cleanComposition(value)).map(medicineSearchKey).sort().join('+');
export const compositionKey = (value) =>
  String(value)
    .split('+')
    .map((part) => part.toLowerCase().replace(/[^a-z0-9µμ.%/]/g, ''))
    .sort()
    .join('+');
export function medicineForm(name) {
  const form = /injection|injectable/i.test(name)
    ? 'injection'
    : /infusion/i.test(name)
      ? 'infusion'
      : /drops/i.test(name)
        ? 'drops'
        : /suspension|syrup|oral solution/i.test(name)
          ? 'liquid'
          : /cream|ointment|gel\b/i.test(name)
            ? 'topical'
            : /capsule/i.test(name)
              ? 'capsule'
              : /tablet|\btab\b/i.test(name)
                ? 'tablet'
                : 'unspecified';
  const release =
    /\b(?:SR|ER|XR|CR|PR|MR|sustained|extended|controlled|prolonged|modified)\b/i.test(
      name,
    )
      ? 'modified'
      : /\b(?:EC|DR|enteric|delayed)\b/i.test(name)
        ? 'delayed'
        : 'standard';
  return form + ':' + release;
}
export const formulationKey = (row) =>
  compositionKey(cleanComposition(row.salt_composition)) + '|' + medicineForm(row.name);
export function medicineFormLabel(name) {
  const [form, release] = medicineForm(name).split(':');
  return [
    release === 'modified'
      ? 'modified-release'
      : release === 'delayed'
        ? 'delayed-release'
        : '',
    {
      capsule: 'capsules',
      tablet: 'tablets',
      liquid: 'liquid',
      drops: 'drops',
      injection: 'injection',
      infusion: 'infusion',
      topical: 'topical',
      unspecified: 'form not specified',
    }[form],
  ]
    .filter(Boolean)
    .join(' ');
}
export function brandTitle(name) {
  return (
    String(name)
      .replace(
        /\s+(?:\d|tablets?\b|capsules?\b|suspension\b|syrup\b|drops\b|oral\b|injection\b|infusion\b|cream\b|gel\b|ointment\b).*/i,
        '',
      )
      .trim() || name
  );
}
export function groupCatalogRows(rows, preferredKey) {
  const groups = new Map();
  for (const original of rows) {
    const row = {
        ...original,
        name: cleanComposition(original.name),
        salt_composition: cleanComposition(original.salt_composition),
      },
      key = ingredientSetKey(row.salt_composition);
    if (!key) continue;
    if (!groups.has(key)) groups.set(key, { key, row, rows: [] });
    groups.get(key).rows.push(row);
  }
  return [...groups.values()]
    .sort((a, b) => Number(b.key === preferredKey) - Number(a.key === preferredKey))
    .slice(0, 6);
}
export function brandExampleTitle(name) {
  return cleanComposition(name)
    .replace(
      /\s+(?:tablets?\b|capsules?\b|suspension\b|syrup\b|drops\b|oral\b|injection\b|infusion\b|cream\b|gel\b|ointment\b).*/i,
      '',
    )
    .trim();
}
export function groupVariations(rows) {
  const byIngredient = new Map();
  for (const row of rows)
    for (const part of cleanComposition(row.salt_composition).split('+')) {
      const name = ingredientNames(part)[0];
      if (!name) continue;
      const key = medicineSearchKey(name);
      if (!byIngredient.has(key)) byIngredient.set(key, { name, strengths: new Set() });
      const strength = part
        .match(/\(([^)]*\d[^)]*)\)/)?.[1]
        ?.replace(/\s+/g, '')
        .trim();
      if (strength) byIngredient.get(key).strengths.add(strength);
    }
  const sorted = [...byIngredient.values()].map((item) => ({
    ...item,
    strengths: [...item.strengths].sort(
      (a, b) => parseFloat(a) - parseFloat(b) || a.localeCompare(b),
    ),
  }));
  const forms = [...new Set(rows.map((row) => medicineFormLabel(row.name)))];
  const compositionSubtitle = sorted
    .map(
      (item) =>
        item.name +
        (item.strengths.length ? ' (' + item.strengths.join(' · ') + ')' : ''),
    )
    .join(' + ');
  return {
    compositionSubtitle,
    availableStrengths: sorted.length === 1 ? sorted[0].strengths : [],
    availableForms: forms,
    strengthNote:
      (sorted.length === 1 && sorted[0].strengths.length
        ? sorted[0].strengths.join(' · ') + ' · '
        : '') +
      forms.join(' · ') +
      '.',
    formulations: [
      ...new Map(
        rows.map((row) => [
          formulationKey(row),
          {
            composition: cleanComposition(row.salt_composition),
            form: medicineFormLabel(row.name),
          },
        ]),
      ).values(),
    ],
  };
}
