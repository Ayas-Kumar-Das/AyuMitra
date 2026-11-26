/** Read-only serverless hybrid retrieval over the synced clinical tables.
 * Cosine is computed in Postgres; only a bounded text shortlist crosses the wire.
 * Query vectors use a bounded, hashed in-memory cache and never a patient table.
 */
import {neon} from '@neondatabase/serverless';
import {createGeminiEmbeddings} from './gemini-embeddings.js';
import {digest,dimension} from './knowledge-db.js';
import {conceptsOf,tokenize,specialistScopes,genericTerms,supportsCoreTopic } from './clinical-search-rules.js';
import {classifyHostedInput} from '../ai/hosted-input-policy.js';

export function clinicalDocumentMatches(document,question){
  const queryConcepts=conceptsOf(question),scope=question+(queryConcepts.has('urination')?' urination':'');
  const title=document.document_title+' '+document.source_file_name;
  if(question.toLowerCase().includes(document.document_title.toLowerCase()))return true;
  return !specialistScopes.some(([label,query])=>label.test(title)&&!query.test(scope));
}
function publicDocument(document,kind){
  try{
    const url=new URL(document.source_url);
    if(url.protocol!=='https:'||url.username||url.password)return false;
    const publishers=['www.icmr.gov.in','www.who.int','iris.who.int','nhm.gov.in','www.nhm.gov.in','www.cdc.gov'];
    return kind==='author_note'?publishers.concat(['www.nhs.uk','www.nimh.nih.gov','integration.asrm.org']).includes(url.hostname):
      publishers.includes(url.hostname)&&/Indian Council|ICMR|World Health|WHO|Ministry|MoHFW|CDC|Centers for Disease/i.test(document.publisher_organization||'');
  }catch{return false;}
}

export function createNeonKnowledgeSearch({env=process.env,sql,embeddings=createGeminiEmbeddings({env}),now=Date.now}={}){
  const connection=env.DATABASE_URL||env.AYU_LOCAL_MEDICINE_DATABASE_URL;
  const enabled=env.AYU_PREVIEW_DEMO==='true'&&env.AYU_PREVIEW_RAG_ENABLED==='true'&&Boolean(sql||connection);
  const database=sql||(enabled?neon(connection):null),cache=new Map(),inflight=new Map();
  let metadata,metadataExpires=0,metadataRequest,closed=false,quotaUntil=0,embeddingStatus='not_requested';
  const run=(text,values=[],signal)=>database.query(text,values,{fetchOptions:{signal:AbortSignal.any([AbortSignal.timeout(8000),...(signal?[signal]:[])])}});
  async function documents(){
    if(closed||!enabled)return [];
    if(metadata&&metadataExpires>now())return metadata;
    if(!metadataRequest)metadataRequest=run(`SELECT d.document_slug,d.source_file_name,d.document_title,d.publisher_organization,d.source_url,d.source_file_hash,
      count(p.passage_id)::int AS passage_count,count(p.embedding_vector)::int AS embedded_count,min(p.embedding_model) AS embedding_model
      FROM public.ayumitra_clinical_documents d JOIN public.ayumitra_clinical_passages p ON p.document_slug=d.document_slug
      WHERE p.hosted_approved AND p.embedding_dimension=768 GROUP BY d.document_slug ORDER BY d.document_slug`).then(rows=>{
        metadata=rows;metadataExpires=now()+60000;return rows;
      }).finally(()=>{metadataRequest=null;});
    return metadataRequest;
  }
  return {
    enabled,method:'Neon PostgreSQL semantic cosine + full-text search',
    get embeddingStatus(){return embeddingStatus;},
    async stats(){
      try{const rows=await documents();return {ready:enabled&&rows.length>0,source:'neon',count:rows.length,
        passages:rows.reduce((n,row)=>n+Number(row.passage_count),0),vectors:rows.reduce((n,row)=>n+Number(row.embedded_count),0),
        dimension,vectorModel:rows[0]?.embedding_model,method:this.method};}
      catch{return {ready:false,source:'neon',count:0,passages:0,vectors:0,dimension,method:this.method,error:'knowledge_unavailable'};}
    },
    async warm(){if(enabled&&!closed)await run('SELECT 1',[],AbortSignal.timeout(4000));},
    search(){return [];},
    async searchAsync(module,question,options={}){
      if(!enabled||closed||module!=='tann'||typeof question!=='string'||!question.trim()||question.length>2000||options.signal?.aborted)return [];
      try{
        const docs=await documents(),allowed=docs.filter(document=>clinicalDocumentMatches(document,question));
        if(!allowed.length)return [];
        const model=allowed[0].embedding_model,queryConcepts=conceptsOf(question),terms=tokenize(question);
        let vector;
        if(!options.lexicalOnly&&options.externalConsent===true&&embeddings.enabled&&classifyHostedInput(module,question).allowed&&now()>=quotaUntil){
          const hash=digest(model+'|'+question),cached=cache.get(hash);
          try{
            if(cached&&cached.expires>now()){cache.delete(hash);cache.set(hash,cached);vector=cached.values;embeddingStatus='cache_hit';}
            else if(inflight.size<8||inflight.has(hash)){
              if(!inflight.has(hash))inflight.set(hash,embeddings.query(model,question,options.signal).then(blob=>{
                if(blob.byteLength!==dimension*4)throw new Error('invalid_query_vector');
                const view=new DataView(blob.buffer,blob.byteOffset,blob.byteLength),values=Array.from({length:dimension},(_,i)=>view.getFloat32(i*4,true));
                if(values.some(value=>!Number.isFinite(value))||!Math.hypot(...values))throw new Error('invalid_query_vector');
                if(!closed){cache.set(hash,{values,expires:now()+15*60000});while(cache.size>128)cache.delete(cache.keys().next().value);}
                return values;
              }).finally(()=>inflight.delete(hash)));
              vector=await inflight.get(hash);embeddingStatus='live';
            }
          }catch(error){embeddingStatus=error.status===429?'rate_limited':'unavailable';if(error.status===429)quotaUntil=now()+Math.max(60,Number(error.retryAfter)||0)*1000;}
        }else embeddingStatus='lexical_only';
        if(closed||options.signal?.aborted)return [];
        const expansion=[...queryConcepts].filter(value=>!['definition','duration','children'].includes(value)).join(' OR ');
        const wordQuery=options.lexicalOnly?'websearch_to_tsquery':'plainto_tsquery';
        const rows=await run(`WITH query AS (SELECT ${wordQuery}('english',$1) AS words,websearch_to_tsquery('english',$2) AS concepts),
          ranked AS (SELECT p.passage_id,p.document_slug,p.source_file_name,p.document_title,p.section_heading,p.page_number,
            p.passage_text,p.passage_hash,p.clean_text_hash,p.source_kind,p.source_rights_note,p.review_required,
            CASE WHEN $3::real[] IS NULL THEN 0 ELSE public.ayumitra_vector_cosine(p.embedding_vector,$3::real[]) END AS similarity,
            greatest(ts_rank(p.search_tsv,query.words),ts_rank(p.search_tsv,query.concepts)*0.8)::double precision AS lexical
          FROM public.ayumitra_clinical_passages p CROSS JOIN query
          WHERE p.hosted_approved AND p.document_slug=ANY($4::text[]) AND p.embedding_model=$5 AND p.embedding_dimension=768
            AND ($3::real[] IS NOT NULL OR p.search_tsv @@ query.words OR p.search_tsv @@ query.concepts))
          SELECT *,CASE WHEN $3::real[] IS NULL THEN lexical ELSE 0.75*greatest(0,similarity)+0.25*least(1,lexical*12) END AS score
          FROM ranked WHERE similarity>=0.67 OR lexical>0 ORDER BY score DESC,passage_id LIMIT 48`,[question,expansion,vector||null,allowed.map(row=>row.document_slug),model],options.signal);
        const lookup=new Map(allowed.map(document=>[document.document_slug,document])),seen=new Set(),sources=[];
        for(const row of rows){
          const document=lookup.get(row.document_slug);
          if(!document||!publicDocument(document,row.source_kind)||digest(row.passage_text)!==row.clean_text_hash||seen.has(row.clean_text_hash))continue;
          if((row.passage_text.match(/\b(?:Dr|Prof)\.?\s+[A-Z][a-z]+/g)||[]).length>=4)continue;
          if(!supportsCoreTopic(question,row.document_title+' '+(row.section_heading??'')+' '+row.passage_text))continue;
          const words=new Set(tokenize(row.document_title+' '+row.passage_text)),overlap=terms.filter(term=>words.has(term)&&!genericTerms.has(term));
          const labels=conceptsOf(row.document_title+' '+row.passage_text),topic=[...queryConcepts].some(value=>labels.has(value)&&!['definition','duration','antibiotics','prevention','education','children','menstruation'].includes(value));
          if(overlap.length<2 && !(topic && (overlap.length>=1 || Number(row.similarity)>=0.67)))continue;
          seen.add(row.clean_text_hash);
          sources.push({id:row.passage_id,document:row.document_slug,module:'tann',title:row.document_title,filename:row.source_file_name,
            publisher:document.publisher_organization,url:document.source_url,sourceHash:document.source_file_hash,hash:row.passage_hash,
            section:row.section_heading,page:row.page_number,excerpt:row.passage_text,rights:row.source_rights_note,
            kind:row.source_kind,bulk:row.source_kind==='pdf_excerpt',hosted:true,reviewRequired:row.review_required,
            storage:'neon',score:Number(row.score),similarity:vector?Number(row.similarity):undefined});
          if(sources.length===4)break;
        }
        return sources;
      }catch{embeddingStatus='database_unavailable';return [];}
    },
    close(){closed=true;cache.clear();inflight.clear();metadata=undefined;},
  };
}
