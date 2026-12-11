// Repairs known faults in the generic medicine records before the page or chat sees them. The
// source data mixes product forms, carries pharmacy page leftovers and misfiles some classes.

// Rows that group unrelated products and are not a medicine.
export const isMedicineKey = (key) => !['skin care', 'ayurvedic medicine'].includes(key);

const leftover = /\[|\]|KEYWORD|common side effects of this medicine/i;
const solidForms = ['Tablet', 'Capsule'];
// Tips that only suit a liquid, injection or skin product.
const otherFormTip =
  /infusion|injection|vein|external use|affected area|\bapply|shake well|reconstitution|specified quantity|dispersible|syrup|suspension/i;

function category(row) {
  if (row.key === 'tacrolimus') return 'Immune system';
  // An antibiotic or antifungal swallowed as a tablet is not eye or stomach care.
  const treatsInfection = /^(?:bacterial|fungal) /i.test(row.uses?.[0] ?? '');
  if (
    treatsInfection &&
    row.forms?.some((form) => solidForms.includes(form)) &&
    row.category !== 'Skin'
  )
    return 'Infections';
  return row.category;
}

/** A database row with misleading or unusable text removed. */
export function cleanMedicine(row) {
  const swallowed = row.forms?.some((form) => solidForms.includes(form));
  const text = (value) => (value && !leftover.test(value) ? value : null);
  const works = text(row.how_it_works);
  return {
    ...row,
    category: category(row),
    // "This medicine contains Amlodipine." explains nothing.
    how_it_works:
      works && !/^this medicine (?:is|contains) [^.]{0,40}\.\s*$/i.test(works) ? works : null,
    serious_signs: text(row.serious_signs),
    how_to_take: (row.how_to_take ?? []).filter(
      (tip) => !leftover.test(tip) && !(swallowed && otherFormTip.test(tip)),
    ),
    // The pregnancy, children and other verdicts were counted from single product pages and are
    // wrong for common medicines, so none are shown until they are checked.
    warnings: {},
  };
}
