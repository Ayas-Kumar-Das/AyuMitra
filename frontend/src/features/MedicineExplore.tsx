/** A curated starting point for reading medicine information, never a treatment
 * recommendation. Prescription examples retain their handling caveat. */
const topics=[
 {name:'Fever & Pain',names:['Dolo 650','Pacimol 650','Combiflam','Meftal-Spas']},
 {name:'Acidity & Gas',names:['Pan-D','Pantoprazole','Digene','ENO','Gelusil']},
 {name:'Allergy & Cold',names:['Cetirizine','Levocetirizine','Loratadine','Allegra','Otrivin']},
 {name:'Infections & Care',names:['Azee 500','Electral ORS','Betadine','Soframycin']},
]
export function MedicineExplore({onChoose}:{onChoose:(name:string)=>void}){
 return <div className="medicine-explore"><header><h2>Common Household Medicines</h2><p>Explore familiar names, not treatment advice.</p></header><div className="medicine-explore-grid">{topics.map(topic=><article key={topic.name}><h3>{topic.name}</h3><div>{topic.names.map(name=><button type="button" key={name} onClick={()=>onChoose(name)}>{name}</button>)}</div></article>)}</div><p className="medicine-explore-foot">Antibiotics and combination medicines need a clinician’s advice.</p></div>
}
