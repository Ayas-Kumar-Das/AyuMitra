// A curated starting point for reading medicine information, never a treatment
// recommendation. Prescription examples retain their handling caveat.
const topics = [
  {
    name: 'Fever & Pain',
    names: ['Dolo 650', 'Pacimol 650', 'Combiflam', 'Meftal-Spas'],
  },
  { name: 'Acidity & Gas', names: ['Pan-D', 'Pantoprazole', 'Digene', 'ENO', 'Gelusil'] },
  {
    name: 'Allergy & Cold',
    names: ['Cetirizine', 'Levocetirizine', 'Loratadine', 'Allegra', 'Otrivin'],
  },
  {
    name: 'Infections & Care',
    names: ['Azee 500', 'Electral ORS', 'Betadine', 'Soframycin'],
  },
];
// The explore catalog also powers name-only suggestions while the guide loads.
const commonNames = [
  ...new Set(
    topics
      .flatMap((topic) => topic.names)
      .concat([
        'Paracetamol',
        'Calpol',
        'Crocin',
        'Metformin',
        'Glycomet',
        'Telma 40',
        'Atorvastatin',
      ]),
  ),
];
const searchKey = (value: string) => value.toLowerCase().replace(/[^a-z0-9]/g, '');
const commonIndex = commonNames.map((name) => ({ name, key: searchKey(name) }));
export function commonMedicineSuggestions(value: string) {
  const key = searchKey(value);
  if (key.length < 2) return [];
  return [
    ...commonIndex.filter((item) => item.key.startsWith(key)),
    ...commonIndex.filter((item) => !item.key.startsWith(key) && item.key.includes(key)),
  ]
    .slice(0, 6)
    .map((item) => item.name);
}
export function MedicineExplore({ onChoose }: { onChoose: (name: string) => void }) {
  return (
    <div className="medicine-explore">
      <header>
        <h2>Common Household Medicines</h2>
        <p>Explore familiar names, not treatment advice.</p>
      </header>
      <div className="medicine-explore-grid">
        {topics.map((topic) => (
          <article key={topic.name}>
            <h3>{topic.name}</h3>
            <div>
              {topic.names.map((name) => (
                <button type="button" key={name} onClick={() => onChoose(name)}>
                  {name}
                </button>
              ))}
            </div>
          </article>
        ))}
      </div>
      <p className="medicine-explore-foot">
        Antibiotics and combination medicines need a clinician’s advice.
      </p>
    </div>
  );
}
