// Stores bundled plain-language summaries for familiar medicines, including uses, side effects
// and precautions. Medicine Search and AyuTann use these guides when a matching product or
// ingredient is found.

/** Offline educational summaries, not prescribing instructions or a popularity ranking.
 * Exact aliases identify familiar products; variants and strengths are not interchangeable.
 * NHS references support ingredient education, not verification of Indian packaging.
 */
import { plainMedicineGuide } from './plain-medicine-language.js';
import { indianHouseholdGuides } from './indian-household-guides.js';
const warning =
  'Get urgent help for trouble breathing, swelling of the face or throat, or a severe blistering rash.';
const check =
  'Follow the product label and your clinician’s advice. Check suitability in pregnancy, for children, and with other medicines. Do not change prescription treatment on your own.';
const rows = [
  [
    'Paracetamol',
    'Dolo 650|Crocin|Calpol',
    'paracetamol-for-adults',
    'Helps ease mild pain and fever. It does not treat the underlying cause.',
    'Side effects are uncommon with correct use.|Too much can seriously damage the liver, even if you feel well. Seek urgent help after an overdose.',
    'Check cold and pain products for the same ingredient to avoid accidentally doubling up.',
  ],
  [
    'Pantoprazole',
    'Pan-40|Pantocid',
    'pantoprazole',
    'Reduces stomach acid. It is used for acid reflux and some stomach ulcers.',
    'Headache|Loose stools',
    'Persistent stomach symptoms need review rather than repeated self-treatment.',
  ],
  [
    'Cetirizine',
    'Cetzine|Zyrtec',
    'cetirizine',
    'Helps ease allergy symptoms such as sneezing, itching and a runny nose. It can also help with hives.',
    'Sleepiness|Dry mouth|Headache',
    'Avoid driving if sleepy; alcohol can make sleepiness worse.',
  ],
  [
    'Azithromycin',
    'Azithral|Azee',
    'azithromycin',
    'Treats certain bacterial infections. It does not treat ordinary viral colds.',
    'Feeling sick|Loose stools|Stomach discomfort|Seek help for severe or bloody diarrhoea, fainting or a racing heartbeat.',
    'Use only when prescribed and follow the prescribed course.',
  ],
  [
    'Amoxicillin',
    'Amoxil',
    'amoxicillin',
    'Treats certain bacterial infections. It does not treat viral colds.',
    'Feeling sick|Loose stools|Rash',
    'Tell the prescriber about penicillin allergies.',
  ],
  [
    'Amoxicillin + Clavulanic acid',
    'Augmentin 625|Co-amoxiclav',
    'co-amoxiclav',
    'Treats certain bacterial infections with a combination of antibiotics. It is not a cold remedy.',
    'Loose stools|Feeling sick|Thrush|Seek help for yellow skin or eyes or severe diarrhoea.',
    'Tell the prescriber about penicillin allergies or previous liver problems with antibiotics.',
  ],
  [
    'Ibuprofen',
    'Brufen',
    'ibuprofen-for-adults',
    'Helps ease pain, swelling and fever. It can irritate the stomach.',
    'Indigestion|Stomach pain|Feeling sick|Vomiting blood or black stools needs urgent help.',
    'Usually taken with or after food. Check first if you have ulcers, kidney problems, take blood thinners or are pregnant; avoid combining with other similar painkillers.',
  ],
  [
    'Ibuprofen + Paracetamol',
    'Combiflam',
    'ibuprofen-for-adults',
    'Combines two pain-relieving ingredients. It may ease pain and fever but does not treat their cause.',
    'Stomach burning or pain|Feeling sick|Dizziness|Vomiting blood or black stools needs urgent help.',
    'Contains both ibuprofen and paracetamol: check other pain or cold products for duplication. Food does not remove the risk of stomach bleeding. Check first with ulcers, kidney disease or pregnancy.',
  ],
  [
    'Diclofenac',
    'Voveran',
    'diclofenac',
    'Helps reduce pain and swelling in some joint or muscle conditions. Different forms have different instructions.',
    'Stomach pain or indigestion|Feeling sick|Dizziness|Black stools, vomiting blood or chest pain needs urgent help.',
    'Check with a clinician if you have heart, kidney or stomach problems. Do not combine with ibuprofen or similar painkillers without advice.',
  ],
  [
    'Metformin',
    'Glycomet|Glucophage',
    'metformin',
    'Helps control blood sugar in type 2 diabetes. It is sometimes prescribed for other conditions.',
    'Feeling sick|Loose stools|Stomach discomfort',
    'Taking with food can reduce stomach upset. Ask your clinician about sick-day advice if vomiting or dehydrated.',
  ],
  [
    'Atorvastatin',
    'Atorva|Lipitor',
    'atorvastatin',
    'Lowers cholesterol. It can reduce the chance of heart attacks and strokes in people for whom it is prescribed.',
    'Headache|Feeling sick|Digestive upset|Unexplained muscle pain or weakness needs prompt advice.',
    'Check interactions and pregnancy suitability with your clinician.',
  ],
  [
    'Amlodipine',
    'Amlong',
    'amlodipine',
    'Treats high blood pressure and some chest pain conditions. You may not feel a change even when it is working.',
    'Swollen ankles|Headache|Dizziness',
    'Stand up slowly if dizzy and do not stop prescribed treatment without advice.',
  ],
  [
    'Losartan',
    'Losar',
    'losartan',
    'Treats high blood pressure and some heart or kidney conditions. It helps protect health over time.',
    'Dizziness|Feeling tired',
    'Needs kidney and blood salt checks; pregnancy and potassium supplements need clinician advice.',
  ],
  [
    'Omeprazole',
    'Omez',
    'omeprazole',
    'Reduces stomach acid. It is used for reflux and some ulcers.',
    'Headache|Stomach discomfort|Loose stools',
    'Persistent or worsening symptoms need review.',
  ],
  [
    'Loratadine',
    'Claritin',
    'loratadine',
    'Helps with sneezing, runny nose and itchy allergy symptoms. It can also help with hives.',
    'Headache|Sleepiness',
    'Avoid driving if sleepy.',
  ],
  [
    'Fexofenadine',
    'Allegra',
    'fexofenadine',
    'Helps ease allergy symptoms and hives. It is less likely than some antihistamines to cause sleepiness.',
    'Headache|Feeling sick|Dizziness',
    'Avoid driving if affected and ask about interactions with antacids.',
  ],
  [
    'Montelukast',
    'Montair',
    'montelukast',
    'Helps prevent asthma symptoms in some people. It does not relieve a sudden asthma attack.',
    'Headache|Stomach pain|New mood, sleep or behaviour changes need prompt medical advice.',
    'Keep your prescribed rescue treatment available and discuss mood changes with the prescriber.',
  ],
  [
    'Salbutamol',
    'Asthalin',
    'salbutamol-inhaler',
    'An inhaler that helps open the airways during wheezing or breathlessness. Correct inhaler technique matters.',
    'Shaky hands|Faster heartbeat|Headache',
    'Needing it more often or getting little relief needs urgent review.',
  ],
  [
    'Levothyroxine',
    'Thyronorm',
    'levothyroxine',
    'Replaces thyroid hormone when the thyroid is underactive. Blood tests help check the treatment.',
    'Too much can cause shaking, sweating or a racing heart.',
    'Food, iron and calcium can affect absorption; follow the timing your clinician recommends.',
  ],
  [
    'Loperamide',
    'Imodium',
    'loperamide',
    'Can reduce short-term diarrhoea in suitable people. Replacing lost fluids is still important.',
    'Constipation|Stomach discomfort|Feeling sick',
    'Do not self-treat bloody diarrhoea, high fever or severe pain; check suitability for children.',
  ],
  [
    'Lactulose',
    'Duphalac',
    'lactulose',
    'Softens stools to help with constipation. It may take time to work.',
    'Wind|Bloating|Loose stools',
    'Severe unexplained abdominal pain or persistent constipation needs review.',
  ],
  [
    'Ferrous sulfate',
    'Iron tablets',
    'ferrous-sulfate',
    'Replaces iron when iron levels are low. Testing helps identify why iron is low.',
    'Constipation|Feeling sick|Dark stools',
    'Keep away from children; overdose can be dangerous. Tarry stools with illness or pain need urgent advice.',
  ],
  [
    'Folic acid',
    'Folate',
    'folic-acid',
    'Helps replace low folate and supports healthy blood cells. It is also used in pregnancy planning under guidance.',
    'Feeling sick|Bloating',
    'Check vitamin B12 deficiency and medicine interactions with your clinician.',
  ],
  [
    'Aspirin',
    'Disprin',
    'aspirin-for-pain-relief',
    'Can ease pain and fever in suitable adults. Low-dose aspirin for heart protection is a different use and needs its own advice.',
    'Indigestion|Easier bleeding|Vomiting blood or black stools needs urgent help.',
    'Do not give to children under 16 unless prescribed; check ulcers, asthma, pregnancy and blood thinners.',
  ],
  [
    'Doxycycline',
    'Doxy',
    'doxycycline',
    'Treats certain bacterial infections. It does not treat viral colds.',
    'Feeling sick|Sun sensitivity',
    'Follow instructions about water, lying down and separation from iron or antacids. Pregnancy suitability needs advice.',
  ],
  [
    'Fluconazole',
    'Forcan',
    'fluconazole',
    'Treats certain fungal infections when appropriate. Not every itch or discharge is a fungal infection.',
    'Headache|Feeling sick|Stomach discomfort',
    'Check pregnancy suitability and interactions before use.',
  ],
  [
    'Acyclovir',
    'Aciclovir|Zovirax',
    'aciclovir',
    'An antiviral used for certain herpes infections. It does not treat other causes of sores.',
    'Headache|Feeling sick',
    'Check kidney problems and follow advice about fluids.',
  ],
  [
    'Esomeprazole',
    'Nexium',
    'esomeprazole',
    'Reduces stomach acid. It is used for reflux and some ulcers.',
    'Headache|Feeling sick|Loose stools',
    'Ongoing or worsening symptoms need review rather than repeated self-treatment.',
  ],
  [
    'Naproxen',
    'Naprosyn',
    'naproxen',
    'Helps reduce pain and swelling in some joint, muscle and period-pain conditions. It is not suitable for everyone.',
    'Indigestion|Stomach pain|Dizziness|Vomiting blood or black stools needs urgent help.',
    'Usually taken with or after food. Check ulcers, kidney problems, blood thinners and pregnancy; do not combine with ibuprofen or similar painkillers without advice.',
  ],
  [
    'Domperidone',
    'Motilium',
    'domperidone',
    'Can help with nausea and vomiting when prescribed for a suitable person. It is not a general remedy for every stomach complaint.',
    'Dry mouth|A racing heartbeat or fainting needs urgent help.',
    'Heart rhythm problems and interactions need clinician review.',
  ],
  [
    'Colecalciferol',
    'Vitamin D3',
    'colecalciferol',
    'Replaces vitamin D when levels are low or helps prevent deficiency in suitable people. It supports bone and muscle health.',
    'Stomach discomfort can occur.|Too much can cause thirst, frequent urination, nausea or confusion.',
    'Check other supplements for vitamin D and calcium to avoid doubling up. Kidney problems need advice.',
  ],
  [
    'Simeticone',
    'Simethicone',
    'simeticone',
    'May help ease trapped wind and bloating. It does not identify or treat every cause of stomach pain.',
    'Side effects are uncommon.',
    'Check combination-product ingredients. Persistent or severe abdominal pain needs assessment.',
  ],
  [
    'Clotrimazole',
    'Canesten',
    'clotrimazole',
    'Treats certain fungal infections of the skin or thrush, depending on the product. Different forms are used in different places.',
    'Local irritation|Burning or stinging',
    'Use only the form intended for the affected area. A first or uncertain episode needs advice.',
  ],
  [
    'Senna',
    'Senokot',
    'senna',
    'Helps relieve constipation by encouraging bowel movement. It is usually used for a short time.',
    'Stomach cramps|Loose stools',
    'Persistent constipation or unexplained severe abdominal pain needs review.',
  ],
  [
    'Bisacodyl',
    'Dulcolax',
    'bisacodyl',
    'Helps relieve constipation. Tablets and suppositories have different instructions.',
    'Stomach cramps|Feeling sick|Loose stools',
    'Avoid repeated long-term use without advice. Severe pain or vomiting needs assessment.',
  ],
  [
    'Metronidazole',
    'Flagyl|Metrogyl',
    'metronidazole',
    'Treats certain bacterial or parasite infections when prescribed. It is not a routine treatment for every episode of loose stools.',
    'Feeling sick|Metallic taste|Loose stools',
    'Avoid alcohol during treatment and for 48 hours afterwards. Check interactions and follow the prescribed course.',
  ],
];
export const householdGuides = rows.map(
  ([name, aliases, slug, uses, effects, precautions]) => ({
    id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name,
    aliases: [name, ...aliases.split('|')],
    uses,
    sideEffects: [...effects.split('|'), warning],
    precautions: precautions + ' ' + check,
    sourceUrl: 'https://www.nhs.uk/medicines/' + slug + '/',
    status: 'reviewed-summary',
  }),
);
// These combinations need their own warnings rather than a single-ingredient substitution.
householdGuides.push({
  id: 'pan-d',
  name: 'Pan-D',
  aliases: ['Pan-D'],
  uses: 'Relieves heartburn and acid reflux by reducing stomach acid and helping the stomach empty.',
  sideEffects: [
    'Headache',
    'Dry mouth',
    'Stomach discomfort',
    'A racing or irregular heartbeat or fainting needs urgent help.',
    warning,
  ],
  precautions:
    'Domperidone can affect heart rhythm and interact with other medicines. Do not assume Pan-D and Pan-40 are interchangeable. ' +
    check,
  sourceUrl: 'https://www.alkemlabs.com/pdf/adverse/PAN%20D.pdf',
  status: 'reviewed-summary',
});
householdGuides.push({
  id: 'ors',
  name: 'ORS',
  aliases: ['ORS', 'Oral rehydration salts', 'Electral'],
  uses: 'Replaces water and salts lost through diarrhoea or vomiting. It helps with dehydration but does not treat the cause of the illness.',
  sideEffects: [
    'Usually well tolerated when mixed correctly.',
    'Severe dehydration, confusion, very little urine or inability to keep fluids down needs urgent help.',
  ],
  precautions:
    'Mix the sachet with exactly the amount of safe water stated on its label. Do not add extra salt or sugar. Ask about suitability with kidney problems.',
  sourceUrl: 'https://www.nhs.uk/conditions/dehydration/',
  status: 'reviewed-summary',
});
householdGuides.push({
  id: 'telmisartan',
  name: 'Telmisartan',
  aliases: ['Telmisartan', 'Telma'],
  uses: 'Treats high blood pressure. Some people are prescribed it to lower their risk of heart and circulation problems.',
  sideEffects: [
    'Dizziness',
    'Light-headedness',
    'Fainting, severe weakness or swelling of the face needs urgent help.',
  ],
  precautions:
    'Pregnancy, kidney problems and potassium supplements need clinician review. Blood pressure and blood tests may be needed. ' +
    check,
  sourceUrl: 'https://medlineplus.gov/druginfo/meds/a601249.html',
  status: 'reviewed-summary',
});
householdGuides.push({
  id: 'ondansetron',
  name: 'Ondansetron',
  aliases: ['Ondansetron', 'Emeset', 'Ondem'],
  uses: 'Helps prevent or treat nausea and vomiting in certain situations when prescribed. Persistent vomiting needs assessment of its cause.',
  sideEffects: [
    'Headache',
    'Constipation',
    'A racing heartbeat, fainting or severe dizziness needs urgent help.',
  ],
  precautions:
    'Check heart rhythm problems and interactions with other medicines. ' + check,
  sourceUrl: 'https://medlineplus.gov/druginfo/meds/a601209.html',
  status: 'reviewed-summary',
});
householdGuides.push(...indianHouseholdGuides);
// Separate saline products from medicated sprays to keep their precautions distinct.
const nhsDecongestants = 'https://www.nhs.uk/medicines/decongestants/';
const nhsSaline = 'https://www.nhs.uk/conditions/sinusitis-sinus-infection/';
const nasalGuides = [
  ['otrivin', 'Otrivin', 'Xylometazoline', false],
  ['otrivin-saline', 'Otrivin Saline', 'Sodium chloride', true],
  ['otrivin-oxy', 'Otrivin Oxy', 'Oxymetazoline', false],
  ['nasivion', 'Nasivion', 'Oxymetazoline', false],
  ['sodium-chloride-nasal-drops', 'Sodium Chloride Nasal Drops', 'Sodium chloride', true],
];
for (const [id, name, genericName, saline] of nasalGuides) {
  householdGuides.push({
    id,
    name,
    genericName,
    aliases: [name],
    uses: saline
      ? 'Moistens dry nasal passages and helps rinse away mucus.'
      : 'Temporarily relieves a blocked nose.',
    sideEffects: saline
      ? ['Temporary stinging or irritation.']
      : ['Nasal stinging, dryness or discomfort.'],
    precautions: saline
      ? 'Use a product labeled for nasal use and follow its leaflet. Do not share the nozzle.'
      : 'Check the exact formulation and age limits on the pack. Follow any shorter leaflet limit and do not use longer than five days because congestion can rebound. Ask a pharmacist about suitability in pregnancy or with high blood pressure.',
    sourceUrl: saline ? nhsSaline : nhsDecongestants,
    status: 'reviewed-summary',
  });
}

// Keep urgent warnings separate from common effects for the four-card reader.
// Upgrade bundled records before they enter either cache, preserving all warnings.
for (const guide of householdGuides) {
  guide.genericName ??= guide.id === 'pan-d' ? 'Pantoprazole + Domperidone' : guide.name;
  guide.urgentSigns ??= [];
  guide.sideEffects = guide.sideEffects.filter((effect) => {
    if (
      /urgent|seek help|needs? (?:prompt|urgent|help)|overdose|too much|new mood|unexplained muscle/i.test(
        effect,
      )
    ) {
      guide.urgentSigns.push(effect);
      return false;
    }
    return true;
  });
  if (!guide.sideEffects.length)
    guide.sideEffects = ['Side effects vary; check the official reference.'];
  if (!guide.urgentSigns.includes(warning)) guide.urgentSigns.push(warning);
  guide.precautions = guide.precautions.replace(' ' + check, '');
  if (guide.name === 'Clotrimazole') guide.aliases.push('Candid');
}

// Normalize every bundled guide before either assistant reads it.
for (const guide of householdGuides) Object.assign(guide, plainMedicineGuide(guide));
