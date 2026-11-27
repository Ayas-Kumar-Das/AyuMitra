// Reads the active ingredients, strength and form from medicine labels. Medicine Search and
// AyuTann use these details to describe a product without mistaking its label strength for a
// recommended dose.

/** Explains label strength without calculating doses or inferring interchangeability.
 * Status labels are educational handling advice, not a verified Indian schedule
 * classification: the legacy catalog has no legal schedule or route field.
 */
export const drugRegistryUrl = 'https://drugregistry.abdm.gov.in';
export function ingredientNames(composition) {
  return String(composition)
    .split(/\s*\+\s*/)
    .map((value) =>
      value
        .replace(/\([^)]*\)/g, ' ')
        .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|iu|units?|%)\b/gi, ' ')
        .replace(/\s+/g, ' ')
        .trim(),
    )
    .filter(Boolean);
}
export function formulationDetails(name, composition, genericName = composition) {
  const ingredients = ingredientNames(composition),
    labels = [];
  const strengths = [...String(composition).matchAll(/\(([^)]*\d[^)]*)\)/g)].map(
    (match) => match[1],
  );
  const form = /capsule/i.test(name)
    ? 'capsules'
    : /tablet|\btab\b/i.test(name)
      ? 'tablets'
      : /drops/i.test(name)
        ? 'drops'
        : /suspension/i.test(name)
          ? 'oral suspension'
          : /syrup|oral solution/i.test(name)
            ? 'oral liquid'
            : /injection|infusion|injectable/i.test(name)
              ? 'injectable form'
              : /cream|gel|ointment/i.test(name)
                ? 'topical form'
                : 'form shown on the pack';
  const modified =
    /\b(?:SR|ER|XR|CR|PR|MR|sustained|extended|controlled|prolonged|modified)\b/i.test(
      name,
    );
  labels.push(
    (strengths.length ? strengths.join(' + ') + ' · ' : '') +
      (modified ? 'modified-release ' : '') +
      form +
      '.',
  );
  if (/\bDT\b|dispersible/i.test(name))
    labels.push('Disperses in water as directed on the pack.');
  const text = ingredients.join(' ').toLowerCase();
  const prescription =
    /\b(?:azithromycin|amoxicillin|clavulanic|cefixime|cef\w+|doxycycline|metronidazole|ciprofloxacin|ofloxacin|prednisolone|prednisone|dexamethasone|betamethasone|hydrocortisone|metformin|glimepiride|insulin|telmisartan|amlodipine|losartan|atorvastatin|domperidone|aceclofenac|serratiopeptidase|dicyclomine|cetirizine|levocetirizine|fexofenadine|hydroxyzine|montelukast|pheniramine)\b/.test(
      text,
    );
  const oral = !/injection|infusion|injectable|suppository|cream|gel|ointment/i.test(
    name,
  );
  const common =
    (oral &&
      ingredients.length === 1 &&
      /^(?:paracetamol|oral rehydration salts|ors)$/i.test(ingredients[0])) ||
    /^(?:ORS|Electral|Electral ORS)$/i.test(name);
  return {
    genericName,
    strengthNote: labels.join(' '),
    prescriptionCategory: prescription
      ? 'prescription'
      : common
        ? 'common-otc'
        : 'unverified',
    prescriptionStatus: prescription
      ? 'Prescription medicine — use only as advised by a doctor'
      : common
        ? 'Commonly available over-the-counter (OTC) — still follow pack limits'
        : 'Prescription status not verified — check the pack and ask a pharmacist',
    regulatoryNote:
      'Educational handling guidance, not a verified schedule classification or permission to self-treat. Indian catalog entries do not include prescription-schedule metadata.',
    drugRegistryUrl,
  };
}
