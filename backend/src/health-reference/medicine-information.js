// Adds sourced general education only for recognized single-ingredient catalog compositions.
// Combination medicines and unknown ingredients remain explicitly unclassified.
export function medicineInformation(composition) {
  if (typeof composition !== 'string') return null;
  const ingredient = composition
    .replace(/\([^)]*\)/g, '')
    .replace(/\b\d+(?:\.\d+)?\s*(?:mg|mcg|g|ml|%)\b/gi, '')
    .trim()
    .toLowerCase();
  const information = {
    paracetamol: {
      uses: 'Relief of pain and fever.',
      precautions:
        'Side effects are uncommon with correct use. Taking too much can damage the liver. Check other products for the same ingredient.',
      source: 'https://www.nhs.uk/medicines/paracetamol-for-adults/',
    },
    ibuprofen: {
      uses: 'Relief of pain, inflammation and fever.',
      precautions:
        'Can cause indigestion, nausea or stomach pain. Check with a pharmacist if you have stomach ulcers, kidney problems, take other medicines or are pregnant.',
      source: 'https://www.nhs.uk/medicines/ibuprofen-for-adults/',
    },
    amoxicillin: {
      uses: 'An antibiotic used for certain bacterial infections when prescribed.',
      precautions:
        'Can cause nausea, diarrhoea or rash. Tell your clinician about penicillin allergies. Antibiotics do not treat viral colds.',
      source: 'https://www.nhs.uk/medicines/amoxicillin/',
    },
  };
  return information[ingredient] ?? null;
}
