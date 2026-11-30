// Adds familiar Indian brand names and ingredient summaries to the bundled medicine guides.
// Medicine Search and AyuTann use these entries to recognize medicines users know by brand.

/** Additional Indian names linked to ingredient education. These summaries do
 * not certify a package, formulation or clinical suitability. Brand families
 * with differing ingredients explicitly require a label check.
 */
import { plainMedicineGuide } from './plain-medicine-language.js';
const rows = [
  [
    'Aceclofenac',
    'Zerodol|Hifenac',
    'Eases joint pain and swelling in conditions such as arthritis.',
    'Stomach upset|Feeling sick|Dizziness',
    'Check ulcers, kidney or heart problems, pregnancy and other painkillers. Usually taken with food.',
    'Vomiting blood, black stools or new chest pain needs urgent help.',
    'https://www.medicines.org.uk/emc/product/6578/pil',
  ],
  [
    'Levocetirizine',
    'Levocet|Xyzal',
    'Helps ease sneezing, runny nose and itchy allergy symptoms. It can also help with hives.',
    'Sleepiness|Dry mouth|Tiredness',
    'Avoid alcohol and driving if sleepy. Kidney problems and pregnancy need advice.',
    'Severe sleepiness, breathing trouble or facial swelling needs urgent help.',
    'https://medlineplus.gov/druginfo/meds/a607056.html',
  ],
  [
    'Cefixime',
    'Zifi|Taxim-O',
    'Treats certain bacterial infections. It does not treat viral colds.',
    'Loose stools|Feeling sick|Stomach discomfort',
    'Tell the prescriber about antibiotic allergies. Follow the prescribed course.',
    'Severe or bloody diarrhoea, breathing trouble or a blistering rash needs urgent help.',
    'https://medlineplus.gov/druginfo/meds/a690007.html',
  ],
  [
    'Hydroxyzine',
    'Atarax',
    'Eases allergy-related itching and is also used for some anxiety symptoms.',
    'Sleepiness|Dry mouth|Dizziness',
    'Avoid alcohol and driving if sleepy. Heart rhythm problems, pregnancy and other sedating medicines need review.',
    'Fainting, a racing heartbeat or trouble waking needs urgent help.',
    'https://medlineplus.gov/druginfo/meds/a682866.html',
  ],
  [
    'Pheniramine',
    'Avil 25|Avil 50|Avil',
    'An antihistamine used for allergy symptoms. Check the label: Avil branding and formulations can differ.',
    'Sleepiness|Dry mouth|Blurred vision',
    'Do not assume an Avil product contains pheniramine without checking its label. Avoid alcohol and driving if sleepy.',
    'Severe sleepiness, confusion, seizures or breathing trouble needs urgent help.',
    'https://www.sanofi.com/assets/countries/india/docs/consumer-healthcare/for-healthcare-professionals/products-information/avil-pi-25072019.pdf',
  ],
  [
    'Calcium + Vitamin D',
    'Shelcal|Shelcal 500',
    'Helps replace low calcium or vitamin D when needed. It supports bone health but is not a general cure for weakness.',
    'Constipation|Wind|Stomach discomfort',
    'Kidney stones, kidney problems and other supplements need review. Separate from interacting medicines as advised.',
    'Marked thirst, vomiting, confusion or an irregular heartbeat needs urgent advice.',
    'https://www.nhs.uk/medicines/colecalciferol/',
  ],
  [
    'Vitamin B-complex + Vitamin C',
    'Becosules',
    'Replaces B vitamins and vitamin C when levels are low or needs are increased. It is not a substitute for assessing persistent tiredness.',
    'Stomach upset can occur.|Urine may become bright yellow.',
    'Check the exact variant and other supplements. Pregnancy and medicine interactions need advice.',
    'Face or throat swelling, breathing trouble or a severe rash needs urgent help.',
    'https://labeling.pfizer.com/ShowLabeling.aspx?id=14807',
  ],
  [
    'Vitamin C',
    'Limcee|Ascorbic acid',
    'Helps prevent or replace low vitamin C. Taking extra does not replace a balanced diet.',
    'Stomach discomfort|Loose stools at high intakes',
    'Check other supplements. Kidney stones or kidney problems need advice before taking extra.',
    'Severe side pain, blood in urine or breathing trouble needs urgent advice.',
    'https://www.nhs.uk/conditions/vitamins-and-minerals/vitamin-c/',
  ],
  [
    'Antacid + anti-gas ingredients',
    'Digene|Gelusil|Digene Gel|Gelusil MPS',
    'Can temporarily ease acid indigestion and trapped wind. Ingredients differ between brands and formulations; check the product label.',
    'Constipation or loose stools|Stomach cramps',
    'Can affect absorption of other medicines. Kidney problems, pregnancy and frequent symptoms need advice.',
    'Chest pain, vomiting blood, black stools or trouble swallowing needs urgent assessment.',
    'https://www.nhs.uk/medicines/antacids/',
  ],
  [
    'Dicyclomine + Paracetamol',
    'Cyclopam|Cyclopam tablets',
    'Eases painful gut cramps. Other Cyclopam forms can have different ingredients.',
    'Dry mouth|Dizziness|Blurred vision',
    'Check the label and other paracetamol products. Avoid driving if affected; pregnancy, glaucoma or urinary problems need review.',
    'Severe worsening belly pain, inability to pass urine, fainting or suspected overdose needs urgent help.',
    'https://medlineplus.gov/druginfo/meds/a684007.html',
  ],
  [
    'Mefenamic acid + Dicyclomine',
    'Meftal-Spas|Meftal Spas',
    'Eases period pain and some other painful cramps. Drops and injections have different ingredients.',
    'Stomach upset|Dry mouth|Dizziness',
    'Check ulcers, kidney problems, pregnancy and other painkillers. Food does not prevent all stomach-bleeding risk.',
    'Vomiting blood, black stools or severe worsening belly pain needs urgent help.',
    'https://medlineplus.gov/druginfo/meds/a681028.html',
  ],
  [
    'Povidone-iodine',
    'Betadine',
    'An antiseptic used in suitable products for skin cleansing and minor wounds. Gargles, skin solutions and other forms are not interchangeable.',
    'Local irritation|Skin redness',
    'Check the intended use on the label. Thyroid problems, pregnancy and prolonged or large-area use need advice. Do not swallow skin solutions.',
    'Severe irritation, swelling, breathing trouble or an infected deep wound needs prompt help.',
    'https://dailymed.nlm.nih.gov/dailymed/search.cfm?query=povidone+iodine',
  ],
];
export const indianHouseholdGuides = rows.map(
  ([genericName, aliases, uses, effects, precautions, urgent, sourceUrl]) => ({
    id: genericName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
    name: genericName,
    genericName,
    aliases: [genericName, ...aliases.split('|')],
    uses,
    sideEffects: effects.split('|'),
    precautions,
    urgentSigns: [urgent],
    sourceUrl,
    status: 'reviewed-summary',
  }),
);

// Keep the standalone Indian guide export readable too.
for (const guide of indianHouseholdGuides)
  Object.assign(guide, plainMedicineGuide(guide));
