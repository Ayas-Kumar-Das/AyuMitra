// Validates public dataset rows and joins optional Hugging Face metadata before an import.
// Only patient education fields leave this module; supplier and price fields are discarded.
import { plainMedicineLanguage, sameIngredients } from './plain-medicine-language.js';
export const medicineImportHeaders = [
  'name',
  'short_composition1',
  'Consolidated_Side_Effects',
  'Habit Forming',
  'Therapeutic Class',
];
export const medicineBrandKey = (name) =>
  String(name ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
const clean = (value) =>
  /^(?:nan|none|null|n\/a)$/i.test(String(value).trim())
    ? ''
    : String(value ?? '')
        .replaceAll('\0', '')
        .trim();
export function buildMedicineEnrichment(rows) {
  const map = new Map();
  for (const row of rows) {
    const key = medicineBrandKey(row.name);
    if (!key) continue;
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(row);
  }
  return map;
}
export function patientMedicineRow(row, enrichment = new Map()) {
  if (/^true$/i.test(clean(row.Is_discontinued))) return null;
  const name = clean(row.name);
  if (!name) throw new Error('A dataset row has no medicine name.');
  const salt_composition = [row.short_composition1, row.short_composition2]
    .map(clean)
    .filter(Boolean)
    .join(' + ');
  const supplement = (enrichment.get(medicineBrandKey(name)) ?? []).find((item) =>
    sameIngredients(salt_composition, item.composition),
  );
  const uses = [
    ...new Set(
      Array.from({ length: 5 }, (_, i) => clean(row['use' + i])).filter(Boolean),
    ),
  ].join('; ');
  const image = clean(supplement?.image_url);
  return {
    name,
    salt_composition,
    habit_forming: /^yes$/i.test(clean(row['Habit Forming'])),
    therapeutic_class: clean(row['Therapeutic Class']),
    action_class: clean(row['Action Class']),
    chemical_class: clean(row['Chemical Class']),
    catalog_uses: plainMedicineLanguage(uses || clean(supplement?.uses)),
    catalog_side_effects: plainMedicineLanguage(
      clean(row.Consolidated_Side_Effects) || clean(supplement?.side_effects),
    ),
    substitutes: [
      ...new Set(
        Array.from({ length: 5 }, (_, i) => clean(row['substitute' + i])).filter(Boolean),
      ),
    ].slice(0, 5),
    image_url: /^https:\/\//i.test(image) ? image : '',
  };
}
