// Everyday symptom words people type in English letters, per Indian language, mapped to the
// English search terms AyuTann's guideline search understands. A message only uses the
// words of the language it was detected as, so Malayalam "pani" (fever) never matches Hindi
// "pani" (water). Spellings were checked against the Aksharantar and IndicXlit Romanized
// vocabularies where those datasets contain the word (see backend/DATASETS_README.md).

/** language code -> [Romanized phrase, English search terms] */
export const romanizedSymptomTerms = {
  hi: [
    ['bukhar', 'fever'], ['sar dard', 'headache'], ['sir dard', 'headache'], ['khansi', 'cough'],
    ['pet dard', 'abdominal pain'], ['pet mein dard', 'abdominal pain'], ['ulti', 'vomiting'],
    ['dast', 'diarrhea'], ['gale mein dard', 'sore throat'], ['jukam', 'common cold'],
    ['chakkar', 'dizziness'], ['kamzori', 'weakness'], ['khujli', 'itching'],
    ['saans phoolna', 'breathlessness'], ['peshab mein jalan', 'burning urination'],
    ['neend nahi', 'sleep problems'], ['ghabrahat', 'anxiety'],
  ],
  od: [
    ['jwara', 'fever'], ['jara', 'fever'], ['munda bindha', 'headache'], ['mundabindha', 'headache'],
    ['kasa', 'cough'], ['peta bindha', 'abdominal pain'], ['peta betha', 'abdominal pain'],
    ['banti', 'vomiting'], ['jhada', 'diarrhea'], ['tanti betha', 'sore throat'],
    ['tanti poduchi', 'sore throat'], ['thanda', 'common cold'], ['mundabula', 'dizziness'],
    ['durbala', 'weakness'], ['kundei', 'itching'], ['nisshwas', 'breathlessness'],
    ['pariswa jaluchi', 'burning urination'], ['nida heuni', 'sleep problems'], ['chinta', 'anxiety'],
  ],
  bn: [
    ['jor', 'fever'], ['jwor', 'fever'], ['matha byatha', 'headache'], ['matha betha', 'headache'],
    ['kashi', 'cough'], ['pet byatha', 'abdominal pain'], ['pete byatha', 'abdominal pain'],
    ['bomi', 'vomiting'], ['patla paikhana', 'diarrhea'], ['pet kharap', 'diarrhea'],
    ['gola byatha', 'sore throat'], ['sordi', 'common cold'], ['matha ghora', 'dizziness'],
    ['durbol', 'weakness'], ['chulkani', 'itching'], ['shash koshto', 'breathlessness'],
    ['prosrab jala', 'burning urination'], ['ghum hocche na', 'sleep problems'],
    ['ombol', 'acidity'], ['buk jala', 'heartburn'], ['chinta', 'anxiety'],
  ],
  ta: [
    ['kaichal', 'fever'], ['kaaichal', 'fever'], ['juram', 'fever'], ['thalai vali', 'headache'],
    ['thala vali', 'headache'], ['irumal', 'cough'], ['vayiru vali', 'abdominal pain'],
    ['vayitru vali', 'abdominal pain'], ['vaanthi', 'vomiting'], ['vanthi', 'vomiting'],
    ['vayitru pokku', 'diarrhea'], ['thondai vali', 'sore throat'], ['jaladosham', 'common cold'],
    ['thalai suthal', 'dizziness'], ['sorvu', 'weakness'], ['arippu', 'itching'],
    ['moochu thinaral', 'breathlessness'], ['siruneer erichal', 'burning urination'],
    ['thookam varala', 'sleep problems'], ['nenju erichal', 'heartburn'], ['kavalai', 'anxiety'],
  ],
  te: [
    ['jwaram', 'fever'], ['jvaram', 'fever'], ['tala noppi', 'headache'], ['thala noppi', 'headache'],
    ['daggu', 'cough'], ['kadupu noppi', 'abdominal pain'], ['vanthulu', 'vomiting'],
    ['vanti', 'vomiting'], ['virochanalu', 'diarrhea'], ['motions', 'diarrhea'],
    ['gontu noppi', 'sore throat'], ['jalubu', 'common cold'], ['tala tirugudu', 'dizziness'],
    ['neerasam', 'weakness'], ['dhuradha', 'itching'], ['ayasam', 'breathlessness'],
    ['mutram manta', 'burning urination'], ['nidra raavatledu', 'sleep problems'],
    ['gundelo manta', 'heartburn'], ['andolana', 'anxiety'],
  ],
  mr: [
    ['taap', 'fever'], ['tap', 'fever'], ['doke dukhi', 'headache'], ['doke dukhat', 'headache'],
    ['khokla', 'cough'], ['pot dukhat', 'abdominal pain'], ['pot dukhi', 'abdominal pain'],
    ['ulti', 'vomiting'], ['julab', 'diarrhea'], ['ghasa dukhat', 'sore throat'],
    ['sardi', 'common cold'], ['chakkar', 'dizziness'], ['ashaktapana', 'weakness'],
    ['khaj', 'itching'], ['dam lagto', 'breathlessness'], ['laghavi jalajal', 'burning urination'],
    ['jhop yet nahi', 'sleep problems'], ['pot jalajal', 'acidity'], ['kaalji', 'anxiety'],
  ],
  gu: [
    ['tav', 'fever'], ['taav', 'fever'], ['mathu dukhe', 'headache'], ['matha no dukhavo', 'headache'],
    ['udharas', 'cough'], ['pet dukhe', 'abdominal pain'], ['pet ma dukhavo', 'abdominal pain'],
    ['ulti', 'vomiting'], ['jhada', 'diarrhea'], ['gala ma dukhavo', 'sore throat'],
    ['shardi', 'common cold'], ['chakkar', 'dizziness'], ['nablai', 'weakness'],
    ['khanjval', 'itching'], ['shwas chade', 'breathlessness'], ['peshab ma baltara', 'burning urination'],
    ['ungh nathi aavti', 'sleep problems'], ['pet ma baltara', 'acidity'], ['chinta', 'anxiety'],
  ],
  kn: [
    ['jwara', 'fever'], ['jvara', 'fever'], ['tale novu', 'headache'], ['thale novu', 'headache'],
    ['kemmu', 'cough'], ['hotte novu', 'abdominal pain'], ['vaanti', 'vomiting'],
    ['bhedi', 'diarrhea'], ['gantalu novu', 'sore throat'], ['negadi', 'common cold'],
    ['tale suttu', 'dizziness'], ['sustu', 'weakness'], ['turike', 'itching'],
    ['usiru kattu', 'breathlessness'], ['moothra uri', 'burning urination'],
    ['nidde barta illa', 'sleep problems'], ['hotte uri', 'acidity'], ['aatanka', 'anxiety'],
  ],
  ml: [
    ['pani', 'fever'], ['thala vedana', 'headache'], ['thalavedana', 'headache'], ['chuma', 'cough'],
    ['vayaru vedana', 'abdominal pain'], ['vayar vedana', 'abdominal pain'], ['chardi', 'vomiting'],
    ['chhardi', 'vomiting'], ['vayarilakkam', 'diarrhea'], ['thonda vedana', 'sore throat'],
    ['jaladosham', 'common cold'], ['thalakarakkam', 'dizziness'], ['ksheenam', 'weakness'],
    ['chorichil', 'itching'], ['shwasam muttal', 'breathlessness'],
    ['moothram ozhikkumbol erichil', 'burning urination'], ['urakkam varunnilla', 'sleep problems'],
    ['nenju erichil', 'heartburn'], ['tension', 'anxiety'],
  ],
  pa: [
    ['bukhar', 'fever'], ['taap', 'fever'], ['sir dard', 'headache'], ['sir peed', 'headache'],
    ['khangh', 'cough'], ['dhid dukh', 'abdominal pain'], ['dhid dard', 'abdominal pain'],
    ['ulti', 'vomiting'], ['dast', 'diarrhea'], ['gala kharab', 'sore throat'],
    ['zukam', 'common cold'], ['jukam', 'common cold'], ['chakkar', 'dizziness'],
    ['kamzori', 'weakness'], ['kharish', 'itching'], ['saah charhna', 'breathlessness'],
    ['peshab vich jalan', 'burning urination'], ['neend nahi aundi', 'sleep problems'],
    ['fikar', 'anxiety'],
  ],
};

/** English search terms for the Romanized symptom words in `text`, for one language. */
export function romanizedSymptomCues(text, language) {
  const terms = romanizedSymptomTerms[String(language ?? '').replace(/-Latn$/, '')];
  if (!terms) return [];
  const clean = ' ' + String(text).toLowerCase().replace(/[^a-z]+/g, ' ') + ' ';
  return [...new Set(terms.filter(([phrase]) => clean.includes(' ' + phrase + ' ')).map(([, english]) => english))];
}
