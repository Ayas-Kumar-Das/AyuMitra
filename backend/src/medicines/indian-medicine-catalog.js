/** Reads the existing Indian brand/salt catalog without changing Neon data.
 * Search terms are parameterized. A public brand-word dictionary lets chat find
 * medicine mentions locally instead of sending symptom messages to PostgreSQL.
 */
import {neon} from '@neondatabase/serverless';
import {medicineSearchKey,ingredientSetKey} from './medicine-search-groups.js';
export function createIndianMedicineCatalog({env=process.env,query,now=Date.now,timeoutMs=3000}={}){
  const connection=env.AYU_LOCAL_MEDICINE_DATABASE_URL||env.DATABASE_URL||env.DATABASE_URL_UNPOOLED;
  if(!query&&connection){const sql=neon(connection);query=async(text,parameters)=>{
    // Allow a suspended Free Neon compute to resume; this never blocks HTTP
    // listen() and does not retry or upgrade a provider/account restriction.
    const [rows]=await sql.transaction([sql.query(text,parameters)],{readOnly:true,fetchOptions:{signal:AbortSignal.timeout(timeoutMs)}});return rows;
  };}
  const cached=new Map(),brandCache=new Map();let dictionary,loading,until=0,status=query?'not_checked':'not_configured';
  return {
    configured:Boolean(query),get status(){return status;},
    async search(term){
      const text=String(term).trim();if(!query||text.length<2||text.length>100)return [];
      const key=medicineSearchKey(text);if(key.length<2)return [];
      const hit=cached.get(key);if(hit&&hit.until>now()){cached.delete(key);cached.set(key,hit);return hit.rows;}
      try {
        const rows=await query(`SELECT name,salt_composition FROM public.indian_medicines
          WHERE regexp_replace(lower(name),'[^a-z0-9]','','g') LIKE $1 OR regexp_replace(lower(salt_composition),'[^a-z0-9]','','g') LIKE $1
          ORDER BY CASE WHEN regexp_replace(lower(regexp_replace(name,'[[:space:]]+([0-9]|[Tt]ablet|[Cc]apsule|[Ss]uspension|[Ss]yrup|[Dd]rops|[Oo]ral|[Ii]njection|[Ii]nfusion|[Cc]ream|[Gg]el|[Oo]intment).*','','')),'[^a-z0-9]','','g')=$3 THEN 0
          WHEN regexp_replace(lower(name),'[^a-z0-9]','','g') LIKE $2 THEN 1 ELSE 2 END,
          length(name),lower(name),salt_composition LIMIT 180`,['%'+key+'%',key+'%',key]);
        const clean=[...new Map(rows.filter(row=>typeof row.name==='string'&&typeof row.salt_composition==='string').map(row=>[row.name+'|'+row.salt_composition,{name:row.name,salt_composition:row.salt_composition}])).values()];
        status='ready';cached.set(key,{rows:clean,until:now()+300000});if(cached.size>128)cached.delete(cached.keys().next().value);return clean;
      }catch{status='unavailable';return [];}
    },
    async matchingBrands(compositions){
      if(!query||!compositions.length)return [];
      const keys=[...new Set(compositions.map(ingredientSetKey))].sort(),key=keys.join('|'),hit=brandCache.get(key);if(hit&&hit.until>now())return hit.rows;
      try{const rows=await query(`SELECT name,salt_composition FROM public.indian_medicines m WHERE
        (SELECT string_agg(regexp_replace(lower(regexp_replace(part,'[(][^)]*[)]','','g')),'[^a-z0-9]','','g'),'+' ORDER BY regexp_replace(lower(regexp_replace(part,'[(][^)]*[)]','','g')),'[^a-z0-9]','','g')) FROM regexp_split_to_table(m.salt_composition,'[+]') AS part)=ANY($1::text[])
        ORDER BY CASE WHEN regexp_replace(lower(regexp_replace(name,'[[:space:]]+([0-9]|[Tt]ablet|[Cc]apsule|[Ss]uspension|[Ss]yrup|[Dd]rops|[Oo]ral|[Ii]njection|[Ii]nfusion|[Cc]ream|[Gg]el|[Oo]intment).*','','')),'[^a-z0-9]','','g')=ANY($2::text[]) THEN 0 ELSE 1 END,
        length(name),lower(name) LIMIT 600`,[keys,['pand','pantocidd','pantopd','pansecd','pan','panpure','pantop','pantocid','dolo','crocin','calpol','pacimol','paracip','azee','azithral','cetzine','zyrtec','allegra','glycomet','telma','atorva']]);brandCache.set(key,{rows,until:now()+300000});if(brandCache.size>128)brandCache.delete(brandCache.keys().next().value);return rows;}catch{return [];}
    },
    async brandWords(){
      if(!query)return new Set();if(dictionary&&until>now())return dictionary;
      loading??=(async()=>{try{const rows=await query("SELECT DISTINCT lower(split_part(name,' ',1)) AS word FROM public.indian_medicines WHERE length(split_part(name,' ',1)) BETWEEN 3 AND 50",[]);dictionary=new Set(rows.map(row=>row.word));until=now()+6*3600000;status='ready';return dictionary;}catch{status='unavailable';return new Set();}finally{loading=undefined;}})();return loading;
    },
  };
}
