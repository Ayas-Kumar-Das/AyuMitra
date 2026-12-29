// Lists common conditions, operations and medicine allergies with the everyday words people use
// for them. The profile fields search it while someone types, on the device, with no network call.

/** A name to save, followed by other words that should find it. */
export type HealthSuggestion = readonly [name: string, words?: string];

export const medicineExamples: readonly HealthSuggestion[] = [
  ['Pan-D'],
  ['Telma 40'],
  ['Metformin 500'],
];

// The first three of each list show as examples before anything is typed.
export const conditionSuggestions: readonly HealthSuggestion[] = [
  ['Diabetes', 'sugar shugar madhumeh diabetis type 1 2'],
  ['High blood pressure', 'bp hypertension raktchap'],
  ['Asthma', 'dama asthama ashtma saans inhaler wheezing'],
  ['Low blood pressure', 'bp hypotension'],
  ['Low blood sugar', 'hypoglycemia'],
  ['Thyroid disorder', 'thairoid thyriod'],
  ['Underactive thyroid', 'low thyroid hypothyroidism'],
  ['Overactive thyroid', 'high thyroid hyperthyroidism'],
  ['High cholesterol', 'fat lipid triglycerides'],
  ['Heart disease', 'dil cardiac blockage coronary artery'],
  ['Past heart attack', 'dil cardiac'],
  ['Heart failure', 'dil weak cardiac'],
  ['Irregular heartbeat', 'dil arrhythmia atrial fibrillation dhadkan palpitations'],
  ['Hole in the heart (VSD)', 'vsd asd dil chhed ventricular septal defect congenital'],
  ['Past stroke', 'paralysis lakwa laqwa brain attack'],
  ['Migraine', 'migrane headache sir sar dard adhkapari'],
  ['Epilepsy', 'fits mirgi seizures daura'],
  ['Parkinson’s disease', 'parkinsons tremor'],
  ['Memory loss (dementia)', 'dementia alzheimers bhulne'],
  ['Gastritis', 'gas acidity stomach pet'],
  ['Acid reflux (GERD)', 'gerd acidity heartburn gas seene jalan'],
  ['Stomach ulcer', 'peptic ulcer pet alsar'],
  ['Irritable bowel syndrome (IBS)', 'ibs pet stomach'],
  ['Piles', 'bawasir haemorrhoids hemorrhoids'],
  ['Anal fissure', 'fissure'],
  ['Long-term constipation', 'kabz kabj qabz'],
  ['Fatty liver', 'jigar'],
  ['Hepatitis B', 'liver jaundice piliya'],
  ['Hepatitis C', 'liver jaundice piliya'],
  ['Liver cirrhosis', 'jigar'],
  ['Gallstones', 'pathri pitt gallbladder gall bladder stone'],
  ['Kidney stones', 'pathri gurda gurde stone'],
  ['Long-term kidney disease', 'ckd gurda chronic renal dialysis'],
  ['Frequent urine infections', 'uti urinary peshab'],
  ['Enlarged prostate', ''],
  ['PCOS', 'pcod periods irregular polycystic'],
  ['Endometriosis', 'periods pain'],
  ['Fibroids', 'rasoli gaanth uterus'],
  ['Pregnancy', 'pregnant garbhvati expecting'],
  ['Breastfeeding', 'lactating nursing'],
  ['Menopause', 'periods stopped'],
  ['Anaemia', 'anemia khoon ki kami low haemoglobin hemoglobin iron'],
  ['Thalassaemia', 'thalassemia'],
  ['Sickle cell disease', 'anaemia anemia'],
  ['G6PD deficiency', 'g6pd'],
  ['Bleeding disorder', 'haemophilia hemophilia'],
  ['Past blood clot', 'dvt clot'],
  ['Tuberculosis (TB)', 'tb tapedik'],
  ['COPD', 'bronchitis lungs smoking emphysema'],
  ['Sinusitis', 'sinus'],
  ['Dust or pollen allergy', 'rhinitis sneezing hay fever'],
  ['Sleep apnoea', 'sleep apnea snoring kharrate'],
  ['Arthritis', 'gathiya joint pain jodon'],
  ['Rheumatoid arthritis', 'gathiya joint'],
  ['Gout', 'uric acid'],
  ['Osteoporosis', 'weak bones haddi'],
  ['Neck spondylosis', 'cervical spondylitis gardan'],
  ['Slipped disc', 'back kamar sciatica'],
  ['Vitamin D deficiency', ''],
  ['Vitamin B12 deficiency', ''],
  ['Eczema', 'dermatitis khujli skin'],
  ['Psoriasis', 'skin'],
  ['Vitiligo', 'white patches safed daag'],
  ['Fungal skin infection', 'daad ringworm khujli'],
  ['Glaucoma', 'kala motia eye'],
  ['Cataract', 'motiyabind safed motia eye'],
  ['Hearing loss', 'deaf behra'],
  ['Anxiety', 'ghabrahat panic'],
  ['Depression', 'udaasi'],
  ['Bipolar disorder', ''],
  ['HIV', 'aids'],
  ['Cancer', 'tumour tumor'],
  ['Lupus', 'sle'],
  ['Hernia', ''],
  ['Varicose veins', ''],
];

export const surgerySuggestions: readonly HealthSuggestion[] = [
  ['Appendix removal', 'appendectomy appendicitis'],
  ['Caesarean section', 'c section csection cesarean delivery baby'],
  ['Cataract surgery', 'eye motiyabind aankh lens'],
  ['Gallbladder removal', 'gall bladder pathri pitt stone cholecystectomy'],
  ['Kidney stone removal', 'pathri gurda'],
  ['Hernia repair', ''],
  ['Piles surgery', 'bawasir haemorrhoids hemorrhoids laser'],
  ['Fissure or fistula surgery', 'anal'],
  ['Heart stent (angioplasty)', 'stent angioplasty dil blockage'],
  ['Heart bypass surgery', 'dil open cabg'],
  ['Heart valve surgery', 'dil'],
  ['Pacemaker', 'heart dil'],
  ['Heart hole repair', 'dil vsd asd chhed'],
  ['Uterus removal (hysterectomy)', 'hysterectomy bachedani bachadani womb'],
  ['Family planning operation', 'tubectomy tubal ligation vasectomy nasbandi sterilisation'],
  ['Abortion or miscarriage procedure (D&C)', 'dnc d&c'],
  ['Ovarian cyst removal', 'ovary'],
  ['Fibroid removal', 'rasoli myomectomy'],
  ['Breast surgery', 'lump mastectomy'],
  ['Prostate surgery', 'turp'],
  ['Kidney transplant', 'gurda'],
  ['Kidney removal', 'gurda nephrectomy'],
  ['Liver transplant', 'jigar'],
  ['Knee replacement', 'ghutna ghutne joint'],
  ['Hip replacement', 'joint kulha'],
  ['Knee ligament surgery', 'acl ghutna'],
  ['Broken bone surgery', 'fracture plate rod haddi screw'],
  ['Spine surgery', 'back disc kamar reedh'],
  ['Brain surgery', 'dimag'],
  ['Thyroid surgery', 'goitre thyroidectomy'],
  ['Tonsil removal', 'tonsillectomy throat gala'],
  ['Sinus or nose surgery', 'septoplasty naak septum'],
  ['Ear surgery', 'kaan eardrum'],
  ['Laser eye surgery (LASIK)', 'lasik aankh specs'],
  ['Weight-loss surgery', 'bariatric gastric bypass'],
  ['Wisdom tooth removal', 'daant akal'],
  ['Cancer surgery', 'tumour tumor'],
  ['Skin graft', 'burn'],
];

export const allergySuggestions: readonly HealthSuggestion[] = [
  ['Penicillin allergy', 'amoxicillin augmentin ampicillin mox antibiotic'],
  ['Ibuprofen / NSAID sensitivity', 'brufen combiflam diclofenac voveran painkiller naproxen'],
  ['Sulfonamide allergy', 'sulfa sulpha septran bactrim cotrimoxazole antibiotic'],
  ['Aspirin allergy', 'disprin ecosprin painkiller'],
  ['Paracetamol allergy', 'crocin dolo calpol acetaminophen'],
  ['Cephalosporin allergy', 'cefixime ceftriaxone cephalexin taxim antibiotic'],
  ['Ciprofloxacin / quinolone allergy', 'cipro ofloxacin levofloxacin antibiotic'],
  ['Azithromycin / macrolide allergy', 'azithral erythromycin clarithromycin antibiotic'],
  ['Doxycycline / tetracycline allergy', 'antibiotic'],
  ['Metronidazole allergy', 'flagyl metrogyl'],
  ['Codeine / opioid allergy', 'morphine tramadol cough syrup'],
  ['Anaesthetic allergy', 'anesthesia anaesthesia lignocaine lidocaine numbing injection'],
  ['Contrast dye allergy', 'ct scan iodine'],
  ['Epilepsy medicine allergy', 'phenytoin carbamazepine fits'],
  ['Vaccine allergy', 'injection tika'],
  ['Insulin allergy', 'injection'],
  ['Latex allergy', 'rubber gloves'],
];

const wordsOf = (text: string) =>
  text
    .toLowerCase()
    .normalize('NFKC')
    .split(/[^\p{L}\p{M}\p{N}&]+/u)
    .filter(Boolean);
// These say nothing about which entry is meant: "appendix ka operation" should search "appendix".
const filler = new Set(
  'operation surgery opration removal allergy disease problem bimari ka ki ke hai hua hui my the of in from to'.split(
    ' ',
  ),
);
/** Names matching every typed word by its beginning, best matches first. */
export function matchSuggestions(typed: string, list: readonly HealthSuggestion[]): string[] {
  const all = wordsOf(typed);
  const useful = all.filter((word) => !filler.has(word));
  const wanted = useful.length ? useful : all;
  if (!wanted.length) return [];
  return list
    .map(([name, words = ''], order) => {
      const own = wordsOf(name);
      const every = [...own, ...wordsOf(words)];
      if (!wanted.every((word) => every.some((known) => known.startsWith(word)))) return null;
      const inName = wanted.every((word) => own.some((known) => known.startsWith(word)));
      // A complete everyday word counts before half a name: "sugar" means Diabetes first.
      const whole = wanted.every((word) => every.includes(word));
      const rank = own[0].startsWith(wanted[0]) ? 0 : whole ? 1 : inName ? 2 : 3;
      return { name, rank, order };
    })
    .filter((match) => match !== null)
    .sort((a, b) => a.rank - b.rank || a.order - b.order)
    .map((match) => match.name);
}
