// Turns common label terms into everyday patient language for Medicine Search and AyuTann.
// These deterministic substitutions explain source material without inventing treatment advice.
const terms = [
  [/\bnausea\b/gi, 'Feeling like vomiting (queasiness)'],
  [/\bvomiting\b/gi, 'Throwing up'],
  [/\b(?:diarrhoea|diarrhea|loose stools)\b/gi, 'Loose motion'],
  [/\bconstipation\b/gi, 'Trouble passing motion (constipation)'],
  [/\b(?:edema|oedema|inflammation)\b/gi, 'Swelling'],
  [/\b(?:drowsiness|somnolence|sedation)\b/gi, 'Feeling sleepy or drowsy'],
  [/\b(?:dizziness|vertigo|light[- ]headedness)\b/gi, 'Feeling dizzy or light-headed'],
  [/\b(?:indigestion|dyspepsia|gastritis|heartburn)\b/gi, 'Acidity or stomach burning'],
  [/\b(?:abdominal pain|stomach cramps)\b/gi, 'Stomach ache or cramps'],
  [/\binsomnia\b/gi, 'Trouble sleeping'],
  [
    /\b(?:allergic reaction|hypersensitivity)\b/gi,
    'Allergy symptoms (such as itching, rash, or swelling)',
  ],
];
export function plainMedicineLanguage(value = '') {
  // Apply once against the original text; replacement words must not be translated again.
  const pattern = new RegExp(terms.map(([re]) => re.source).join('|'), 'gi');
  const protectedTerms = [...new Set(terms.map(([, text]) => text))];
  let text = String(value).replace(/<[^>]*>/g, ' ');
  protectedTerms.forEach((term, index) => {
    text = text.replaceAll(term, `\uE000${index}\uE001`);
  });
  return text
    .replace(
      pattern,
      (match) => terms.find(([re]) => new RegExp(re.source, 'i').test(match))[1],
    )
    .replace(/\uE000(\d+)\uE001/g, (_, index) => protectedTerms[Number(index)])
    .replace(/\s+/g, ' ')
    .trim();
}
export function plainMedicineGuide(guide) {
  return {
    ...guide,
    uses: plainMedicineLanguage(guide.uses),
    sideEffects: (guide.sideEffects ?? []).map(plainMedicineLanguage),
    precautions: plainMedicineLanguage(guide.precautions),
    urgentSigns: (guide.urgentSigns ?? []).map(plainMedicineLanguage),
  };
}
const categories = {
  'ANTI INFECTIVES': 'Infection treatment (Antibiotic / Anti-infective)',
  'PAIN ANALGESICS': 'Pain & fever relief',
  'GASTRO INTESTINAL': 'Stomach & acidity care',
  RESPIRATORY: 'Breathing & allergy care',
  CARDIAC: 'Heart & blood pressure care',
  'ANTI DIABETIC': 'Blood sugar care',
  'NEURO CNS': 'Nerve & mental health care',
  'VITAMINS MINERALS NUTRIENTS': 'Vitamins & nutrition',
};
export const therapeuticCategory = (value) =>
  categories[
    String(value ?? '')
      .toUpperCase()
      .replace(/[^A-Z ]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
  ] || undefined;

// Indian and US ingredient spellings share an identity, without treating strengths as equal.
const aliases = {
  acetaminophen: 'paracetamol',
  albuterol: 'salbutamol',
  frusemide: 'furosemide',
  lignocaine: 'lidocaine',
  amoxycillin: 'amoxicillin',
  thyroxine: 'levothyroxine',
  'potassium clavulanate': 'clavulanic acid',
  'clavulanic acid potassium salt': 'clavulanic acid',
};
export function normalizedIngredient(value) {
  const key = String(value)
    .toLowerCase()
    .replace(/\([^)]*\)/g, ' ')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?)\b/gi, ' ')
    .replace(
      /\s+(?:hydrochloride|dihydrochloride|sodium|potassium|calcium|trihydrate|dihydrate|besylate|maleate)\b/g,
      ' ',
    )
    .replace(/\s+/g, ' ')
    .trim();
  return aliases[String(value).toLowerCase().trim()] ?? aliases[key] ?? key;
}
export const usIngredientName = (value) =>
  ({ paracetamol: 'acetaminophen', salbutamol: 'albuterol' })[
    normalizedIngredient(value)
  ] ?? normalizedIngredient(value);
export const activeIngredients = (value) => [
  ...new Set(
    String(value ?? '')
      .split('+')
      .map(normalizedIngredient)
      .filter(Boolean),
  ),
];
export const sameIngredients = (left, right) => {
  const a = activeIngredients(left).sort().join('|');
  return Boolean(a) && a === activeIngredients(right).sort().join('|');
};
export function howToTake(name, composition, habitForming = false) {
  let advice = /injection|infusion/i.test(name)
    ? 'A trained healthcare professional should give this medicine.'
    : /cream|gel|ointment/i.test(name)
      ? 'Use only on the area and by the route stated on the pack. Avoid eyes unless the product is specifically for eyes.'
      : /syrup|suspension|oral solution/i.test(name)
        ? 'Shake suspensions well and use the measuring device supplied with the medicine.'
        : /drops/i.test(name)
          ? 'Check whether these are eye, ear, nose or oral drops and follow that route on the pack.'
          : 'Follow the pack instructions for this exact form. Swallow standard tablets or capsules with water; do not crush modified-release products. Dispersible or chewable products have different instructions.';
  advice +=
    ' The exact dose and timing must come from your doctor or the product label. Food instructions differ between medicines; check the label or pharmacist rather than assuming all antibiotics or painkillers are taken after food.';
  if (
    habitForming ||
    /metformin|insulin|telmisartan|amlodipine|losartan/i.test(composition)
  )
    advice +=
      ' Do not stop prescribed treatment suddenly; ask your doctor how to change or stop it safely.';
  return advice;
}
// Attach duplicate findings to existing medicine objects so chat callers keep their array contract.
export function withDuplicateIngredients(matches) {
  return matches.map((medicine, index) => ({
    ...medicine,
    duplicateIngredients: [
      ...new Set(
        matches.flatMap((other, otherIndex) =>
          otherIndex === index
            ? []
            : activeIngredients(medicine.genericName).filter((salt) =>
                activeIngredients(other.genericName).includes(salt),
              ),
        ),
      ),
    ],
    combinationNote:
      'Shared ingredients can accidentally double a dose. This check does not verify that medicines are safe to combine; ask a pharmacist.',
  }));
}
