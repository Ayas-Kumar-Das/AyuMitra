/** Curated public medicine names and salt aliases for immediate autocomplete. */
export const topics=[
 {name:'Fever & Pain',names:['Dolo 650','Pacimol 650','Combiflam','Meftal-Spas']},
 {name:'Acidity & Gas',names:['Pan-D','Pantoprazole','Digene','ENO','Gelusil']},
 {name:'Allergy & Cold',names:['Cetirizine','Levocetirizine','Loratadine','Allegra','Otrivin']},
 {name:'Infections & Care',names:['Azee 500','Electral ORS','Betadine','Soframycin']},
]
// The explore catalog also powers name-only suggestions while the guide loads.
const commonNames = [...new Set(topics.flatMap(topic=>topic.names).concat([
 'Paracetamol','Calpol','Crocin','Metformin','Glycomet','Telma 40','Atorvastatin',
]))]
const searchKey=(value:string)=>value.toLowerCase().replace(/[^a-z0-9]/g,'')
// These aliases are search hints only. The matching guide confirms the formulation.
const salts:Record<string,string[]>={
 'Dolo 650':['paracetamol','acetaminophen'],'Pacimol 650':['paracetamol'],
 Calpol:['paracetamol'],Crocin:['paracetamol'],Combiflam:['ibuprofen','paracetamol'],
 'Pan-D':['pantoprazole','domperidone'],Allegra:['fexofenadine'],Otrivin:['xylometazoline'],
 'Azee 500':['azithromycin'],Betadine:['povidone iodine'],Glycomet:['metformin'],'Telma 40':['telmisartan'],
}
const commonIndex=commonNames.map(name=>({name,key:searchKey(name),aliases:(salts[name]??[]).map(searchKey)}))
export function commonMedicineSuggestions(value:string){
 const key=searchKey(value)
 if(!key)return []
 return commonIndex.filter(item=>item.key.includes(key)||item.aliases.some(alias=>alias.includes(key)))
   .sort((a,b)=>Number(b.key.startsWith(key))-Number(a.key.startsWith(key)))
   .slice(0,6).map(item=>item.name)
}
