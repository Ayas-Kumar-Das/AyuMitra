/** Compares geometry and computed styles from two identical fixture capture runs.
 * Class strings are intentionally ignored because implementation classes change during migration.
 */
import { readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
const directory=fileURLToPath(new URL('../../work/tailwind-migration/',import.meta.url))
const beforeName=process.argv[3]||'baseline',afterName=process.argv[2]||'migrated'
const before=JSON.parse(await readFile(directory+beforeName+'/measurements.json','utf8'))
const after=JSON.parse(await readFile(directory+afterName+'/measurements.json','utf8'))
const report={states:0,changedStates:0,geometryDifferences:0,styleDifferences:0,identicalScreenshots:0,differentScreenshots:[],details:{}}
for(const [name,old] of Object.entries(before)){
  const current=after[name];if(!current)continue
  report.states++
  const [oldImage,currentImage]=await Promise.all([readFile(directory+beforeName+'/'+name+'.png'),readFile(directory+afterName+'/'+name+'.png')])
  if(oldImage.equals(currentImage))report.identicalScreenshots++
  else report.differentScreenshots.push(name)
  const changes=[]
  if(old.length!==current.length)changes.push({elements:[old.length,current.length]})
  for(let i=0;i<Math.min(old.length,current.length);i++){
    const a=old[i],b=current[i],css={}
    const geometry=a.rect.some((n,j)=>Math.abs(n-b.rect[j])>.1)
    for(const [property,value] of Object.entries(a.css))if(value!==b.css[property])css[property]=[value,b.css[property]]
    if(geometry)report.geometryDifferences++
    if(Object.keys(css).length)report.styleDifferences++
    if(geometry||Object.keys(css).length)changes.push({index:i,tag:a.tag,text:a.text,hook:a.classes?.split(' ')[0],...(geometry?{rect:[a.rect,b.rect]}:{}),...(Object.keys(css).length?{css}:{})})
  }
  if(changes.length){report.changedStates++;report.details[name]=changes}
}
await writeFile(directory+'comparison.json',JSON.stringify(report,null,2))
console.log(JSON.stringify({...report,details:Object.fromEntries(Object.entries(report.details).map(([n,c])=>[n,c.length]))},null,2))
