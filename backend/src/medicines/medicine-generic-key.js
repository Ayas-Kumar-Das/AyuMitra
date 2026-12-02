// Turns any way of writing a medicine's ingredients into one stable "generic key", so that
// every brand of the same medicine groups together. Used by the generic-medicine importer and
// by the Medicines search, so both sides agree on what counts as the same medicine.
//
// Examples (all become "amoxycillin+clavulanic acid"):
//   "Amoxycillin  (500mg) + Clavulanic Acid (125mg)"      (A–Z catalog style)
//   "Amoxicillin 500mg + Potassium Clavulanate 125mg"     (pharmacy label style)

// Different spellings or salt forms of the same active ingredient, mapped to the spelling used
// in the Indian catalog.
const aliases = {
  acetaminophen: 'paracetamol',
  'paracetamol acetaminophen': 'paracetamol',
  'acetaminophen paracetamol': 'paracetamol',
  amoxicillin: 'amoxycillin',
  'potassium clavulanate': 'clavulanic acid',
  'clavulanate potassium': 'clavulanic acid',
  'clavulanic acid potassium salt': 'clavulanic acid',
  'diluted potassium clavulanate': 'clavulanic acid',
  salbutamol: 'salbutamol',
  albuterol: 'salbutamol',
  'vitamin c': 'ascorbic acid',
  'vitamin b12': 'methylcobalamin',
  'vitamin d3': 'cholecalciferol',
};

// Salt words dropped from the end of a drug name ("Pantoprazole Sodium" -> "pantoprazole").
// Mineral medicines such as "Potassium Chloride" or "Ferrous Sulphate" are left alone because
// their first word is itself the ingredient.
const saltSuffix =
  /\s+(?:hydrochloride|dihydrochloride|hcl|sodium|potassium|calcium|magnesium|maleate|besylate|besilate|succinate|tartrate|mesylate|fumarate|monohydrate|dihydrate|trihydrate|hyclate|bromide|acetate|sulphate|sulfate|phosphate|citrate)$/;
const mineralFirst =
  /^(?:sodium|potassium|calcium|magnesium|ferrous|ferric|zinc|iron|copper|aluminium|aluminum)\b/;

/** Cleans one ingredient name: removes strength, pharmacopoeia marks and salt words. */
export function cleanIngredient(raw) {
  let name = String(raw)
    .toLowerCase()
    .replace(/\(.*?\)/g, ' ')
    // Cut at the first strength number: "paracetamol 650 mg", "clindamycin 1 %".
    .replace(
      /\s\d[\d.,/]*\s*(?:mg|mcg|µg|g|gm|ml|iu|%|w\/w|w\/v|v\/v|units?|lac|million|billion)?\b.*$/u,
      ' ',
    )
    .replace(/\b(?:ip|bp|usp|i\.p\.|b\.p\.)\b/g, ' ')
    // Keep digits that belong to a name, such as "vitamin d3" or "omega 3".
    .replace(/[^a-z0-9\s-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!mineralFirst.test(name)) {
    for (let i = 0; i < 2 && saltSuffix.test(name) && name.split(' ').length > 1; i++)
      name = name.replace(saltSuffix, '');
  }
  return aliases[name] ?? name;
}

/** Splits a composition string into cleaned, de-duplicated, sorted ingredient names. */
export function genericIngredients(composition) {
  const parts = String(composition ?? '')
    .split(/\s*\+\s*|\s*,\s*(?=[a-z])/i)
    .map(cleanIngredient)
    .filter((name) => name.length >= 2);
  return [...new Set(parts)].sort();
}

/** The stable key for a composition, e.g. "caffeine+paracetamol"; '' when nothing is readable. */
export const genericKey = (composition) => genericIngredients(composition).join('+');

/** Title-cased display name for a key, e.g. "Amoxycillin + Clavulanic Acid". */
export const genericDisplayName = (key) =>
  key
    .split('+')
    .map((part) => part.replace(/\b[a-z]/g, (letter) => letter.toUpperCase()))
    .join(' + ');

/** Lower-case letters and digits only; used to match what people type against brand names. */
export const searchKey = (text) =>
  String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '');
