const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {formatDate} = require('./date-mock');
function harness({currentScope=false,paused=false}={}) {
  let clock=0, fetches=[],uuid=0;let activityTriggers=[]; const sheets=new Map(), logSheets=new Map(), properties=new Map(), logs=new Map(), consoleErrors=[], mails=[];
  class Sheet {
    constructor(rows=[]) {this.rows=rows;}
    getLastRow(){return this.rows.length;} getMaxRows(){return 10000;}
    appendRow(row){this.rows.push(row);return this;}
    setFrozenRows(){} setColumnWidths(){} setColumnWidth(){}
    getRange(r,c,h,w){const result={
      setValue:value=>{this.rows[r-1] ||= [];this.rows[r-1][c-1]=value;return result;},
      getValues:()=>Array.from({length:h},(_,i)=>Array.from({length:w},(_,j)=>this.rows[r-1+i]?.[c-1+j]??'')),
      setValues:values=>values.forEach((row,i)=>{this.rows[r-1+i] ||= [];row.forEach((v,j)=>this.rows[r-1+i][c-1+j]=v);}),
      clearContent:()=>{this.rows.splice(r-1,h);}
    };for(const k of ['setNumberFormat','setFontWeight','setBackground','setWrap'])result[k]=()=>result;return result;}
  }
  const book={setSpreadsheetTimeZone:zone=>book.timeZone=zone,getId:()=> 'REPLACE_WITH_ASRI_OUTPUT_ID',getSheetByName:n=>sheets.get(n),insertSheet:n=>{const s=new Sheet();sheets.set(n,s);return s;}};
  const sourceRows=[['Enabled','Source ID','Name','Type','URL','Member ID','Platform','Original Row','Mapping Note'],
    [false,'s1','Member One / OpenAlex','HTML','https://openalex.org/works?filter=authorships.author.id:a123,type:article','m1','OpenAlex',2,''],
    [false,'s2','Member Two / Semantic Scholar','HTML','https://www.semanticscholar.org/author/Name/456','m2','Semantic Scholar',3,'']];
  const memberRows=[['Member ID','Name','Department','Is ASRI worker','Is Post-relevant'],['m1','Member One','',1,0],['m2','Member Two','',0,1]];
  const catalog={getSheetByName:n=> n==='Members'?new Sheet(memberRows):new Sheet(sourceRows)};
  const c=vm.createContext({Date:class extends Date{constructor(...a){super(...(a.length?a:[clock]));}static now(){return clock;}},
    Utilities:{formatDate,newBlob:text=>({getBytes:()=>[...Buffer.from(text)]}),getUuid:()=> 'run-'+(++uuid),sleep:ms=>clock+=ms,computeDigest:(_,v)=>[...crypto.createHash('sha256').update(v).digest()],DigestAlgorithm:{SHA_256:'sha256'},Charset:{UTF_8:'utf8'}},
    Session:{getEffectiveUser:()=>({getEmail:()=> 'asri-recipient-1@example.invalid'})},
    MailApp:{getRemainingDailyQuota:()=>100,sendEmail:message=>mails.push(message)},
    console:{log:()=>{},error:message=>consoleErrors.push(message)},
    ScriptApp:{getProjectTriggers:()=>activityTriggers,deleteTrigger:t=>activityTriggers=activityTriggers.filter(x=>x!==t),newTrigger:handler=>({timeBased(){return this;},after(){return this;},create(){const t={getHandlerFunction:()=>handler};activityTriggers.push(t);return t;}})},
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),deleteProperty:k=>properties.delete(k)})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}}),getUserLock:()=>({tryLock:()=>true,releaseLock(){}})},
    SpreadsheetApp:{flush:()=>{},getActiveSpreadsheet:()=>book,openById:id=>id===book.getId()?book:logs.get(id)||catalog},
    UrlFetchApp:{fetch:(url)=>{fetches.push(url);throw new Error('Mock missing: '+url);}}});
  // Historical regression cases explicitly exercise the prior all-year/enrichment-enabled policy.
  for(const f of fs.readdirSync(path.join(__dirname,'../src')).filter(f=>f.endsWith('.gs')).sort()) {
    let code=fs.readFileSync(path.join(__dirname,'../src',f),'utf8');
    if(!currentScope && f==='10_PublicationModel.gs') code=code.replace("MIN_PUBLICATION_YEAR: '2026'","MIN_PUBLICATION_YEAR: ''");
    if(paused && f==='10_PublicationModel.gs') code=code.replace('ENRICHMENT_ENABLED: true','ENRICHMENT_ENABLED: false');
    vm.runInContext(code,c);
  }
  const config=vm.runInContext('ASRI_LOG',c),runSheet=new Sheet([[...config.RUN_HEADERS]]),debugSheet=new Sheet([[...config.DEBUG_HEADERS]]);
  logSheets.set('Runs',runSheet);logSheets.set('Debug',debugSheet);
  const logBook={setSpreadsheetTimeZone:zone=>logs.timeZone=zone,getSheetByName:n=>logSheets.get(n),insertSheet:n=>{const sheet=new Sheet();logSheets.set(n,sheet);return sheet;}};
  logs.set(config.WORKBOOK_ID,logBook);
  return {c,sheets,logSheets,logBook,sourceRows,memberRows,properties,fetches,runSheet,debugSheet,consoleErrors,mails,advance:ms=>clock+=ms};
}
const source={id:'s1',memberId:'m1',memberName:'Member One',platform:'OpenAlex',url:'https://openalex.org/A123'};
const raw={id:'W1',title:'A satellite navigation system',doi:'HTTPS://DOI.ORG/10.1234/ABC',authors:['A','B'],date:'2024',type:'article',abstract:'',link:'https://example.org/paper'};
test('deduplication removes normalized DOI collisions even when stored keys and titles differ',()=>{
 const {c}=harness();const a=c.pubNormalize_(raw,source),b=c.pubNormalize_({...raw,title:'Alternate title'}, {...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 a.key='legacy-key';b.doi='DOI:10.1234/ABC';b.key='another-legacy-key';a.enriched=true;
 const result=c.pubDeduplicate_([a,b]);assert.equal(result.removed,1);const p=result.publications[0];
 assert.equal(p.key,'doi:10.1234/abc');assert.equal(p.doi,'10.1234/abc');assert.equal(p.members.length,2);assert.equal(p.enriched,true);
 assert.ok(c.pubPublicationAliases_(p).includes('legacy-key'));assert.ok(c.pubPublicationAliases_(p).includes('another-legacy-key'));
});
test('provider identity groups keep distinct DOIs apart unless a DOI-less version links them',()=>{
 const {c}=harness(), shared={platform:'Shared provider',id:'same-work'};
 const first=c.pubNormalize_({...raw,id:'first',title:'First work',doi:'10.1234/first'},source);
 const second=c.pubNormalize_({...raw,id:'second',title:'Second work',doi:'10.1234/second'},source);
 const withoutDoi=c.pubNormalize_({...raw,id:'third',title:'Third work',doi:''},source);
 for(const p of [first,second,withoutDoi]) p.provenance=[shared];
 assert.equal(c.pubDeduplicate_([first,second]).publications.length,2);
 for(const records of [[first,second,withoutDoi],[withoutDoi,second,first],[second,withoutDoi,first]]) {
  const result=c.pubDeduplicate_(records);
  assert.equal(result.publications.length,1);
  assert.equal(result.removed,2);
 }
});
test('verified Crossref journal date survives an older same-DOI discovery',()=>{
 const {c}=harness();
 const older=c.pubNormalize_({...raw,date:'2025-08-29',title:'Radio Emission from Broad Absorption Line Quasars'},source);
 const journal=c.pubNormalize_({...raw,date:'2026-02-16',title:older.title,type:'journal-article'}, {...source,id:'crossref',platform:'Crossref'});
 for(const records of [[older,journal],[journal,older]]) {
  const [merged]=c.pubDeduplicate_(records).publications;
  assert.equal(merged.date,'2026-02-16');
  assert.equal(c.pubDeduplicate_([merged,older]).publications[0].date,'2026-02-16');
  assert.equal(merged.memberIds.length,1);
 }
 assert.equal(c.pubCrossrefPublishedDate_({'published-online':{'date-parts':[[2026,2,16]]},'published-print':{'date-parts':[[2026,2,20]]}}),'2026-02-16');
 assert.equal(c.pubVerifiedJournalDate_([{platform:'Crossref metadata',publicationType:'journal-article',publicationDate:'2026'},
  {platform:'Publisher metadata',publicationType:'journal-article',publicationDate:'2026-05-29'}]),'2026-05-29');
});
test('same exact title prefers DOI regardless of order and preserves associations and provenance',()=>{
 const {c}=harness();const no=c.pubNormalize_({...raw,id:'scholar',doi:'',date:'2026-09-15'}, {...source,platform:'Google Scholar'});
 const doi=c.pubNormalize_({...raw,id:'journal',date:'2026',venue:'Space Journal'}, {...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 for(const records of [[no,doi],[doi,no]]) {
  const [p]=c.pubUpsert_([],records);assert.equal(p.key,doi.key);assert.equal(p.date,doi.date);assert.equal(p.venue,doi.venue);
  assert.equal(p.members.length,2);assert.ok(p.provenance.some(s=>s.platform==='Google Scholar'));
  assert.ok(c.pubPublicationAliases_(p).includes(no.key));assert.equal(c.pubUpsert_([p],[no]).length,1);
 }
});
test('same-title journal DOI beats university repository DOI and retains preferred bibliographic fields',()=>{
 const {c}=harness();const journal=c.pubNormalize_({...raw,doi:'10.1234/journal',date:'2026-01',venue:'Space Journal'}, {...source,platform:'CRIS'});
 const repository=c.pubNormalize_({...raw,id:'repository',doi:'10.48550/arxiv.2601.00001',date:'2026-01-31',venue:'arXiv (Cornell University)',type:'preprint'}, {...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 journal.enriched=true;repository.abstract='Additional satellite evidence';
 for(const records of [[repository,journal],[journal,repository]]) {
  const result=c.pubDeduplicate_(records);assert.equal(result.removed,1);const p=result.publications[0];
  for(const field of ['key','doi','venue','date','link','type','enriched'])assert.equal(p[field],journal[field]);
  assert.equal(p.abstract,repository.abstract);assert.equal(p.members.length,2);
  assert.ok(c.pubPublicationAliases_(p).includes(repository.key));
  const repeated=c.pubUpsert_([p],[{...repository,title:'Repository title updated'}]);assert.equal(repeated.length,1);assert.equal(repeated[0].doi,journal.doi);
 }
});
test('journal metadata outranks conference DOI and a university acquisition platform does not demote a journal',()=>{
 const {c}=harness();const conference=c.pubNormalize_({...raw,doi:'10.1234/conference',type:'conference-paper',venue:'Aerospace Conference'},source);
 const journal=c.pubNormalize_({...raw,doi:'10.1234/journal',type:'JournalArticle',venue:'Astrophysics and Astronomy'}, {...source,platform:'CRIS'});
 assert.ok(c.pubJournalRank_(journal)>c.pubJournalRank_(conference));
 assert.equal(c.pubUpsert_([],[conference,journal])[0].doi,journal.doi);
 assert.equal(c.pubJournalRank_({...journal,venue:'Journal of University Research'}),3);
 assert.equal(c.pubJournalRank_({...journal,venue:'Cornell University',provenance:[]}),0);
 assert.equal(c.pubJournalRank_({...conference,venue:'Proceedings of Computer Science Conference'}),1);
});
test('title deduplication is exact after case and spacing cleanup; DOI-less ambiguity remains separate',()=>{
 const {c}=harness();const a=c.pubNormalize_({...raw,title:'A Satellite   Study'},source),b=c.pubNormalize_({...raw,id:'different',doi:'',title:'a satellite study'},source);
 assert.equal(c.pubUpsert_([],[a,b]).length,1);
 const distinct=c.pubNormalize_({...raw,id:'other',doi:'10.1234/other',title:'A Satellite Study: Follow-up'},source);
 assert.equal(c.pubUpsert_([],[a,distinct]).length,2);
 const no=c.pubNormalize_({...raw,doi:''},source),other=c.pubNormalize_({...raw,doi:'',id:'other'},source);
 assert.equal(c.pubUpsert_([],[no,other]).length,2);
});
test('equal-ranked DOI titles use stable identity and repeated deduplication changes nothing',()=>{
 const {c}=harness();const a=c.pubNormalize_({...raw,doi:'10.1234/a'},source),z=c.pubNormalize_({...raw,doi:'10.1234/z',id:'z'},source);
 for(const records of [[a,z],[z,a]]) {
  const plan=c.pubDeduplicate_(records),p=plan.publications[0];assert.equal(p.doi,a.doi);
  assert.equal(JSON.stringify(c.pubUpsert_(plan.publications,[])),JSON.stringify(plan.publications));
  assert.equal(c.pubDeduplicate_(plan.publications).removed,0);
 }
});
test('annual EGU abstracts retain their distinct year-specific DOIs despite identical titles',()=>{
 const {c}=harness();const title='C3IEL, the Cluster for Cloud evolution ClImatE and Lightning Mission';
 const old=c.pubNormalize_({...raw,title,doi:'10.5194/egusphere-egu24-13989',date:'2024-03-09',type:'conference-abstract'},source);
 const current=c.pubNormalize_({...raw,title,doi:'10.5194/egusphere-egu26-11929',date:'2026-03-14',type:'conference-abstract'},source);
 for(const records of [[old,current],[current,old]]) {
  const result=c.pubDeduplicate_(records);
  assert.equal(result.removed,0);
  assert.equal(JSON.stringify(result.publications.map(p=>p.doi).sort()),JSON.stringify([old.doi,current.doi].sort()));
 }
});
test('approved 2026 C3IEL abstract appears with accurate type while earlier EGU version stays deferred',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const title='C3IEL, the Cluster for Cloud evolution ClImatE and Lightning Mission to Study Convective Clouds at High Spatial and Temporal Resolutions';
 const old=h.c.pubNormalize_({...raw,title,doi:'10.5194/egusphere-egu24-13989',date:'2024-03-09',type:'conference-abstract'},source);
 const current=h.c.pubNormalize_({...raw,title,doi:'10.5194/egusphere-egu26-11929',date:'2026-03-14',type:'conference-abstract'},source);
 h.c.pubWrite_('PublicationData',[old,current].map(h.c.pubToRow_));
 const result=h.c.classifyAvailablePublications(),rows=h.sheets.get('Publications').rows;
 assert.equal(result.publications,1);assert.equal(rows[1][6],current.doi);assert.equal(rows[1][7],'conference-abstract');assert.equal(rows[1][8],'Yes');
 assert.equal(h.c.pubNewsletterRows_().length,0);
});
test('deduplication preview is read-only and snapshots publish canonical versions without rewriting storage',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const no=h.c.pubNormalize_({...raw,doi:'',id:'scholar',date:'2026'}, {...source,platform:'Google Scholar'});
 const doi=h.c.pubNormalize_({...raw,date:'2026'},source);
 h.c.pubWrite_('PublicationData',[no,doi].map(h.c.pubToRow_));const before=JSON.stringify(h.sheets.get('PublicationData').rows),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 const preview=h.c.previewPublicationDeduplication();assert.equal(preview.before,2);assert.equal(preview.after,1);assert.equal(preview.removed,1);assert.equal(h.mails.length,0);
 h.c.classifyAvailablePublications();assert.equal(h.sheets.get('Publications').rows.length,2);assert.equal(h.sheets.get('Publications').rows[1][6],doi.doi);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
});
test('classification applies preferred journal date before the year filter',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const journal=h.c.pubNormalize_({...raw,date:'2025',doi:'10.1234/journal',venue:'Space Journal'},source);
 const repository=h.c.pubNormalize_({...raw,id:'repository',date:'2026',doi:'10.48550/arxiv.2601.00001',venue:'University repository'},source);
 h.c.pubWrite_('PublicationData',[journal,repository].map(h.c.pubToRow_));
 assert.equal(h.c.classifyAvailablePublications().publications,0);assert.equal(h.sheets.get('PublicationData').rows.length,3);assert.equal(h.mails.length,0);
});
test('merged duplicate aliases protect sent history and remove only redundant pending queue entries',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const repository=h.c.pubNormalize_({...raw,date:'2026',doi:'10.48550/arxiv.2601.00001',venue:'University repository'},source);
 h.c.pubQueueNewsletter_([repository],[{value:'Yes'}],{snapshot:true});h.c.pubDeliverNewsletter_();assert.equal(h.mails.length,1);
 const sent=JSON.stringify(h.c.pubNewsletterRows_()[0]);
 const journal=h.c.pubNormalize_({...raw,date:'2026',doi:'10.1234/journal',venue:'Space Journal',id:'journal'},source);
 h.c.pubQueueNewsletter_([journal],[{value:'Yes'}],{snapshot:true});assert.equal(h.c.pubNewsletterRows_().length,2);
 const merged=h.c.pubUpsert_([],[repository,journal]);h.c.pubQueueNewsletter_(merged,[{value:'Yes'}],{snapshot:true});
 const rows=h.c.pubNewsletterRows_();assert.equal(rows.length,1);assert.equal(rows[0][2],'Sent');assert.equal(rows[0][3],JSON.parse(sent)[3]);
 assert.ok(JSON.parse(rows[0][1]).includes(journal.key));assert.equal(h.c.pubDeliverNewsletter_().status,'No new articles');assert.equal(h.mails.length,1);
});
test('storage refuses duplicate normalized DOIs before either metadata or result cells change',()=>{
 const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_(raw,source),row=h.c.pubToRow_(p);
 const before=JSON.stringify(h.sheets.get('PublicationData').rows),output=JSON.stringify(h.sheets.get('Publications').rows);
 const variant=row.slice();variant[0]='other-key';variant[8]='HTTPS://DOI.ORG/10.1234/ABC';
 assert.throws(()=>h.c.pubWrite_('PublicationData',[row,variant]),/Duplicate normalized DOI/);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
 const results=[p.members.join('\n'),p.title,p.link,p.date,p.authors.join('\n'),p.venue,p.doi,p.type,'Yes'];
 assert.throws(()=>h.c.pubWrite_('Publications',[results,results]),/Duplicate normalized DOI/);
 assert.equal(JSON.stringify(h.sheets.get('Publications').rows),output);
});
test('article variants and combined provider labels normalize without changing other publication types',()=>{
 const {c}=harness();
 for(const type of ['article','Article','journal-article','proceedings-article','JournalArticle','ScholarlyArticle','Journal Article','journal_article','Review; JournalArticle','JournalArticle; Conference','Study; JournalArticle; ClinicalTrial']) {
  assert.equal(c.pubNormalize_({...raw,type},source).type,'article',type);
  assert.equal(c.pubType_(c.pubType_(type)),'article');
 }
 for(const type of ['Unknown','Review','Conference','conference-paper','preprint','book-chapter','dataset','posted-content','ArticleDataset'])assert.equal(c.pubType_(type),type);
 assert.equal(c.pubNormalize_({...raw,type:''},source).type,'Unknown');
});
test('legacy article types normalize during reads, writes, merging and snapshot publication',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const p=h.c.pubNormalize_({...raw,date:'2026'},source);p.type='JournalArticle; Review';p.enriched=true;
 const row=h.c.pubToRow_(p);assert.equal(row[9],'article');row[9]='proceedings-article';
 assert.equal(h.c.pubFromRow_(row).type,'article');
 assert.equal(h.c.pubMerge_(p,h.c.pubNormalize_(raw,source)).type,'article');
 h.c.pubWrite_('PublicationData',[row]);const before=JSON.stringify(h.sheets.get('PublicationData').rows);
 h.c.classifyAvailablePublications();assert.equal(h.sheets.get('Publications').rows[1][7],'article');
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
});
test('Crossref and Scholar enrichment retain canonical article type',()=>{
 const {c}=harness();const p=c.pubNormalize_(raw,source);
 c.pubHttp_=()=>JSON.stringify({message:{DOI:p.doi,type:'journal-article','published-online':{'date-parts':[[2026,2,16]]}}});
 assert.equal(c.pubCrossref_(p).type,'article');
 assert.equal(p.date,'2026-02-16');
 assert.equal(c.pubVerifiedJournalDate_(p.provenance),'2026-02-16');
 p.type='Unknown';p.provenance.push({platform:'Google Scholar',id:'https://scholar.google.com/citations?citation_for_view=profile:paper'});
 c.pubSerpRequest_=()=>({search_parameters:{citation_id:'profile:paper',author_id:'profile'},citation:{title:p.title,journal:'Test Journal'}});
 assert.equal(c.pubSerpScholarMetadata_(p),true);
 assert.equal(p.type,'article');
});
test('Crossref posted-content metadata does not relabel a verified EGU conference abstract',()=>{
 const {c}=harness();const p=c.pubNormalize_({...raw,doi:'10.5194/egusphere-egu26-11929',type:'conference-abstract',date:'2026-03-14'},source);
 c.pubHttp_=()=>JSON.stringify({message:{DOI:p.doi,type:'posted-content',published:{'date-parts':[[2026,3,14]]}}});
 c.pubCrossref_(p);assert.equal(p.type,'conference-abstract');assert.equal(p.date,'2026-03-14');
});
test('exact abstract recovery accepts collective author proof and preserves saved identity, author list and completion',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const p=h.c.pubNormalize_({...raw,date:'2026',authors:['Full Individual Name','The XRISM Collaboration']},source);p.enriched=true;
 const before=JSON.stringify(p),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 h.c.pubHttp_=(url,provider)=>{assert.equal(provider,'Europe PMC');assert.ok(url.includes('DOI%3A10.1234%2Fabc'));return JSON.stringify({hitCount:1,resultList:{result:[{doi:'10.1234/abc',title:p.title+'.',source:'MED',id:'123',authorList:{author:[{collectiveName:'XRISM Collaboration'}]},abstractText:'<p>Satellite guidance evidence.</p>'}]}});};
 const result=h.c.recoverMissingPublicationAbstracts();assert.equal(result.recovered,1);assert.equal(result.pending,0);
 const after=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);const original=JSON.parse(before);
 for(const field of ['key','doi','title','authors','memberIds','members','enriched'])assert.equal(JSON.stringify(after[field]),JSON.stringify(original[field]));
 assert.equal(after.abstract,'Satellite guidance evidence.');assert.equal(after.provenance.at(-1).platform,'Europe PMC');
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(h.c.recoverMissingPublicationAbstracts().attempted,0);
});
test('exact abstract recovery rejects wrong DOI, title, author and ambiguous responses without accepting unrelated metadata',()=>{
 for(const change of [{doi:'10.1234/other'},{title:'Unrelated title'},{authorList:{author:[{firstName:'Unrelated',lastName:'Author'}]}}]) {
  const h=harness();const p=h.c.pubNormalize_(raw,source);
  h.c.pubHttp_=()=>JSON.stringify({hitCount:1,resultList:{result:[{doi:p.doi,title:p.title,source:'MED',id:'1',authorList:{author:[{fullName:'A'}]},abstractText:'Wrongly assigned abstract',...change}]}});
  assert.equal(h.c.pubEuropePmcAbstract_(p),false);assert.equal(p.abstract,'');
 }
 const h=harness();h.c.pubHttp_=()=>JSON.stringify({hitCount:6,resultList:{result:[]}});
 assert.throws(()=>h.c.pubEuropePmcAbstract_(h.c.pubNormalize_(raw,source)),/ambiguous/);
});
test('exact abstract recovery keeps previous gains and completed markers when a provider defers',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const first=h.c.pubNormalize_({...raw,date:'2026'},source),second=h.c.pubNormalize_({...raw,date:'2026',doi:'10.1234/second'},source);first.enriched=true;second.enriched=true;
 h.c.pubWrite_('PublicationData',[first,second].map(h.c.pubToRow_));let calls=0;
 h.c.pubEuropePmcAbstract_=p=>{if(++calls===1){p.abstract='Recovered evidence';return true;}const e=new Error('Europe PMC HTTP 429');e.retryable=true;throw e;};
 const r=h.c.recoverMissingPublicationAbstracts();assert.equal(r.recovered,1);assert.equal(r.pending,1);assert.equal(r.deferred,true);
 const saved=h.sheets.get('PublicationData').rows.slice(1).map(h.c.pubFromRow_);assert.equal(saved[0].abstract,'Recovered evidence');assert.ok(saved.every(p=>p.enriched));
});
test('member and author names persist as plain text and preserve punctuation and associations',()=>{
 const h=harness();h.c.initializePublications();
 const p=h.c.pubNormalize_({...raw,authors:['Doe, Jane','A. "Nick" Smith',"N. O’Neill",'Name; with punctuation']},source);
 p.members.push('Member Two');p.memberIds.push('m2');
 const row=h.c.pubToRow_(p);assert.equal(row[2],'Member One\nMember Two');assert.equal(row[6],p.authors.join('\n'));
 h.c.pubWrite_('PublicationData',[row]);const restored=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);
 assert.deepEqual([...restored.members],[...p.members]);assert.deepEqual([...restored.authors],[...p.authors]);assert.deepEqual([...restored.memberIds],['m1','m2']);
 assert.equal(restored.doi,p.doi);
});
test('name cleanup reads legacy JSON, changes only name columns, and is repeatable',()=>{
 const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_(raw,source),legacy=h.c.pubToRow_(p);
 legacy[2]=JSON.stringify(['Member One','Member Two']);legacy[6]=JSON.stringify(['A','B']);
 assert.deepEqual([...h.c.pubFromRow_(legacy).members],['Member One','Member Two']);
 h.c.pubWrite_('PublicationData',[legacy]);const before=[...h.sheets.get('PublicationData').rows[1]],status=JSON.stringify(h.sheets.get('ScanStatus').rows);
 const result=h.c.cleanPublicationNames();assert.equal(result.updatedCells,2);assert.equal(result.publications,1);
 const after=h.sheets.get('PublicationData').rows[1];assert.equal(after[2],'Member One\nMember Two');assert.equal(after[6],'A\nB');
 before.forEach((value,i)=>{if(i!==2&&i!==6)assert.equal(after[i],value);});
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),status);assert.equal(h.c.cleanPublicationNames().updatedCells,0);
 assert.equal(h.runSheet.rows.at(-1)[3],'Completed');
});
test('invalid or lossy legacy names stop cleanup before either name column changes',()=>{
 const h=harness();h.c.initializePublications();const row=h.c.pubToRow_(h.c.pubNormalize_(raw,source));
 row[2]=JSON.stringify(['Member One']);row[6]=JSON.stringify(['A\nB']);h.c.pubWrite_('PublicationData',[row]);
 const before=JSON.stringify(h.sheets.get('PublicationData').rows);assert.throws(()=>h.c.cleanPublicationNames(),/lossy conversion/);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
 assert.throws(()=>h.c.pubNamesFromCell_('["malformed"'),/JSON/);
});
test('enrichment reads the reported plain-name row and legacy names without JSON parsing failures',()=>{
 const h=harness();h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const first=h.c.pubToRow_(h.c.pubNormalize_(raw,{...source,memberName:'Prof. Yoav Schechner'}));
 first[6]='Lahav Buzi\nY. Schechner\nA. Levis\nJason J. Wang';
 const legacy=h.c.pubToRow_(h.c.pubNormalize_({...raw,id:'W2',doi:'10.1234/legacy'},source));legacy[2]='["Member One"]';legacy[6]='["A","B"]';
 h.c.pubWrite_('PublicationData',[first,legacy]);const before=h.sheets.get('PublicationData').rows.slice(1).map(r=>h.c.pubFromRow_(r));
 h.c.pubCrossref_=p=>({...p,enriched:true});assert.equal(h.c.enrichPublicationMetadata().pending,false);
 const after=h.sheets.get('PublicationData').rows.slice(1).map(r=>h.c.pubFromRow_(r));
 assert.equal(after.length,2);assert.equal(after[0].members[0],'Prof. Yoav Schechner');assert.equal(after[0].authors.length,4);
 before.forEach((p,i)=>{for(const field of ['key','memberIds','members','authors','doi','provenance'])assert.equal(JSON.stringify(after[i][field]),JSON.stringify(p[field]));});
 assert.ok(after.every(p=>p.enriched));assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Ready to classify');
});
test('run logs append independent history and nested operations share one run ID',()=>{
 const h=harness();h.c.initializePublications();const before=h.runSheet.rows.length;
 h.c.pubAcquirePage_=s=>({items:[raw],complete:true,detail:'Saved'});
 const result=h.c.pubLoggedRun_('testPipeline','Pipeline',()=>{h.advance(25);return h.c.continuePublicationCollection();});
 assert.equal(result.publications,1);assert.equal(h.runSheet.rows.length,before+2);
 const events=h.runSheet.rows.slice(before);assert.equal(events[0][3],'Started');assert.equal(events[1][3],'Completed');assert.equal(events[1][4],25);
 const id=events[0][1];assert.equal(events[1][1],id);assert.equal(h.debugSheet.rows.filter(r=>r[1]===id&&r[4]==='PagePersisted').length,4);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Logging')[1],'OK');
});
test('log failures remain visible without hiding scraper exceptions or advancing cursors',()=>{
 const h=harness();h.c.initializePublications();h.runSheet.appendRow=()=>{throw new Error('Log quota');};h.debugSheet.appendRow=()=>{throw new Error('Log quota');};
 const original=h.c.pubWrite_;h.c.pubWrite_=(n,r)=>{if(n==='PublicationData')throw new Error('Storage failed');return original(n,r);};
 h.c.pubAcquirePage_=()=>({items:[raw],next:'next'});
 assert.throws(()=>h.c.continuePublicationCollection(),/Storage failed/);assert.equal(h.sheets.get('ScanStatus').rows[1][5],'');
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Logging')[1],'Warning');assert.ok(h.consoleErrors.some(e=>e.includes('Log quota')));
});
test('logs redact provider secrets, credential patterns, and formula markers',()=>{
 const h=harness();h.properties.set('OPENALEX_API_KEY','private/key');
 const value=h.c.pubLogText_({url:'https://example.org?api_key=private%2Fkey',token:'Bearer hidden',password:'hidden',note:'private/key'});
 assert.ok(!value.includes('private'));assert.ok(!value.includes('hidden'));assert.ok(value.includes('[REDACTED]'));
 h.c.pubAppendLog_('Debug',['now','id','Collection','WARN','Error','s1','OpenAlex','https://example.org','=FORMULA']);
 assert.equal(h.debugSheet.rows[1][8],"'=FORMULA");
 assert.match(h.c.pubLogText_('x'.repeat(50000)),/\[log detail truncated\]$/);
});
test('source errors append retry status and verification rejects damaged log schemas',()=>{
 const h=harness();h.c.initializePublications();h.c.pubAcquirePage_=()=>{const e=new Error('HTTP 429');e.retryable=true;throw e;};
 h.c.continuePublicationCollection();const failures=h.debugSheet.rows.filter(r=>r[4]==='SourceFailed');assert.equal(failures.length,3);assert.match(failures[0][8],/Retry/);
 const verification=h.c.verifyPublicationLogging();assert.equal(verification.logWorkbook,vm.runInContext('ASRI_LOG.WORKBOOK_ID',h.c));
 assert.deepEqual([...verification.tabs],['Runs','Debug']);
 assert.ok(h.runSheet.rows.some(r=>r[3]==='LoggingVerified'));assert.ok(h.debugSheet.rows.some(r=>r[4]==='LoggingVerified'));
 h.runSheet.rows[0][0]='Wrong';assert.throws(()=>h.c.verifyPublicationLogging(),/Unexpected logging headers: Runs/);
});
test('DOI normalization merges case/prefix variants and lists all ASRI members once',()=>{
 const {c}=harness();const a=c.pubNormalize_(raw,source),b=c.pubNormalize_({...raw,doi:'doi:10.1234/abc'}, {...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 const result=c.pubUpsert_([], [a,b,a]); assert.equal(result.length,1); assert.equal(result[0].doi,'10.1234/abc'); assert.deepEqual([...result[0].members],['Member One','Member Two']);
});
test('DOI-less provider identity survives metadata change, promotes DOI, and retains members',()=>{
 const {c}=harness();let a=c.pubNormalize_({...raw,doi:''},source);let result=c.pubUpsert_([a],[c.pubNormalize_({...raw,doi:'',title:'Updated title'},source)]);assert.equal(result.length,1);
 result=c.pubUpsert_(result,[c.pubNormalize_(raw,{...source,memberId:'m2',memberName:'Member Two'})]);assert.equal(result.length,1);assert.equal(result[0].doi,'10.1234/abc');assert.equal(result[0].members.length,2);
 result=c.pubUpsert_(result,[a]);assert.equal(result.length,1);
});
test('different DOI-less provider IDs do not collapse ambiguous same-title papers',()=>{
 const {c}=harness();const result=c.pubUpsert_([],[c.pubNormalize_({...raw,doi:'',id:'x'},source),c.pubNormalize_({...raw,doi:'',id:'y'},source)]);assert.equal(result.length,2);
});
test('full catalog imports disabled scaffold rows without writing to source workbook',()=>{
 const h=harness(),before=JSON.stringify(h.sourceRows);h.c.initializePublications();assert.equal(h.sheets.get('ScanStatus').rows.length,5);assert.equal(JSON.stringify(h.sourceRows),before);assert.equal(h.sheets.get('Publications').rows[0].length,9);
});
test('OpenAlex pages every type and reconstructs abstracts without trusting topics',()=>{
 const {c}=harness();let url;
 c.pubHttp_=u=>{url=u;return JSON.stringify({meta:{next_cursor:'next',count:120},results:[{id:'W1',title:'T',doi:raw.doi,publication_date:'2024-02-03',type:'conference-paper',authorships:[{author:{display_name:'A'}}],abstract_inverted_index:{satellite:[1],A:[0]}}]});};
 const p=c.pubOpenAlexPage_({...source,url:'https://openalex.org/works?filter=authorships.author.id:a123,type:article'},'');assert.equal(p.next,'next');assert.equal(p.items[0].abstract,'A satellite');assert.ok(!url.includes('type:article'));assert.ok(url.includes('per_page=100'));assert.equal(p.complete,false);
});
test('Semantic Scholar uses continuation offset; years remain years without invented dates',()=>{
 const {c}=harness();c.pubHttp_=()=>JSON.stringify({next:100,data:[{paperId:'p',title:'T',year:2022,authors:[{name:'A'}],externalIds:{DOI:'10.1234/x'},publicationTypes:['JournalArticle']}]});
 const page=c.pubSemanticPage_({...source,platform:'Semantic Scholar',url:'https://www.semanticscholar.org/author/Name/456'},'');assert.equal(page.next,'100');assert.equal(page.items[0].date,2022);assert.equal(c.pubNormalize_(page.items[0],source).date,'2022');
});
test('challenge pages and HTTP 403 block explicitly; HTTP 429 is retryable',()=>{
 const {c}=harness();const response=(code,body)=>({getResponseCode:()=>code,getContentText:()=>body});
 c.UrlFetchApp.fetch=()=>response(200,'<html>captcha</html>');assert.throws(()=>c.pubHttp_('https://example.org','Google Scholar'),e=>e.blocked===true);
 c.UrlFetchApp.fetch=()=>response(403,'Denied');assert.throws(()=>c.pubHttp_('https://example.org','CRIS'),e=>e.blocked===true);
 c.UrlFetchApp.fetch=()=>response(429,'{}');assert.throws(()=>c.pubHttp_('https://example.org','OpenAlex'),e=>e.retryable===true);
});
test('classification waits until every source attempt finishes and metadata enrichment completes',()=>{
 const h=harness();h.c.initializePublications();assert.throws(()=>h.c.classifyAndPublishPublications(),/Finish collection/);
 const states=h.sheets.get('ScanStatus').rows;states.slice(1).forEach(r=>r[4]='Complete');states[2][4]='Blocked';
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);assert.throws(()=>h.c.classifyAndPublishPublications(),/Finish enrichment/);
 const p=h.c.pubNormalize_(raw,source);p.enriched=true;h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 const result=h.c.classifyAndPublishPublications();assert.equal(result.incomplete,1);assert.equal(h.sheets.get('Publications').rows[1][8],'Yes');
});
test('snapshot and final classification preserve full author lists near the cell limit',()=>{
 for(const final of [false,true]) {
  const h=harness({currentScope:true});h.c.initializePublications();
  const authors=Array.from({length:3000},(_,i)=>'Author '+String(i).padStart(8,'0'));
  const publication=h.c.pubNormalize_({...raw,date:'2026',title:'Generic control method',authors},source);publication.enriched=true;
  const row=h.c.pubToRow_(publication);
  assert.ok(row[6].length<=49000);assert.ok(authors.join('; ').length>49000);
  h.c.pubWrite_('PublicationData',[row]);
  h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
  const stored=JSON.stringify(h.sheets.get('PublicationData').rows),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
  const result=final?h.c.classifyAndPublishPublications():h.c.classifyAvailablePublications();
  assert.equal(result.publications,1);assert.equal(result.snapshot,!final);
  const output=h.sheets.get('Publications').rows[1];
  assert.equal(output[4],row[6]);assert.deepEqual(output[4].split('\n'),authors);
  assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),stored);
  assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
 }
});
test('on-demand classification fills both tabs during collection without changing stored data, cursors or phase',()=>{
 const h=harness();h.c.initializePublications();
 const yes=h.c.pubNormalize_(raw,source),no=h.c.pubNormalize_({...raw,id:'W2',doi:'',title:'=Generic control method',authors:['+Name']},source);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(yes),h.c.pubToRow_(no)]);
 h.sheets.get('ScanStatus').rows[1][4]='Collecting';h.sheets.get('ScanStatus').rows[1][5]='next-page';
 const data=JSON.stringify(h.sheets.get('PublicationData').rows),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 const triggers=mockContinuations(h), pending=triggers()[0];
 const result=h.c.classifyAvailablePublications();assert.deepEqual(triggers(),[pending]);assert.equal(result.publications,2);assert.equal(result.spaceRelated,1);
 assert.equal(result.pendingSources,4);assert.equal(result.pendingEnrichment,2);assert.equal(result.snapshot,true);
 const output=h.sheets.get('Publications').rows;assert.equal(output[0].length,9);assert.equal(output[1][8],'Yes');assert.equal(output[2][8],'No');
 assert.equal(output[2][1],"'=Generic control method");assert.equal(output[2][4],"'+Name");
 const evidence=h.sheets.get('Classification').rows;assert.equal(evidence[1][0],yes.key);assert.match(evidence[1][2],/satellite/);assert.match(evidence[2][2],/abstract unavailable/);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
 const status=h.sheets.get('RunStatus').rows;assert.equal(status.find(r=>r[0]==='Pipeline phase')[1],'Collection');assert.equal(status.find(r=>r[0]==='Classification status')[1],'Snapshot');
 assert.ok(!status.some(r=>r[0]==='Published at'));assert.equal(h.runSheet.rows.at(-1)[2],'classifyAvailablePublications');assert.equal(h.runSheet.rows.at(-1)[3],'Completed');
});
test('on-demand reruns refresh metadata, promoted DOI, members and decisions without leaving old result rows',()=>{
 const h=harness();h.c.initializePublications();h.c.pubState_('Pipeline phase','Enrichment');
 const initial=h.c.pubNormalize_({...raw,doi:'',title:'A control method'},source),extra=h.c.pubNormalize_({...raw,id:'W2',doi:''},source);
 h.c.pubWrite_('PublicationData',[initial,extra].map(h.c.pubToRow_));h.c.classifyAvailablePublications();
 assert.equal(h.sheets.get('Publications').rows[1][8],'No');
 const updated=h.c.pubNormalize_({...raw,title:'A control method',abstract:'We validate the method using a spacecraft rendezvous experiment.'},{...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 const merged=h.c.pubUpsert_([initial],[updated]);h.c.pubWrite_('PublicationData',merged.map(h.c.pubToRow_));h.c.classifyAvailablePublications();
 const output=h.sheets.get('Publications').rows,evidence=h.sheets.get('Classification').rows;
 assert.equal(output.length,2);assert.equal(evidence.length,2);assert.equal(output[1][6],'10.1234/abc');assert.equal(output[1][0],'Member Two\nMember One');assert.equal(output[1][8],'Yes');
 assert.equal(evidence[1][0],'doi:10.1234/abc');assert.match(evidence[1][2],/Main purpose\/application/);assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Enrichment');
});
test('empty on-demand classification preserves headers and does not mark the pipeline published',()=>{
 const h=harness();h.c.initializePublications();const result=h.c.classifyAvailablePublications();assert.equal(result.publications,0);
 assert.equal(h.sheets.get('Publications').rows.length,1);assert.equal(h.sheets.get('Classification').rows.length,1);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Collection');
});
test('on-demand classification refuses concurrent writes and duplicate keys before changing results',()=>{
 const h=harness();h.c.initializePublications();const row=h.c.pubToRow_(h.c.pubNormalize_(raw,source));h.c.pubWrite_('PublicationData',[row]);
 h.c.classifyAvailablePublications();const output=JSON.stringify(h.sheets.get('Publications').rows),evidence=JSON.stringify(h.sheets.get('Classification').rows);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.throws(()=>h.c.classifyAvailablePublications(),e=>e.publicationBusy===true);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};h.sheets.get('PublicationData').rows=[h.sheets.get('PublicationData').rows[0],row,row];
 assert.throws(()=>h.c.classifyAvailablePublications(),/Duplicate publication key/);
 assert.equal(JSON.stringify(h.sheets.get('Publications').rows),output);assert.equal(JSON.stringify(h.sheets.get('Classification').rows),evidence);
});
test('literal values round-trip through publication persistence exactly once',()=>{
 const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_({...raw,title:'=Danger',authors:['+Name'],doi:''},source);h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 const saved=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);assert.equal(saved.title,'=Danger');assert.equal(saved.authors[0],'+Name');assert.equal(saved.enriched,false);
});
test('source failures are isolated, successful pages persist, and DOI uniqueness survives replay',()=>{
 const h=harness();h.c.initializePublications();let calls=0;
 h.c.pubAcquirePage_=(s,cursor)=>{calls++;if(s.id==='s1'){if(!cursor)return {items:[raw],next:'more',complete:false};return {items:[raw],next:'',complete:true};}const e=new Error('Denied');e.blocked=true;throw e;};
 const result=h.c.continuePublicationCollection();assert.equal(result.publications,1);assert.equal(result.pending,0);assert.equal(result.incomplete,3);assert.equal(calls,5);assert.equal(h.sheets.get('ScanStatus').rows[1][4],'Complete');assert.equal(h.sheets.get('ScanStatus').rows[2][4],'Blocked');
});
test('storage failure does not advance cursor or falsely report source success',()=>{
 const h=harness();h.c.initializePublications();h.c.pubAcquirePage_=()=>({items:[raw],next:'next',complete:false});const original=h.c.pubWrite_;
 h.c.pubWrite_=(n,r)=>{if(n==='PublicationData')throw new Error('Storage failed');return original(n,r);};assert.throws(()=>h.c.continuePublicationCollection(),/Storage failed/);assert.equal(h.sheets.get('ScanStatus').rows[1][5],'');
});
test('empty collection pages advance the cursor without repeating a full publication write',()=>{
 const h=harness();h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(2).forEach(row=>row[4]='Complete');
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);
 const original=h.c.pubWrite_;let dataWrites=0,pages=0;
 h.c.pubWrite_=(name,rows,...args)=>{if(name==='PublicationData')dataWrites++;return original(name,rows,...args);};
 h.c.pubAcquirePage_=(_,cursor)=>{pages++;return cursor ? {items:[],complete:true} : {items:[],next:'next'};};
 const result=h.c.continuePublicationCollection();
 assert.equal(pages,2);assert.equal(result.publications,1);assert.equal(dataWrites,1);
 assert.equal(h.sheets.get('ScanStatus').rows[1][4],'Complete');
 assert.equal(h.c.pubRows_('PublicationData').length,1);
});
test('space positives cover astronomy, systems, environments and explicit method validation',()=>{
 const {c}=harness();for(const title of ['Astronomy of exoplanets','Evolution of galaxies','Black holes and supernovae','Planetary science','Orbital dynamics of spacecraft','GNSS navigation','Atmospheric re-entry of a spacecraft','Radiation effects in a lunar environment','Fluid flow in microgravity','Satellite attitude control'])assert.equal(c.pubSpaceDecision_({title}).value,'Yes',title);
 assert.equal(c.pubSpaceDecision_({title:'A general control method',abstract:'We validate the method using a spacecraft rendezvous experiment.'}).value,'Yes');
});
test('generic fields, venue/topics, speculative mentions, analogies and ambiguity default No',()=>{
 const {c}=harness();for(const title of ['Aerospace propulsion','Plasma radiation','Atmospheric combustion','Scramjet supersonic propulsion','Optics and materials','Control and AI','Acoustic black holes in materials','Satellite cells in muscle','Attitude control of a vehicle','Optimization in vector space'])assert.equal(c.pubSpaceDecision_({title,venue:'Astrophysical Journal',topics:['Astronomy']}).value,'No',title);
 assert.equal(c.pubSpaceDecision_({title:'A general algorithm',abstract:'Spacecraft need control. We propose a generic control algorithm for any system.'}).value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A general algorithm',abstract:'This method could be applied to satellites in future work.'}).value,'No');
});
test('Crossref uses the exact DOI and never fuzzy title attribution',()=>{
 const {c}=harness();let requested; c.pubHttp_=u=>{requested=u;return JSON.stringify({message:{DOI:'10.1234/abc',author:[{given:'Full',family:'Name'},{given:'Other',family:'Author'}],abstract:'<jats:p>We study a space telescope.</jats:p>','container-title':['Venue'],type:'journal-article',published:{'date-parts':[[2023,2]]}}});};
 const p=c.pubCrossref_(c.pubNormalize_(raw,source));assert.equal(p.date,'2023-02');assert.equal(p.authors[0],'Full Name');assert.equal(p.enriched,true);assert.ok(requested.includes('10.1234%2Fabc'));
});
test('page cursor survives budget deferral and collects beyond the old 200-item cap',()=>{
 const h=harness();h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(2).forEach(r=>r[4]='Blocked');
 h.c.pubAcquirePage_=(s,cursor)=>{const page=Number(cursor||0);h.advance(90000);return {items:Array.from({length:100},(_,i)=>({...raw,id:'W'+(page*100+i),title:'Satellite study '+(page*100+i),doi:'10.1234/'+(page*100+i)})),next:page<3?String(page+1):'',complete:page===3};};
 let result=h.c.continuePublicationCollection();assert.equal(result.publications,200);assert.equal(result.pending,1);assert.equal(h.sheets.get('ScanStatus').rows[1][5],'2');
 result=h.c.continuePublicationCollection();assert.equal(result.publications,400);assert.equal(result.pending,0);assert.equal(h.sheets.get('ScanStatus').rows[1][4],'Complete');
});
test('pipeline schedules one-shot continuation while unfinished, then stops after publish',()=>{
 const h=harness();h.c.initializePublications();let triggers=[];
 h.c.ScriptApp={getProjectTriggers:()=>triggers,deleteTrigger:t=>triggers=triggers.filter(x=>x!==t),newTrigger:handler=>({timeBased(){return this;},after(ms){assert.equal(ms,60000);return this;},create(){const t={getHandlerFunction:()=>handler};triggers.push(t);return t;}})};
 h.c.continuePublicationCollection=()=>{h.c.pubState_('Pipeline phase','Enrichment');return {};};
 assert.equal(h.c.startPublicationPipeline().phase,'Enrichment');assert.equal(triggers.length,1);
 h.c.enrichPublicationMetadata=()=>{h.c.pubState_('Pipeline phase','Ready to classify');return {};};h.c.runPublicationPipeline();assert.equal(triggers.length,1);
 h.c.classifyAndPublishPublications=()=>{h.c.pubState_('Pipeline phase','Published');return {};};h.c.runPublicationPipeline();assert.equal(triggers.length,0);
});
test('pipeline error records failure and removes its continuation triggers',()=>{
 const h=harness();h.c.initializePublications();const triggers=mockContinuations(h);
 h.c.continuePublicationCollection=()=>{throw new Error('Storage failure');};assert.throws(()=>h.c.startPublicationPipeline(),/Storage failure/);assert.equal(triggers().length,0);assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Error');
});
test('automatic pipeline replaces a snapshot with final classifications after real collection and enrichment',()=>{
 const h=harness();h.c.initializePublications();let triggers=[];
 h.c.ScriptApp={getProjectTriggers:()=>triggers,deleteTrigger:t=>triggers=triggers.filter(x=>x!==t),newTrigger:handler=>({timeBased(){return this;},after(ms){assert.equal(ms,60000);return this;},create(){const t={getHandlerFunction:()=>handler};triggers.push(t);return t;}})};
 h.c.pubAcquirePage_=s=>{if(s.platform==='Crossref')return {items:[],partial:true,detail:'Partial search'};if(s.id==='s2'){const e=new Error('Denied');e.blocked=true;throw e;}return {items:[{...raw,doi:''}],complete:true,detail:'Saved'};};
 h.c.classifyAvailablePublications();assert.equal(h.c.startPublicationPipeline().phase,'Enrichment');assert.equal(triggers.length,1);
 h.c.classifyAvailablePublications();assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Enrichment');assert.equal(triggers.length,1);
 assert.equal(h.c.runPublicationPipeline().phase,'Ready to classify');assert.equal(triggers.length,1);
 const result=h.c.runPublicationPipeline();assert.equal(result.phase,'Published');assert.equal(result.result.snapshot,false);assert.equal(result.result.incomplete,3);
 assert.equal(triggers.length,0);assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Classification status')[1],'Final');
 assert.equal(h.sheets.get('Publications').rows[1][8],'Yes');assert.equal(h.sheets.get('Classification').rows.length,2);
});
test('pipeline continuation retries a busy classification lock without changing phase or cursors',()=>{
 for(const phase of ['Collection','Enrichment','Ready to classify']) {
  const h=harness();h.c.initializePublications();h.c.pubState_('Pipeline phase',phase);let triggers=[{getHandlerFunction:()=> 'runPublicationPipeline'}];
  h.c.ScriptApp={getProjectTriggers:()=>triggers,deleteTrigger:t=>triggers=triggers.filter(x=>x!==t),newTrigger:handler=>({timeBased(){return this;},after(ms){assert.equal(ms,60000);return this;},create(){const t={getHandlerFunction:()=>handler};triggers.push(t);return t;}})};
  const before=JSON.stringify(h.sheets.get('ScanStatus').rows);h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
  const result=h.c.runPublicationPipeline();assert.equal(result.busy,true);assert.equal(result.phase,phase);assert.equal(triggers.length,1);
  assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],phase);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),before);
 }
});
test('error recovery derives the saved phase without resetting cursors or enrichment markers',()=>{
 for(const expected of ['Collection','Enrichment','Ready to classify']) {
  const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_(raw,{...source,memberName:'Prof. Yoav Schechner'});
  p.enriched=expected==='Ready to classify';h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
  h.sheets.get('ScanStatus').rows[1][5]='saved-page';h.sheets.get('ScanStatus').rows[1][7]=2;
  if(expected!=='Collection')h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
  h.c.pubState_('Pipeline phase','Error','Unexpected token P');
  const scan=JSON.stringify(h.sheets.get('ScanStatus').rows),data=JSON.stringify(h.sheets.get('PublicationData').rows);let calls=0;
  h.c.runPublicationPipeline=()=>{calls++;return {phase:h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1]};};
  assert.equal(h.c.resumePublicationPipeline().phase,expected);assert.equal(calls,1);
  assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);
  assert.match(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Recovery')[2],/Unexpected token P/);
 }
});
test('error recovery validates source states and structured fields before clearing Error',()=>{
 for(const invalid of ['source state','structured field','duplicate key']) {
  const h=harness();h.c.initializePublications();const row=h.c.pubToRow_(h.c.pubNormalize_(raw,source));
  if(invalid==='source state')h.sheets.get('ScanStatus').rows[1][4]='Unknown';
  if(invalid==='structured field')row[1]='not-json';
  h.c.pubWrite_('PublicationData',[row]);if(invalid==='duplicate key')h.sheets.get('PublicationData').rows.push(row);h.c.pubState_('Pipeline phase','Error','Original error');
  h.c.runPublicationPipeline=()=>{throw new Error('Pipeline must not start');};
  assert.throws(()=>h.c.resumePublicationPipeline());assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Error');
  assert.ok(!h.sheets.get('RunStatus').rows.some(r=>r[0]==='Recovery'));
 }
});
test('error recovery refuses active phases and concurrent writers',()=>{
 const h=harness();h.c.initializePublications();assert.throws(()=>h.c.resumePublicationPipeline(),/Pipeline phase = Error/);
 h.c.pubState_('Pipeline phase','Error','Original error');h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.throws(()=>h.c.resumePublicationPipeline(),e=>e.publicationBusy===true);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Error');
});
test('Crossref adds one stable search for every member including members without profile links',()=>{
 const h=harness();h.sourceRows.pop();const catalog=h.c.pubCatalog_();
 assert.equal(catalog.length,3);assert.equal(catalog.filter(s=>s.platform==='Crossref').length,2);
 assert.equal(catalog.at(-1).id,'m2-crossref-01');assert.equal(catalog.at(-1).memberName,'Member Two');
 const before=JSON.stringify(h.sourceRows);h.c.initializePublications();assert.equal(JSON.stringify(h.sourceRows),before);
 const sources=h.c.pubCatalog_();assert.equal(JSON.stringify(sources),JSON.stringify(catalog));
});
test('Crossref source reconciliation appends only missing searches and preserves saved rows and publications',()=>{
 const h=harness();h.c.initializePublications();const scan=h.sheets.get('ScanStatus');scan.rows=scan.rows.slice(0,3);
 scan.rows[1][4]='Complete';scan.rows[1][5]='saved';scan.rows[1][7]='2';scan.rows[2][4]='Blocked';
 const before=JSON.stringify(scan.rows.slice(0,3));h.c.pubState_('Pipeline phase','Enrichment');
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);const data=JSON.stringify(h.sheets.get('PublicationData').rows);
 assert.equal(h.c.pubReconcileCrossrefSources_().added,2);assert.equal(JSON.stringify(scan.rows.slice(0,3)),before);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);assert.equal(scan.rows[3][4],'Pending');
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Collection');
 assert.equal(h.c.pubReconcileCrossrefSources_().added,0);assert.equal(scan.rows.length,5);
});
test('Crossref reconciliation refuses changed profile sources or pipeline errors before modifying scan state',()=>{
 const h=harness();h.c.initializePublications();h.sourceRows[1][4]='https://openalex.org/A999';
 const before=JSON.stringify(h.sheets.get('ScanStatus').rows);assert.throws(()=>h.c.pubReconcileCrossrefSources_(),/Catalog changed/);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),before);h.sourceRows[1][4]=source.url;
 h.c.pubState_('Pipeline phase','Error','Saved error');assert.throws(()=>h.c.pubReconcileCrossrefSources_(),/Resolve pipeline Error/);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),before);
});
test('Crossref matches explicit catalog aliases and strips academic titles without guessing names',()=>{
 const {c}=harness();assert.deepEqual([...c.pubCrossrefNames_('Distinguished Prof. Emeritus Daniel Weihs')],['Daniel Weihs']);
 assert.deepEqual([...c.pubCrossrefNames_('Retired Assoc. Prof. Samuel Hassid')],['Samuel Hassid']);
 assert.deepEqual([...c.pubCrossrefNames_('Prof. Emeritus Benveniste (Benny) Natan')],['Benveniste Natan','Benny Natan']);
 assert.deepEqual([...c.pubCrossrefNames_('Maxim Rubanovich / Rubanovych')],['Maxim Rubanovich','Maxim Rubanovych']);
 assert.equal(c.pubCrossrefNameKey_('Yoav Y. Schechner'),c.pubCrossrefNameKey_('Yoav Schechner'));
 assert.notEqual(c.pubCrossrefNameKey_('Y. Schechner'),c.pubCrossrefNameKey_('Yoav Schechner'));
});
test('Crossref rejects broad query hits, initials and affiliation from a different coauthor',()=>{
 const {c}=harness();let url;const author={given:'Yoav Y.',family:'Schechner',affiliation:[{name:'Technion–Israel Institute of Technology'}]};
 const work={DOI:'10.1234/new',title:['A satellite study'],author:[author],type:'journal-article','container-title':['Venue'],published:{'date-parts':[[2024,2]]},abstract:'<jats:p>Abstract</jats:p>'};
 c.pubHttp_=u=>{url=u;return JSON.stringify({message:{'total-results':4,items:[work,{...work,DOI:'10.1234/wrong',author:[{...author,given:'Another'}]},{...work,DOI:'10.1234/initial',author:[{...author,given:'Y.'}]},{...work,DOI:'10.1234/other',author:[{...author,affiliation:[]},{given:'Other',family:'Author',affiliation:author.affiliation}]}]}});};
 const s={...source,platform:'Crossref',memberName:'Prof. Yoav Schechner'};const page=c.pubAcquirePage_(s,'');
 assert.equal(page.items.length,1);assert.equal(page.items[0].doi,'10.1234/new');assert.equal(page.items[0].date,'2024-02');
 assert.equal(page.partial,true);assert.equal(page.complete,false);assert.equal(page.next,'');
 assert.ok(url.includes('query.author=Yoav%20Schechner'));assert.ok(url.includes('query.affiliation=Technion'));assert.ok(url.endsWith('&offset=0'));
 const merged=c.pubUpsert_([c.pubNormalize_({...raw,doi:'10.1234/new'},source)],[c.pubNormalize_(page.items[0],{...s,id:'m2-crossref-01',memberId:'m2',memberName:'Other Member'})]);
 assert.equal(merged.length,1);assert.equal(merged[0].members.length,2);assert.ok(merged[0].provenance.some(s=>s.platform==='Crossref'));
});
test('Crossref advances through rejected candidates and marks exhausted or capped searches partial',()=>{
 const {c}=harness();const s={...source,platform:'Crossref'};const rejected=Array.from({length:100},()=>({DOI:'10.1234/x',title:['Unrelated'],author:[]}));
 c.pubHttp_=()=>JSON.stringify({message:{'total-results':20000,items:rejected}});
 const first=c.pubCrossrefPage_(s,'');assert.equal(first.items.length,0);assert.equal(first.next,'100');assert.equal(first.partial,false);
 const capped=c.pubCrossrefPage_(s,'10000');assert.equal(capped.next,'');assert.equal(capped.partial,true);assert.match(capped.detail,/limit reached/);
 c.pubHttp_=()=>JSON.stringify({message:{'total-results':0,items:[]}});assert.equal(c.pubCrossrefPage_(s,'').partial,true);
 assert.throws(()=>c.pubCrossrefPage_(s,'-1'),/Invalid Crossref/);assert.throws(()=>c.pubCrossrefPage_(s,'10001'),/Invalid Crossref/);
 c.pubHttp_=()=>JSON.stringify({message:{items:[]}});assert.throws(()=>c.pubCrossrefPage_(s,''),/Unexpected Crossref/);
});
test('Crossref setup schedules continuation only when new sources need collection',()=>{
 const h=harness();h.c.initializePublications();h.sheets.get('ScanStatus').rows=h.sheets.get('ScanStatus').rows.slice(0,3);let scheduled=0;
 h.c.ScriptApp.getProjectTriggers=()=>[];h.c.pubScheduleContinuation_=()=>scheduled++;
 assert.equal(h.c.addCrossrefSources().added,2);assert.equal(scheduled,1);assert.equal(h.c.addCrossrefSources().added,0);assert.equal(scheduled,1);
});

test('local timestamp display uses dd/mm/yy HH:mm across Israel daylight-saving boundaries',()=>{
 const {c}=harness();
 for(const [utc,local] of [
  ['2026-01-15T23:30:00.123Z','16/01/26 01:30'],
  ['2026-09-27T12:00:00.477Z','27/09/26 15:00'],
  ['2026-10-24T22:30:00.000Z','25/10/26 01:30'],
  ['2026-10-24T23:30:00.000Z','25/10/26 01:30']]){
  assert.equal(c.formatAsriTimestamp(utc),local);
  assert.equal(c.formatAsriTimestamp(local),local);
 }
 assert.throws(()=>c.formatAsriTimestamp('invalid'),/Invalid Asri timestamp/);
 assert.throws(()=>c.formatAsriTimestamp('31/02/26 15:00'),/Invalid Asri timestamp/);
 assert.throws(()=>c.formatAsriTimestamp('27/09/26 24:00'),/Invalid Asri timestamp/);
 assert.equal(c.formatAsriTimestamp('2026-09-27T15:44:22.955+03:00'),'27/09/26 15:44');
 assert.equal(c.asriLocalTimestampText_('Invalid 2026-13-27T12:00:00Z'), 'Invalid 2026-13-27T12:00:00Z');
 assert.equal(c.asriLocalTimestampText_('https://example.org?at=2026-09-27T12:00:00Z'), 'https://example.org?at=2026-09-27T12:00:00Z');
});
test('history migration localizes known timestamps and details without changing data, cursors or publication dates',()=>{
 const h=harness();h.c.initializePublications();
 const timestamp='2026-09-27T12:00:00.123Z',local='27/09/26 15:00';
 const state=h.sheets.get('ScanStatus').rows[1];state[4]='Retry';state[5]='saved-cursor';state[8]=timestamp;
 h.c.pubWrite_('Classification',[['key','No','Evidence','v1',timestamp]]);
 h.c.pubState_('Last collection',timestamp,'Recovery at '+timestamp);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);
 h.runSheet.rows[0][0]='Timestamp UTC';h.debugSheet.rows[0][0]='Timestamp UTC';
 h.runSheet.rows.push([timestamp,'historic','operation','Completed',25,'Collection',JSON.stringify({at:timestamp})]);
 const before=JSON.stringify(h.sheets.get('PublicationData').rows),cursors=state.slice(0,8);
 const result=h.c.localizePublicationTimestamps();assert.ok(result.updatedCells>0);
 assert.equal(state[8].getTime(),Date.parse(timestamp));assert.deepEqual(state.slice(0,8),cursors);
 assert.equal(h.sheets.get('Classification').rows[1][4],local);
 assert.equal(h.runSheet.rows.at(-1)[0],local);assert.match(h.runSheet.rows.at(-1)[6],/27\/09\/26 15:00/);
 assert.equal(h.runSheet.rows[0][0],'Timestamp local');assert.equal(h.debugSheet.rows[0][0],'Timestamp local');
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
 assert.equal(h.c.pubBook_().timeZone,'Asia/Jerusalem');
 assert.equal(h.c.localizePublicationTimestamps().updatedCells,0);
 h.c.verifyPublicationLogging();assert.match(h.runSheet.rows.at(-1)[0],/01\/01\/70 02:00$/);
});
test('native scan timestamps keep exact retry delay through repeated sheet writes',()=>{
 const h=harness();h.c.initializePublications();
 const rows=h.c.pubRows_('ScanStatus');rows.forEach(row=>row[4]='Complete');
 rows[0][4]='Retry';rows[0][8]='1970-01-01T00:00:00.123Z';
 h.c.pubWrite_('ScanStatus',rows);h.c.pubWrite_('ScanStatus',h.c.pubRows_('ScanStatus'));
 assert.equal(h.c.pubRows_('ScanStatus')[0][8].getTime(),123);
 let calls=0;h.c.pubAcquirePage_=()=>{calls++;return {items:[],complete:true};};
 h.advance(60122);h.c.continuePublicationCollection();assert.equal(calls,0);
 h.advance(1);h.c.continuePublicationCollection();assert.equal(calls,1);
});
test('collection keeps rate-limited sources queued beyond three failures and resumes the saved page',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const rows=h.sheets.get('ScanStatus').rows;
 rows.slice(1).forEach(r=>r[4]='Complete');rows[1][4]='Collecting';rows[1][5]='saved-page';
 let calls=0;h.c.pubAcquirePage_=(s,cursor)=>{
  assert.equal(cursor,'saved-page');calls++;
  if(calls<=4){const error=new Error('OpenAlex HTTP 429');error.retryable=true;throw error;}
  return {items:[{...raw,date:'2026'}],complete:true};
 };
 for(let attempt=1;attempt<=4;attempt++){
  const result=h.c.continuePublicationCollection();assert.equal(rows[1][4],'Retry');assert.equal(rows[1][5],'saved-page');
  assert.equal(result.pending,1);assert.equal(result.incomplete,0);
  const delay=60000*Math.pow(2,attempt-1);h.advance(delay-1);h.c.continuePublicationCollection();assert.equal(calls,attempt);
  h.advance(1);
 }
 const result=h.c.continuePublicationCollection();assert.equal(calls,5);assert.equal(result.pending,0);assert.equal(rows[1][4],'Complete');
 assert.equal(h.sheets.get('PublicationData').rows.length,2);
});
test('provider cooldown defers unstarted profiles while other providers keep collecting',()=>{
 const h=harness();h.sourceRows.push([false,'s3','Other OpenAlex','HTML','https://openalex.org/A789','m2','OpenAlex',4,'']);
 h.c.initializePublications();const calls=[];
 h.c.pubAcquirePage_=s=>{calls.push(s.id);if(s.platform==='OpenAlex'){const error=new Error('OpenAlex HTTP 429');error.retryable=true;throw error;}return {items:[],complete:true};};
 const result=h.c.continuePublicationCollection();assert.deepEqual(calls,['s1','s2','m1-crossref-01','m2-crossref-01']);assert.equal(result.pending,2);
 assert.equal(h.sheets.get('ScanStatus').rows.find(r=>r[0]==='s3')[4],'Pending');
 h.c.continuePublicationCollection();assert.equal(calls.length,4);
 h.advance(60000);h.c.continuePublicationCollection();assert.equal(calls.length,5);assert.equal(calls.at(-1),'s1');
});
test('old terminal HTTP 429 errors are requeued without resetting cursors, counts or stored publications',()=>{
 const h=harness();h.c.initializePublications();const rows=h.sheets.get('ScanStatus').rows;
 rows.slice(1).forEach(r=>r[4]='Complete');Object.assign(rows[1],{4:'Error',5:'saved-page',6:17,7:3,8:new h.c.Date(),9:'OpenAlex HTTP 429'});
 rows[2][4]='Error';rows[2][9]='Semantic Scholar HTTP 500';
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);const stored=JSON.stringify(h.sheets.get('PublicationData').rows);
 h.c.pubState_('Pipeline phase','Published');let calls=0;h.c.pubAcquirePage_=()=>{calls++;return {items:[],complete:true};};
 const result=h.c.runPublicationPipeline();assert.equal(result.phase,'Collection');assert.equal(calls,0);assert.equal(rows[1][4],'Retry');
 assert.equal(rows[1][5],'saved-page');assert.equal(Number(rows[1][6]),17);assert.equal(Number(rows[1][7]),3);assert.equal(rows[1][9],'OpenAlex HTTP 429');
 assert.equal(rows[2][4],'Error');assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),stored);
});
test('collection cooldown caps at one day and schedules the next useful continuation',()=>{
 const h=harness();h.c.initializePublications();const rows=h.sheets.get('ScanStatus').rows;
 rows.slice(1).forEach(r=>r[4]='Complete');Object.assign(rows[1],{4:'Retry',7:100,8:new h.c.Date(),9:'OpenAlex HTTP 429'});
 let delay=0,calls=0;h.c.pubScheduleContinuation_=(phase,ms)=>{delay=ms;};
 h.c.pubAcquirePage_=()=>{calls++;return {items:[],complete:true};};
 h.c.runPublicationPipeline();assert.equal(calls,0);assert.equal(delay,86400000);
 h.advance(86400000);h.c.runPublicationPipeline();assert.equal(calls,1);assert.equal(rows[1][4],'Complete');
});
test('full catalog collection visits all 252 profile links and 51 member searches across automatic batches',()=>{
 const h=harness({currentScope:true});h.sourceRows.splice(1);h.memberRows.splice(1);
 for(let member=1;member<=51;member++){
  const memberId='m'+member;h.memberRows.push([memberId,'Member '+member,'',0,0]);
  for(let link=1;link<=(member===51?2:5);link++)h.sourceRows.push([false,memberId+'-'+link,'Profile','HTML','https://openalex.org/A'+(member*10+link),memberId,'OpenAlex',member+1,'']);
 }
 const catalog=JSON.stringify(h.sourceRows),visited=[];h.c.initializePublications();
 h.c.pubAcquirePage_=s=>{visited.push(s.id);h.advance(20000);return {items:[{...raw,id:s.id,title:'Satellite study '+s.id,doi:'10.1234/'+s.id,date:'2026'}],complete:true};};
 let batches=0,result;
 do {result=h.c.runPublicationPipeline();batches++;h.advance(60000);assert.ok(batches<50);} while(result.phase==='Collection');
 assert.ok(batches>1);assert.equal(visited.length,303);assert.equal(new Set(visited).size,303);
 assert.equal(visited.filter(id=>!id.endsWith('-crossref-01')).length,252);assert.equal(result.phase,'Enrichment');
 assert.ok(h.sheets.get('ScanStatus').rows.slice(1).every(r=>r[4]==='Complete'));assert.equal(h.sheets.get('PublicationData').rows.length,304);
 assert.equal(JSON.stringify(h.sourceRows),catalog);
});
test('non-throttle failures retain three-attempt stop and fatal pipeline errors require explicit recovery',()=>{
 const h=harness();h.c.initializePublications();const rows=h.sheets.get('ScanStatus').rows;
 rows.slice(1).forEach(r=>r[4]='Complete');rows[1][4]='Pending';
 let calls=0;h.c.pubAcquirePage_=()=>{calls++;const error=new Error('OpenAlex HTTP 503');error.retryable=true;throw error;};
 for(let i=0;i<3;i++){h.c.continuePublicationCollection();h.advance(60000);}
 assert.equal(rows[1][4],'Error');h.c.continuePublicationCollection();assert.equal(calls,3);
 rows[1][9]='OpenAlex HTTP 429';h.c.pubState_('Pipeline phase','Error','Storage failed');
 const before=JSON.stringify(rows);assert.throws(()=>h.c.runPublicationPipeline(),/Resolve pipeline Error/);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Error');assert.equal(JSON.stringify(rows),before);
});
test('invalid historical timestamps stop migration before any timestamp writes',()=>{
 const h=harness();h.c.initializePublications();h.sheets.get('ScanStatus').rows[1][8]='invalid';
 const before=JSON.stringify(h.runSheet.rows);assert.throws(()=>h.c.localizePublicationTimestamps(),/Invalid Asri timestamp/);
 assert.equal(JSON.stringify(h.runSheet.rows),before);
});

function mockContinuations(h) {
 let triggers=[{getHandlerFunction:()=> 'runPublicationPipeline'}];
 h.c.ScriptApp={getProjectTriggers:()=>triggers,deleteTrigger:t=>triggers=triggers.filter(x=>x!==t),newTrigger:handler=>({timeBased(){return this;},after(){return this;},create(){const t={getHandlerFunction:()=>handler};triggers.push(t);return t;}})};
 return ()=>triggers;
}
test('current scope accepts publication dates from 2026 onward at provider precision',()=>{
 const {c}=harness({currentScope:true});
 for(const date of ['2026','2026-01','2026-12-31',2026,'2027','2028-03-14','2030-09'])assert.equal(c.pubInScope_({date}),true);
 for(const date of ['2025','2024-12-31','',undefined,'unknown','20260','2026?'])assert.equal(c.pubInScope_({date}),false);
});
test('collection retains 2026 and later records and enters enrichment before classification',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_(raw,source))]);const historic=JSON.stringify(h.sheets.get('PublicationData').rows[1]);
 h.c.pubAcquirePage_=()=>({items:['2025','2026','2027',''].map(date=>({...raw,date,title:'Satellite date study '+date,doi:'10.1234/'+(date||'unknown')})),complete:true});
 const result=h.c.continuePublicationCollection();assert.equal(result.publications,3);assert.equal(result.pending,0);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows[1]),historic);
 assert.deepEqual(h.sheets.get('PublicationData').rows.slice(2).map(r=>r[5]),['2026','2027']);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Enrichment');
});
test('explicit legacy pause still performs no provider calls or publication writes',()=>{
 const h=harness({currentScope:true,paused:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
 const before=JSON.stringify(h.sheets.get('PublicationData').rows);
 assert.equal(h.c.enrichPublicationMetadata().disabled,true);assert.equal(h.fetches.length,0);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
});
test('snapshots include later years but final classification waits for their enrichment',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',['2024','2026','2027',''].map(date=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date,title:'Satellite date study '+date,doi:'10.1234/'+(date||'unknown')},source))));
 const before=JSON.stringify(h.sheets.get('PublicationData').rows);
 const snapshot=h.c.classifyAvailablePublications();assert.equal(snapshot.publications,2);assert.equal(snapshot.pendingEnrichment,2);
 h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 assert.throws(()=>h.c.classifyAndPublishPublications(),/Finish enrichment/);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);
 h.c.pubCrossref_=p=>({...p,enriched:true});h.c.enrichPublicationMetadata();
 assert.equal(h.c.classifyAndPublishPublications().publications,2);
 assert.equal(h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]).enriched,false);
});
test('policy application uses current defaults and retains saved data and source progress',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',['2024','2026','2027'].map(date=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date,doi:'10.1234/'+date},source))));
 h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Partial');
 const data=JSON.stringify(h.sheets.get('PublicationData').rows),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 const result=h.c.focusOn2026Publications();assert.equal(result.scope,'2026+');assert.equal(result.enrichment,'Enabled');assert.equal(result.phase,'Enrichment');assert.equal(result.pendingEnrichment,2);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(h.mails.length,0);
});
test('automatic pipeline runs scraping then enrichment then classification with later-year data',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const order=[];
 h.c.pubAcquirePage_=()=>{order.push('scrape');return {items:[{...raw,date:'2027'}],complete:true};};
 h.c.pubCrossref_=p=>{order.push('enrich');return {...p,abstract:'Spacecraft navigation',enriched:true};};
 const decide=h.c.pubSpaceDecision_;h.c.pubSpaceDecision_=p=>{order.push('classify');return decide(p);};
 assert.equal(h.c.runPublicationPipeline().phase,'Enrichment');assert.equal(h.sheets.get('Publications').rows.length,1);
 assert.equal(h.c.runPublicationPipeline().phase,'Ready to classify');assert.equal(h.sheets.get('Publications').rows.length,1);
 assert.equal(h.c.runPublicationPipeline().phase,'Published');assert.ok(order.lastIndexOf('scrape')<order.indexOf('enrich'));assert.ok(order.indexOf('enrich')<order.indexOf('classify'));
 assert.equal(h.sheets.get('Publications').rows[1][3],'2027');
});
test('provider queries use a 2026 lower bound without an upper year limit',()=>{
 const h=harness({currentScope:true});let url;
 h.c.pubHttp_=u=>{url=u;return JSON.stringify({meta:{count:0},results:[]});};h.c.pubOpenAlexPage_(source,'');assert.match(url,/from_publication_date:2026-01-01/);assert.ok(!url.includes('to_publication_date'));
 h.c.pubHttp_=u=>{url=u;return JSON.stringify({message:{'total-results':0,items:[]}});};h.c.pubCrossrefPage_({...source,platform:'Crossref'},'');
 assert.match(url,/filter=from-pub-date:2026-01-01/);assert.ok(!url.includes('until-pub-date'));
 h.properties.set('SCOPUS_API_KEY','test-only');h.c.pubHttp_=u=>{url=u;return JSON.stringify({'search-results':{entry:[],'opensearch:totalResults':'0'}});};
 h.c.pubScopusPage_({...source,platform:'Scopus',url:'https://www.scopus.com/authid/detail.uri?authorId=123'},'');assert.match(decodeURIComponent(url),/PUBYEAR > 2025/);
});

test('RunStatus reports actual scan rows with local updates, then clears activity between scheduled batches',()=>{
 const h=harness();h.c.initializePublications();const triggers=mockContinuations(h), pending=triggers()[0];
 const status=()=>Object.fromEntries(h.sheets.get('RunStatus').rows.slice(1).map(row=>[row[0],row[1]]));
 assert.equal(status().Phase,'NA');assert.equal(status()['Last update'],'');
 let seen=0;
 h.c.pubAcquirePage_=source=>{
  const state=status(),index=h.sheets.get('ScanStatus').rows.findIndex(row=>row[0]===source.id);
  assert.equal(state.Phase,'Collection');assert.equal(state['Current row'],'ScanStatus!'+(index+1));
  assert.match(state['Last update'],/01\/01\/70 02:00$/);
  assert.match(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Current row')[2],new RegExp(source.id));
  h.advance(6000);seen++;return {items:[],complete:true};
 };
 h.c.continuePublicationCollection();assert.ok(seen>0);
 const rows=h.sheets.get('RunStatus').rows,index=rows.findIndex(row=>row[0]==='Phase');
 assert.deepEqual(rows.slice(index,index+3).map(row=>row[0]),['Phase','Current row','Last update']);
 assert.equal(status().Phase,'NA');assert.equal(status()['Current row'],'NA');assert.equal(status()['Last update'],'');
 assert.equal(status()['Pipeline phase'],'Enrichment');assert.deepEqual(triggers(),[pending]);
});
test('activity failure and lock contention cannot leave false active state or clear another worker',()=>{
 const h=harness();h.c.initializePublications();const status=()=>Object.fromEntries(h.sheets.get('RunStatus').rows.slice(1).map(row=>[row[0],row[1]]));
 h.c.pubAcquirePage_=()=>{throw new Error('Provider failed');};h.c.continuePublicationCollection();
 assert.equal(status().Phase,'NA');assert.equal(status()['Last update'],'');
 h.c.pubStartActivity_('Collection');h.c.pubProgress_('Collection','ScanStatus!8','s7',true);
 const before=JSON.stringify(h.sheets.get('RunStatus').rows);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.throws(()=>h.c.continuePublicationCollection(),e=>e.publicationBusy===true);
 assert.equal(JSON.stringify(h.sheets.get('RunStatus').rows),before);
 assert.equal(h.c.refreshPublicationActivity().active,true);
 assert.equal(JSON.stringify(h.sheets.get('RunStatus').rows),before);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
 assert.equal(h.c.refreshPublicationActivity().active,false);
 assert.equal(status().Phase,'NA');assert.equal(status()['Last update'],'');
});
test('idle activity reconciliation preserves a legacy pipeline checkpoint and never schedules collection',()=>{
 const h=harness();h.c.initializePublications();h.c.pubWrite_('RunStatus',[['Phase','Error','Saved provider error'],['Stored publications','42','']]);
 const scans=JSON.stringify(h.sheets.get('ScanStatus').rows);const triggers=mockContinuations(h),pending=triggers()[0];
 h.c.refreshPublicationActivity();const status=()=>Object.fromEntries(h.sheets.get('RunStatus').rows.slice(1).map(row=>[row[0],row[1]]));
 assert.equal(status().Phase,'NA');assert.equal(status()['Last update'],'');assert.equal(status()['Pipeline phase'],'Error');
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Pipeline phase')[2],'Saved provider error');
 assert.equal(status()['Stored publications'],'42');assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scans);assert.deepEqual(triggers(),[pending]);
 h.c.refreshPublicationActivity();assert.equal(h.sheets.get('RunStatus').rows.filter(row=>row[0]==='Pipeline phase').length,1);
});
test('classification reports original PublicationData row numbers after filtering and remains idle on completion',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',['2024','2026','2027','2026'].map((date,index)=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date,title:'Satellite date study '+index,doi:'10.1234/'+index},source))));
 const original=h.c.pubSpaceDecision_;const observed=[];
 h.c.pubSpaceDecision_=publication=>{
  const status=Object.fromEntries(h.sheets.get('RunStatus').rows.slice(1).map(row=>[row[0],row[1]]));
  observed.push(status['Current row']);assert.equal(status.Phase,'Classification');assert.match(status['Last update'],/01\/01\/70 02:00$/);
  return original(publication);
 };
 h.c.classifyAvailablePublications();assert.deepEqual(observed,['PublicationData!3','PublicationData!3','PublicationData!5']);
 const status=Object.fromEntries(h.sheets.get('RunStatus').rows.slice(1).map(row=>[row[0],row[1]]));
 assert.equal(status.Phase,'NA');assert.equal(status['Last update'],'');assert.equal(status['Pipeline phase'],'Collection');
});
test('original storage error survives activity cleanup failure and the watchdog can repair idle state',()=>{
 const h=harness();h.c.initializePublications();h.c.pubAcquirePage_=()=>({items:[raw],complete:true});
 const write=h.c.pubWrite_;h.c.pubWrite_=(name,rows)=>{if(name==='PublicationData')throw new Error('Original storage error');return write(name,rows);};
 const finish=h.c.pubFinishActivity_;h.c.pubFinishActivity_=()=>{throw new Error('Cleanup quota');};
 assert.throws(()=>h.c.continuePublicationCollection(),/Original storage error/);assert.ok(h.consoleErrors.some(message=>message.includes('Cleanup quota')));
 h.c.pubFinishActivity_=finish;h.c.refreshPublicationActivity();
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Phase')[1],'NA');
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Last update')[1],'');
});

test('final classification emails only in-scope relevant papers with merged members and all requested fields',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const first=h.c.pubNormalize_({...raw,date:'2026-09',venue:'Space Journal'},source);
 const other=h.c.pubNormalize_({...raw,date:'2026-09',venue:'Space Journal'},{...source,id:'s2',memberId:'m2',memberName:'Member Two'});
 const publications=h.c.pubUpsert_([], [first,other,h.c.pubNormalize_({...raw,id:'old',doi:'10.1234/old',date:'2025'},source),
   h.c.pubNormalize_({...raw,id:'no',doi:'10.1234/no',date:'2026',title:'Generic control method'},source)]);
 publications.forEach(p=>p.enriched=true);h.c.pubWrite_('PublicationData',publications.map(h.c.pubToRow_));
 const result=h.c.classifyAndPublishPublications();assert.equal(result.newsletter.status,'Sent');assert.equal(h.mails.length,1);
 const mail=h.mails[0];assert.equal(mail.to,'asri-recipient-1@example.invalid');assert.match(mail.body,/Member One/);assert.ok(!mail.body.includes('Member Two'));
 assert.equal(mail.bcc,'asri-recipient-2@example.invalid,asri-recipient-3@example.invalid');
 for(const value of [raw.title,'2026-09','Space Journal','https://doi.org/10.1234/abc'])assert.ok(mail.body.includes(value));
 assert.ok(!mail.body.includes('Generic control'));assert.ok(!mail.body.includes('10.1234/old'));assert.match(mail.htmlBody,/CYCLE COMPLETE/);
 assert.ok(!mail.body.includes('enrichment is currently disabled'));assert.match(mail.htmlBody,/2026\+ PUBLICATIONS/);assert.equal(h.sheets.get('Publications').rows[0].length,9);
 h.c.classifyAndPublishPublications();h.c.runPublicationPipeline();assert.equal(h.mails.length,1);
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Sent');
});
test('manual snapshots send new relevant papers once without advancing collection or resetting continuations',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const triggers=mockContinuations(h),before=triggers()[0];
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 assert.equal(h.c.classifyAvailablePublications().newsletter.status,'Sent');assert.match(h.mails[0].subject,/Snapshot/);assert.match(h.mails[0].htmlBody,/SNAPSHOT UPDATE/);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Collection');
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.deepEqual(triggers(),[before]);
 h.c.classifyAvailablePublications();assert.equal(h.mails.length,1);
 h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const finished=h.c.pubRows_('PublicationData').map(h.c.pubFromRow_);finished.forEach(p=>p.enriched=true);h.c.pubWrite_('PublicationData',finished.map(h.c.pubToRow_));
 h.c.classifyAndPublishPublications();assert.equal(h.mails.length,1);
});
test('delivery identity prevents repeats after DOI promotion and recognizes newly relevant stored papers',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const initial=h.c.pubNormalize_({...raw,date:'2026',doi:''},source);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(initial)]);h.c.classifyAvailablePublications();assert.equal(h.mails.length,1);
 const promoted=h.c.pubUpsert_([initial],[h.c.pubNormalize_({...raw,date:'2026'},source)]);
 h.c.pubWrite_('PublicationData',promoted.map(h.c.pubToRow_));h.c.classifyAvailablePublications();assert.equal(h.mails.length,1);
 const generic=h.c.pubNormalize_({...raw,date:'2026',id:'new',doi:'10.1234/new',title:'A control method'},source);
 h.c.pubWrite_('PublicationData',promoted.concat([generic]).map(h.c.pubToRow_));h.c.classifyAvailablePublications();assert.equal(h.mails.length,1);
 generic.abstract='We validate the method using a spacecraft rendezvous experiment.';
 h.c.pubWrite_('PublicationData',promoted.concat([generic]).map(h.c.pubToRow_));h.c.classifyAvailablePublications();assert.equal(h.mails.length,2);assert.match(h.mails[1].body,/10.1234\/new/);
});
test('quota exhaustion retains queue, then independent retry sends without changing the scraper phase',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const triggers=mockContinuations(h);
 let quota=0;h.c.MailApp.getRemainingDailyQuota=()=>quota;
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
 const result=h.c.classifyAvailablePublications();assert.equal(result.newsletter.status,'Deferred');assert.equal(h.mails.length,0);
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Pending');assert.ok(triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
 quota=3;assert.equal(h.c.retryPendingPublicationNewsletter().status,'Sent');assert.equal(h.mails.length,1);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Collection');
 assert.ok(!triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
});
test('three-recipient quota is required before a newsletter issue leaves the queue',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
 h.c.MailApp.getRemainingDailyQuota=()=>2;
 assert.equal(h.c.classifyAvailablePublications().newsletter.status,'Deferred');assert.equal(h.mails.length,0);
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Pending');
 h.c.MailApp.getRemainingDailyQuota=()=>3;
 assert.equal(h.c.retryPendingPublicationNewsletter().status,'Sent');assert.equal(h.mails.length,1);
 assert.equal(h.mails[0].to,'asri-recipient-1@example.invalid');
 assert.equal(h.mails[0].bcc,'asri-recipient-2@example.invalid,asri-recipient-3@example.invalid');
});
test('mail exceptions and post-send persistence failures cannot automatically duplicate a batch',()=>{
 for(const mode of ['send','persist']){
  const h=harness({currentScope:true});h.c.initializePublications();let calls=0;
  h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
  if(mode==='send')h.c.MailApp.sendEmail=()=>{calls++;throw new Error('Transport uncertain');};
  else {
   h.c.MailApp.sendEmail=()=>{calls++;};const write=h.c.pubWrite_;
   h.c.pubWrite_=(name,rows)=>{if(name==='NewsletterDelivery'&&rows.some(r=>r[2]==='Sent'))throw new Error('Ledger unavailable');return write(name,rows);};
  }
  if(mode==='persist')assert.throws(()=>h.c.classifyAvailablePublications(),/Ledger unavailable/);
  else assert.equal(h.c.classifyAvailablePublications().newsletter.status,'Needs review');
  assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Sending');assert.equal(calls,1);
  assert.equal(h.c.retryPendingPublicationNewsletter().status,'Needs review');h.c.classifyAvailablePublications();assert.equal(calls,1);
 }
});
test('missing mail authorization or wrong effective account retains pending articles without sending',()=>{
 for(const mode of ['account','authorization']){
  const h=harness({currentScope:true});h.c.initializePublications();
  if(mode==='account')h.c.Session.getEffectiveUser=()=>({getEmail:()=> 'other@example.org'});
  else h.c.MailApp.getRemainingDailyQuota=()=>{throw new Error('Authorization required');};
  h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026'},source))]);
  assert.equal(h.c.classifyAvailablePublications().newsletter.status,'Needs authorization');assert.equal(h.mails.length,0);
  assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Pending');
 }
});
test('large digests split into bounded issues and no-new classifications send nothing',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.c.classifyAvailablePublications();assert.equal(h.mails.length,0);
 h.c.pubWrite_('PublicationData',Array.from({length:23},(_,i)=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026',id:'W'+i,title:'Satellite study '+i,doi:'10.1234/'+i},source))));
 const first=h.c.classifyAvailablePublications();assert.equal(first.newsletter.articles,20);assert.equal(first.newsletter.pending,3);
 assert.match(h.mails[0].body,/3 more queued articles/);assert.equal(h.c.retryPendingPublicationNewsletter().articles,3);
 assert.equal(h.mails.length,2);assert.ok(h.logSheets.get('NewsletterDelivery').rows.slice(1).every(r=>r[2]==='Sent'));
 for(const mail of h.mails)assert.ok(Buffer.byteLength(mail.htmlBody+mail.body)<=75000);
 h.c.retryPendingPublicationNewsletter();assert.equal(h.mails.length,2);
});
test('queued metadata refreshes and papers no longer relevant are removed before a deferred send',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.c.MailApp.getRemainingDailyQuota=()=>0;
 const publication=h.c.pubNormalize_({...raw,date:'2026',doi:''},source);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(publication)]);h.c.classifyAvailablePublications();
 const updated=h.c.pubUpsert_([publication],[h.c.pubNormalize_({...raw,date:'2026',venue:'Updated Journal'},source)]);
 h.c.pubWrite_('PublicationData',updated.map(h.c.pubToRow_));h.c.classifyAvailablePublications();
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][0],'doi:10.1234/abc');assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][8],'Updated Journal');
 updated[0].title='Generic control method';updated[0].abstract='';
 h.c.pubWrite_('PublicationData',updated.map(h.c.pubToRow_));h.c.classifyAvailablePublications();
 assert.equal(h.logSheets.get('NewsletterDelivery').rows.length,1);h.c.MailApp.getRemainingDailyQuota=()=>1;
 assert.equal(h.c.retryPendingPublicationNewsletter().status,'No new articles');assert.equal(h.mails.length,0);
});
test('newsletter escapes provider HTML, rejects unsafe links and preserves missing field labels and date precision',()=>{
 const h=harness({currentScope:true});const row=['key','[]','Pending','','','<img src=x onerror="bad">','A & B','2026','','javascript:bad',JSON.stringify({year:'2026',snapshot:true,incomplete:2,enrichment:false,owner:'A & B',authors:['Pini Gurfil'],authorsComplete:true})];
 const mail=h.c.pubNewsletterMessage_([row],'preview',1);
 assert.ok(!mail.htmlBody.includes('<img'));assert.ok(!mail.htmlBody.includes('href="javascript:'));assert.match(mail.htmlBody,/&lt;img/);
 assert.match(mail.htmlBody,/A &amp; B/);assert.match(mail.body,/Date: 2026\n/);assert.match(mail.body,/Journal \/ conference not supplied/);
 assert.match(mail.body,/Link: Unavailable/);assert.match(mail.body,/2 sources have incomplete coverage/);
 assert.match(mail.htmlBody,/role="presentation"/);assert.ok(!/<script|<img|<iframe/.test(mail.htmlBody));
});
test('newsletter retry defers a busy lock without releasing another worker or changing cursors',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const triggers=mockContinuations(h),scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.throws(()=>h.c.retryPendingPublicationNewsletter(),e=>e.publicationBusy===true);
 assert.ok(triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(h.mails.length,0);
});

test('newsletter active membership uses either flag and verifies catalog headers',()=>{
 const h=harness({currentScope:true});
 h.memberRows.push(['m3','Inactive Person','',0,0],['m4','String Flag','',0,'1']);
 assert.deepEqual([...h.c.pubNewsletterActiveMembers_()],['Member One','Member Two','String Flag']);
 h.memberRows[0][4]='Changed flag';
 assert.throws(()=>h.c.pubNewsletterActiveMembers_(),/verified Members headers/);assert.equal(h.mails.length,0);
});
test('newsletter includes only explicit articles classified Yes, for all members within 2026 onward',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const types=['article','JournalArticle','journal-article',' ARTICLE ','Research Article','ScholarlyArticle','Article; JournalArticle','Review; JournalArticle','review','proceedings-article','conference','preprint','Unknown',''];
 const papers=types.map((type,i)=>h.c.pubNormalize_({...raw,id:'t'+i,title:'Satellite type study '+i,doi:'10.1234/t'+i,date:i===2?'2027':'2026',type},source));
 papers.push(h.c.pubNormalize_({...raw,id:'inactive',title:'Satellite inactive study',doi:'10.1234/inactive',date:'2026'}, {...source,memberName:'Inactive Person'}));
 papers.push(h.c.pubNormalize_({...raw,id:'old',doi:'10.1234/old',date:'2025'},source));
 papers.push(h.c.pubNormalize_({...raw,id:'no',doi:'10.1234/no',date:'2026'},source));
 const decisions=papers.map((p,i)=>({value:i===papers.length-1?'No':'Yes'}));
 h.c.pubQueueNewsletter_(papers,decisions,{snapshot:true,enrichment:true});
 const rows=h.c.pubNewsletterRows_();assert.equal(rows.length,10);assert.ok(rows.some(r=>r[0]==='doi:10.1234/inactive'));
 types.forEach((type,i)=>assert.equal(rows.some(r=>r[0]==='doi:10.1234/t'+i),i<8 || i===9,type));
 assert.ok(rows.every(r=>JSON.parse(r[10]).year==='2026+'));assert.equal(h.c.pubDeliverNewsletter_().articles,10);
});
test('newsletter retries exclude legacy non-articles and retain Sent and uncertain history',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const papers=['article','preprint','Unknown','review'].map((type,i)=>h.c.pubNormalize_({...raw,id:'legacy'+i,doi:'10.1234/legacy'+i,date:'2026',type},source));
 // Build a persisted queue from the superseded all-types policy.
 const rows=papers.map(p=>[p.key,JSON.stringify(h.c.pubNewsletterAliases_(p)),'Pending','','',p.title,p.members.join('; '),p.date,p.venue,p.link,
  JSON.stringify({year:'2026+',snapshot:true,enrichment:true,owner:p.members[0],authors:p.authors,publicationType:p.type})]);
 const sent=rows[1].slice();sent[0]='doi:10.1234/already-sent';sent[2]='Sent';sent[3]='old-batch';rows.push(sent);
 h.c.pubWrite_('NewsletterDelivery',rows);
 assert.equal(h.c.retryPendingPublicationNewsletter().articles,1);assert.equal(h.mails.length,1);
 const after=h.c.pubNewsletterRows_();assert.equal(after[0][2],'Sent');assert.ok(after.slice(1,4).every(row=>row[2]==='Pending'));
 assert.equal(JSON.stringify(after[4]),JSON.stringify(sent));assert.equal(h.c.retryPendingPublicationNewsletter().status,'No new articles');
 assert.equal(h.mails.length,1);after[1][2]='Sending';h.c.pubWrite_('NewsletterDelivery',after);
 assert.equal(h.c.retryPendingPublicationNewsletter().status,'Needs review');assert.equal(h.mails.length,1);
});
test('shared newsletter articles merge once and group alphabetically by first active member',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 h.memberRows.splice(1,2,['m1','Prof. Zed Stone','',1,0],['m2','Dr. Ada Bell','',0,1],['m3','Mr. Aaron Inactive','',0,0]);
 const make=(id,title,member,doi)=>h.c.pubNormalize_({...raw,id,title,date:'2026',doi,authors:['Pini Gurfil','Jason J. Wang'],venue:'Space Journal'}, {...source,id,memberId:member,memberName:member});
 const papers=[make('z','Zebra satellite study','Prof. Zed Stone','10.1234/shared'),make('a','Zebra satellite study','Dr. Ada Bell','10.1234/shared'),
  make('inactive','Zebra satellite study','Mr. Aaron Inactive','10.1234/shared'),make('solo','Another satellite study','Prof. Zed Stone','10.1234/solo'),
  make('first','Alpha satellite study','Dr. Ada Bell','10.1234/alpha')];
 const original=JSON.stringify(papers);h.c.pubQueueNewsletter_(papers,papers.map(()=>({value:'Yes'})),{snapshot:true,enrichment:true});
 assert.equal(JSON.stringify(papers),original);assert.equal(h.c.pubDeliverNewsletter_().articles,3);
 const body=h.mails[0].body,html=h.mails[0].htmlBody;
 assert.equal(body.split('Zebra satellite study').length-1,1);assert.ok(body.indexOf('Dr. Ada Bell')<body.indexOf('Prof. Zed Stone'));
 assert.ok(body.indexOf('Alpha satellite study')<body.indexOf('Zebra satellite study'));assert.ok(!body.includes('Aaron Inactive'));
 assert.equal(html.split('>Dr. Ada Bell</h2>').length-1,1);
 const shared=h.c.pubNewsletterRows_().find(r=>r[0]==='doi:10.1234/shared');
 assert.match(shared[6],/Prof. Zed Stone/);assert.match(shared[6],/Mr. Aaron Inactive/);
 assert.deepEqual(JSON.parse(shared[10]).authors,['Pini Gurfil','Jason J. Wang']);
 assert.match(html,/&quot;<a href="https:\/\/doi.org\/10.1234\/shared"[^>]*>Zebra satellite study<\/a>&quot;<\/h3>/);
 assert.match(html,/A\. Bell, P\. Gurfil, J\. J\. Wang<br><em>Space Journal<\/em>/);
 assert.deepEqual([...html.matchAll(/ARTICLE (\d+) OF 3/g)].map(match=>Number(match[1])),[1,2,3]);
 assert.match(body,/1\. "Alpha satellite study"/);assert.match(body,/2\. "Zebra satellite study"/);assert.match(body,/3\. "Another satellite study"/);
 assert.ok(!/Georgia|Times|font[^;]*:[^;]*\bserif\b/.test(html.replaceAll('sans-serif','sans')));
});
test('newsletter shortens all authors without truncating lists or expanding missing names',()=>{
 const h=harness({currentScope:true});
 for(const [full,short] of [['Pini Gurfil','P. Gurfil'],['Jason J. Wang','J. J. Wang'],['Marie van Dijk','M. van Dijk'],
  ['Jean-Luc Martin','J.-L. Martin'],['Smith, John Paul','J. P. Smith'],['Gurfil P.','P. Gurfil'],['P.Gurfil','P. Gurfil'],
  ['John Smith, Jr.','J. Smith Jr.'],['John Smith Jr.','J. Smith Jr.'],['Plato','Plato'],['Émilie O’Neill','É. O’Neill']]) {
  assert.equal(h.c.pubNewsletterShortAuthor_(full),short,full);
 }
 const authors=Array.from({length:35},(_,i)=>'Person Family'+i);
 const row=['key','[]','Pending','','','Satellite paper','Member One','2026-09','Space Journal','https://example.org/paper',
  JSON.stringify({year:'2026+',owner:'Member One',authors,enrichment:true})];
 const mail=h.c.pubNewsletterMessage_([row],'all-authors',1);
 authors.forEach((name,i)=>assert.ok(mail.body.includes('P. Family'+i)));
 assert.ok(!/et al|…|\.\.\./.test(mail.body));assert.throws(()=>h.c.pubNewsletterShortAuthor_('et al.'),/full author name/);
});
test('newsletter displays its associated ASRI member first without changing the saved author order',()=>{
 const h=harness({currentScope:true});
 const detail={owner:'Dr. Ada Bell',authors:['Pini Gurfil','Ada Bell','Jason J. Wang'],authorsComplete:true};
 assert.equal(h.c.pubNewsletterAuthors_(detail),'A. Bell, P. Gurfil, J. J. Wang');
 assert.deepEqual(detail.authors,['Pini Gurfil','Ada Bell','Jason J. Wang']);
 assert.equal(h.c.pubNewsletterAuthors_({owner:'Dr. Ada Bell',authors:['Pini Gurfil','A. Bell','Jason J. Wang'],authorsComplete:true}),
  'A. Bell, P. Gurfil, J. J. Wang');
 assert.equal(h.c.pubNewsletterAuthors_({owner:'Dr. Ada Bell',authors:['Pini Gurfil','Jason J. Wang'],authorsComplete:true}),
  'A. Bell, P. Gurfil, J. J. Wang');
});
test('newsletter includes incomplete author metadata with explicit labels and never repeats updated sent items',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const triggers=mockContinuations(h);
 const papers=[[],['Pini Gurfil','et al.'],['Pini Gurfil'],['Pini Gurfil','Ada Lovelace']].map((authors,i)=>
  h.c.pubNormalize_({...raw,id:'authors'+i,title:'Satellite authors study '+i,doi:'10.1234/authors'+i,date:'2026',authors},source));
 papers[2].note='truncated authors';
 h.c.pubQueueNewsletter_(papers,papers.map(()=>({value:'Yes'})),{snapshot:true,enrichment:true});
 const sent=h.c.pubDeliverNewsletter_();assert.equal(sent.articles,4);assert.equal(sent.needsMetadata,3);assert.equal(sent.pending,0);
 assert.equal(h.mails.length,1);assert.match(h.mails[0].body,/M\. One \(full author list not supplied\)/);
 assert.match(h.mails[0].body,/M\. One, P\. Gurfil \(full author list not supplied\)/);assert.ok(!h.mails[0].body.includes('et al.'));
 assert.ok(!triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
 papers.forEach(p=>{p.authors=['Pini Gurfil','Ada Lovelace'];p.note='';});
 h.c.pubQueueNewsletter_(papers,papers.map(()=>({value:'Yes'})),{snapshot:true,enrichment:true});
 assert.equal(h.c.pubDeliverNewsletter_().status,'No new articles');assert.equal(h.mails.length,1);
});
test('legacy newsletter entries need explicit article metadata and inactive members remain eligible',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const paper=h.c.pubNormalize_({...raw,date:'2026'},source);
 h.c.pubQueueNewsletter_([paper],[{value:'Yes'}],{snapshot:true,enrichment:true});
 const row=h.c.pubNewsletterRows_()[0];row[10]=JSON.stringify({year:'2026',snapshot:true,enrichment:false});h.c.pubWrite_('NewsletterDelivery',[row]);
 assert.equal(h.c.pubDeliverNewsletter_().status,'No new articles');assert.equal(h.mails.length,0);
 paper.authors=[];h.c.pubQueueNewsletter_([paper],[{value:'Yes'}],{snapshot:true,enrichment:false});
 assert.equal(h.c.pubDeliverNewsletter_().status,'Sent');assert.equal(h.mails.length,1);assert.match(h.mails[0].body,/M\. One \(full author list not supplied\)/);
 const second=h.c.pubNormalize_({...raw,id:'pending',title:'Satellite pending study',doi:'10.1234/pending',date:'2026'},source);
 h.memberRows[1][3]=0;h.memberRows[1][4]=0;
 h.c.pubQueueNewsletter_([paper,second],[{value:'Yes'},{value:'Yes'}],{snapshot:true,enrichment:true});
 assert.equal(h.c.pubNewsletterRows_().length,2);assert.equal(h.c.pubDeliverNewsletter_().articles,1);
 assert.match(h.mails[1].body,/Member One/);assert.ok(h.c.pubNewsletterRows_().every(r=>r[2]==='Sent'));
});

test('newsletter initializes a blank tab left by interrupted creation and rejects nonempty invalid headers',()=>{
 const h=harness();h.c.initializePublications();h.logSheets.get('NewsletterDelivery').rows=[];
 assert.equal(h.c.pubNewsletterRows_().length,0);
 assert.deepEqual(h.logSheets.get('NewsletterDelivery').rows[0],Array.from(vm.runInContext('ASRI_PUB.HEADERS.NewsletterDelivery',h.c)));
 h.logSheets.get('NewsletterDelivery').rows[0][0]='Unknown header';
 assert.throws(()=>h.c.pubNewsletterRows_(),/Unexpected publication headers/);
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[0][0],'Unknown header');assert.equal(h.mails.length,0);
});
function manualJobFixture() {
 const h=harness({currentScope:true});h.c.initializePublications();
 h.sheets.get('ScanStatus').rows.slice(1).forEach(row=>row[4]='Complete');
 h.c.pubState_('Pipeline phase','Published');
 const current=h.c.pubNormalize_({...raw,date:'2026',venue:'Space Journal',authors:['Ada Lovelace','Alan Turing']},source);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(current)]);
 h.jobStatus=()=>h.sheets.get('RunStatus').rows.find(row=>row[0]==='Manual enrichment and classification')?.[1];
 h.manualTriggers=()=>h.c.ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runEnrichmentAndClassification');
 return h;
}
function selectedStageFixture() {
 const h=manualJobFixture();h.c.pubState_('Collection query scope','2026+');
 h.selected=()=>h.c.pubSelectedTask_();
 h.stageTriggers=()=>h.c.ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runSelectedPublicationTask');
 return h;
}
test('status updates preserve another task checkpoint changed after the status read',()=>{
 const h=manualJobFixture();h.c.pubState_('Manual enrichment and classification','Error','Old attempt');
 const read=h.c.pubRows_;let raced=false;
 h.c.pubRows_=name=>{const rows=read(name);if(name==='RunStatus'&&!raced){raced=true;const row=h.sheets.get(name).rows.find(r=>r[0]==='Manual enrichment and classification');row[1]='Enrichment';row[2]='New queued job';}return rows;};
 h.c.pubState_('Pipeline phase','Collection','Collection checkpoint');
 assert.equal(h.jobStatus(),'Enrichment');assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Manual enrichment and classification')[2],'New queued job');
});
test('enrichment-only processes saved data despite unfinished sources and never classifies or collects',()=>{
 const h=selectedStageFixture();h.sheets.get('ScanStatus').rows[1][4]='Collecting';h.c.pubState_('Pipeline phase','Collection');
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);let calls=0;
 h.c.pubCrossref_=p=>{calls++;return {...p,abstract:'Satellite navigation',enriched:true};};
 h.c.pubAcquirePage_=()=>{throw Error('Unexpected collection');};h.c.pubClassifyAndPublishPublications_=()=>{throw Error('Unexpected classification');};
 assert.equal(h.c.startEnrichmentOnly().status,'Queued');assert.equal(h.stageTriggers().length,1);
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(calls,1);
 assert.equal(h.stageTriggers().length,0);assert.equal(h.selected().status,'Completed');
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(h.c.pubPipelineState_()[1],'Collection');
 assert.equal(h.sheets.get('Publications').rows.length,1);assert.equal(h.mails.length,0);
 assert.equal(h.c.runPublicationPipeline().status,'Paused');assert.equal(h.c.runEnrichmentAndClassification().status,'Inactive');
});
test('classification-only uses current metadata and preserves source and enrichment checkpoints',()=>{
 const h=selectedStageFixture();h.sheets.get('ScanStatus').rows[1][4]='Pending';h.c.pubState_('Pipeline phase','Collection');
 const before=JSON.stringify([h.sheets.get('ScanStatus').rows,h.sheets.get('PublicationData').rows]);
 h.c.pubAcquirePage_=()=>{throw Error('Unexpected collection');};h.c.pubCrossref_=()=>{throw Error('Unexpected metadata fetch');};
 h.c.startClassificationOnly();const result=h.c.runSelectedPublicationTask();
 assert.equal(result.status,'Completed');assert.equal(result.result.snapshot,true);assert.equal(result.result.pendingEnrichment,1);
 assert.equal(JSON.stringify([h.sheets.get('ScanStatus').rows,h.sheets.get('PublicationData').rows]),before);
 assert.equal(h.sheets.get('Publications').rows.length,2);assert.equal(h.c.pubPipelineState_()[1],'Collection');assert.equal(h.stageTriggers().length,0);
});
test('collection-only continues source pages and stops without entering enrichment or classification',()=>{
 const h=selectedStageFixture();h.sheets.get('ScanStatus').rows[1][4]='Pending';h.c.pubState_('Pipeline phase','Collection');
 h.c.pubAcquirePage_=()=>({items:[],complete:true,detail:'Done'});
 h.c.pubCrossref_=()=>{throw Error('Unexpected enrichment');};h.c.pubClassifyAndPublishPublications_=()=>{throw Error('Unexpected classification');};
 h.c.startCollectionOnly();const result=h.c.runSelectedPublicationTask();
 assert.equal(result.status,'Completed');assert.equal(result.result.pages,1);assert.equal(h.c.pubPipelineState_()[1],'Enrichment');
 assert.equal(h.stageTriggers().length,0);assert.equal(h.mails.length,0);assert.equal(h.sheets.get('Classification').rows.length,1);
});
test('scheduled monthly refresh archives completed source checkpoints and queues a fresh full pipeline once',()=>{
 const h=selectedStageFixture(), scan=h.sheets.get('ScanStatus').rows;
 scan[1][4]='Complete';scan[1][5]='last-page';scan[1][6]=7;
 h.c.pubState_('Pipeline phase','Published');
 const archiveBefore=h.logSheets.get('ScanStatusHistory').rows.length;
 const publicationRows=JSON.stringify(h.sheets.get('PublicationData').rows), deliveryRows=JSON.stringify(h.logSheets.get('NewsletterDelivery').rows);
 assert.equal(h.c.runScheduledFullPublicationPipeline().status,'Queued');
 assert.equal(h.c.pubPipelineState_()[1],'Collection');assert.equal(scan[1][4],'Pending');assert.equal(scan[1][5],'');
 assert.equal(Number(scan[1][6]),0);assert.equal(h.logSheets.get('ScanStatusHistory').rows.length,archiveBefore+scan.length-1);
 assert.equal(JSON.parse(h.logSheets.get('ScanStatusHistory').rows[archiveBefore][3])[4],'Complete');
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),publicationRows);
 assert.equal(JSON.stringify(h.logSheets.get('NewsletterDelivery').rows),deliveryRows);
 assert.equal(h.c.runScheduledFullPublicationPipeline().status,'Already started');
 assert.equal(h.logSheets.get('ScanStatusHistory').rows.length,archiveBefore+scan.length-1);assert.equal(h.stageTriggers().length,1);
});
test('monthly schedule retains operator stop and an active manual stage',()=>{
 const h=selectedStageFixture();h.c.pubState_('Pipeline phase','Published');
 h.properties.set('ASRI_TASKS_STOPPED','operator stop');
 assert.equal(h.c.runScheduledFullPublicationPipeline().status,'Stopped');
 h.properties.delete('ASRI_TASKS_STOPPED');h.c.startClassificationOnly();
 assert.equal(h.c.runScheduledFullPublicationPipeline().status,'Already started');
 assert.equal(h.selected().mode,'Classification');assert.equal(h.logSheets.get('ScanStatusHistory').rows.length,1);
});
test('monthly trigger installation targets both Israel dates and replaces only its own old triggers',()=>{
 const h=harness({currentScope:true}), handler='runScheduledFullPublicationPipeline';let id=0;
 const old={getHandlerFunction:()=>handler,getUniqueId:()=> 'old'}, unrelated={getHandlerFunction:()=> 'other',getUniqueId:()=> 'other'};
 let triggers=[old,unrelated],calls=[];
 h.c.ScriptApp={getProjectTriggers:()=>triggers,deleteTrigger:t=>{triggers=triggers.filter(x=>x!==t);},newTrigger:name=>({
  timeBased(){return this;},onMonthDay(day){calls.push(['day',day]);return this;},atHour(hour){calls.push(['hour',hour]);return this;},
  inTimezone(zone){calls.push(['zone',zone]);return this;},create(){const t={getHandlerFunction:()=>name,getUniqueId:()=> 'new-'+(++id)};triggers.push(t);return t;}
 })};
 const result=h.c.installTwiceMonthlyPublicationPipeline();
 assert.equal(result.status,'Installed');assert.deepEqual(calls.filter(c=>c[0]==='day').map(c=>c[1]),[13,27]);
 assert.deepEqual(calls.filter(c=>c[0]==='hour').map(c=>c[1]),[18,18]);
 assert.deepEqual(calls.filter(c=>c[0]==='zone').map(c=>c[1]),['Asia/Jerusalem','Asia/Jerusalem']);
 assert.equal(triggers.length,3);assert.ok(triggers.includes(unrelated));assert.ok(!triggers.includes(old));
 assert.equal(h.c.removeTwiceMonthlyPublicationPipeline().count,2);assert.deepEqual(triggers,[unrelated]);
});
test('selected full pipeline continues collection then enrichment then final classification',()=>{
 const h=selectedStageFixture();h.sheets.get('ScanStatus').rows[1][4]='Pending';h.c.pubState_('Pipeline phase','Collection');
 const order=[];h.c.pubAcquirePage_=()=>{order.push('Collection');return {items:[],complete:true,detail:'Done'};};
 h.c.pubCrossref_=p=>{order.push('Enrichment');return {...p,abstract:'Satellite navigation',enriched:true};};
 const classify=h.c.pubClassifyAndPublishPublications_;h.c.pubClassifyAndPublishPublications_=(...args)=>{order.push('Classification');return classify(...args);};
 h.c.startFullPublicationPipeline();assert.equal(h.c.runSelectedPublicationTask().status,'Queued');assert.equal(h.stageTriggers().length,1);
 assert.equal(h.c.runSelectedPublicationTask().status,'Queued');assert.equal(h.stageTriggers().length,1);
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.deepEqual(order,['Collection','Enrichment','Classification']);
 assert.equal(h.c.pubPipelineState_()[1],'Published');assert.equal(h.stageTriggers().length,0);assert.equal(h.selected().status,'Completed');
});
test('stage selection during acquisition saves the in-flight page and pauses the full pipeline',()=>{
 const h=selectedStageFixture();h.sheets.get('ScanStatus').rows[1][4]='Pending';h.c.pubState_('Pipeline phase','Collection');let pages=0;
 h.c.pubAcquirePage_=()=>{pages++;h.c.startEnrichmentOnly();return {items:[{...raw,id:'new',title:'New satellite study',doi:'10.1234/new',date:'2026'}],next:'saved-next',complete:false};};
 h.c.startFullPublicationPipeline();assert.equal(h.c.runSelectedPublicationTask().status,'Stopped');assert.equal(pages,1);
 assert.equal(h.sheets.get('ScanStatus').rows[1][5],'saved-next');assert.equal(h.sheets.get('PublicationData').rows.length,3);
 assert.equal(h.selected().mode,'Enrichment');assert.equal(h.selected().status,'Queued');assert.equal(h.stageTriggers().length,1);
 h.c.pubAcquirePage_=()=>{throw Error('Pipeline must remain paused');};h.c.pubCrossref_=p=>({...p,enriched:true});
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(h.c.runPublicationPipeline().status,'Paused');
});
test('standalone enrichment resumes quota delays and bounded batches without chaining classification',()=>{
 const h=selectedStageFixture();let calls=0;h.c.pubCrossref_=p=>{calls++;if(calls===1){const error=Error('HTTP 429');error.retryable=true;throw error;}return {...p,enriched:true};};
 h.c.startEnrichmentOnly();assert.equal(h.c.runSelectedPublicationTask().status,'Queued');assert.equal(h.stageTriggers().length,1);
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(calls,2);assert.equal(h.sheets.get('Publications').rows.length,1);assert.equal(h.mails.length,0);
});
test('selected tasks are idempotent, wait for busy writers and survive loss of display state',()=>{
 const h=selectedStageFixture();h.c.startEnrichmentOnly();const id=h.selected().id;
 assert.equal(h.c.startEnrichmentOnly().status,'Already started');assert.equal(h.selected().id,id);assert.equal(h.stageTriggers().length,1);
 h.c.pubState_('Manual enrichment and classification','Error','Old error');h.c.pubState_('Selected task status','Error','Stale display');
 const lock=h.c.LockService.getScriptLock;h.c.LockService.getScriptLock=()=>({tryLock:()=>false,releaseLock(){throw Error('Unheld');}});
 assert.equal(h.c.runSelectedPublicationTask().status,'Queued');assert.equal(h.selected().status,'Queued');assert.equal(h.stageTriggers().length,1);
 h.c.LockService.getScriptLock=lock;h.c.pubCrossref_=p=>({...p,enriched:true});
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(h.selected().status,'Completed');
});
test('stop and explicit restart retain selected-stage progress and do not resume pipeline',()=>{
 const h=selectedStageFixture();h.c.startEnrichmentOnly();const before=JSON.stringify([h.sheets.get('ScanStatus').rows,h.sheets.get('PublicationData').rows]);
 h.c.stopAllPublicationTasks();assert.equal(h.selected().status,'Stopped');assert.equal(h.stageTriggers().length,0);
 assert.equal(h.c.runSelectedPublicationTask().status,'Inactive');assert.equal(JSON.stringify([h.sheets.get('ScanStatus').rows,h.sheets.get('PublicationData').rows]),before);
 h.c.startEnrichmentOnly();h.c.pubCrossref_=p=>({...p,enriched:true});assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(h.c.pubTasksStopped_(),false);
});
test('selected task rejects invalid saved identities and records fatal errors without retrying',()=>{
 const h=selectedStageFixture(),row=h.c.pubRows_('PublicationData')[0];h.sheets.get('PublicationData').rows=[h.sheets.get('PublicationData').rows[0],row,row];h.c.startEnrichmentOnly();
 assert.throws(()=>h.c.runSelectedPublicationTask(),/duplicate publication key/);assert.equal(h.selected().status,'Error');assert.equal(h.stageTriggers().length,0);
});
test('switching during enrichment retains fetched metadata and leaves classification queued',()=>{
 const h=selectedStageFixture(),second=h.c.pubNormalize_({...raw,id:'second',doi:'10.1234/second',date:'2026'},source);
 h.c.pubWrite_('PublicationData',h.c.pubRows_('PublicationData').concat([h.c.pubToRow_(second)]));let calls=0;
 h.c.pubCrossref_=p=>{calls++;h.c.startClassificationOnly();return {...p,abstract:'Saved before switch',enriched:true};};
 h.c.startEnrichmentOnly();assert.equal(h.c.runSelectedPublicationTask().status,'Stopped');assert.equal(calls,1);
 const records=h.c.pubRows_('PublicationData').map(h.c.pubFromRow_);assert.equal(records[0].abstract,'Saved before switch');assert.equal(records[1].enriched,false);
 assert.equal(h.selected().mode,'Classification');assert.equal(h.selected().status,'Queued');assert.equal(h.stageTriggers().length,1);
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(calls,1);
});
test('a trigger creation race removes only the obsolete trigger and retains the newer selection',()=>{
 const h=selectedStageFixture();h.c.startEnrichmentOnly();const oldId=h.selected().id;h.c.pubClearSelectedContinuations_();
 const original=h.c.ScriptApp.newTrigger;let injected=false;
 h.c.ScriptApp.newTrigger=handler=>{const builder=original(handler),create=builder.create;builder.create=function(){const trigger=create.call(this);if(!injected){injected=true;const current=h.selected();current.id='newer-selection';current.mode='Classification';h.properties.set('ASRI_SELECTED_PUBLICATION_TASK',JSON.stringify(current));h.c.pubClearSelectedContinuations_();h.c.pubScheduleSelectedContinuation_(current.id);}return trigger;};return builder;};
 h.c.pubScheduleSelectedContinuation_(oldId);assert.equal(h.selected().mode,'Classification');assert.equal(h.stageTriggers().length,1);
});
test('broadened date queries archive old checkpoints before collecting again, once per scope',()=>{
 const h=manualJobFixture();h.c.pubState_('Collection query scope','2026');
 h.sheets.get('ScanStatus').rows.slice(1).forEach(row=>{row[4]='Partial';row[5]='old-offset';row[7]=2;});
 const original=h.sheets.get('ScanStatus').rows.slice(1).map(row=>[...row]),data=JSON.stringify(h.sheets.get('PublicationData').rows);
 assert.equal(h.c.pubRefreshCollectionScope_(),true);
 const archive=h.logSheets.get('ScanStatusHistory').rows.slice(1);assert.equal(archive.length,original.length);
 original.forEach((row,i)=>assert.deepEqual(JSON.parse(archive[i][3]),row));
 assert.ok(h.sheets.get('ScanStatus').rows.slice(1).every(row=>row[4]==='Pending'&&row[5]===''));
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);
 assert.equal(h.c.pubRefreshCollectionScope_(),false);assert.equal(h.logSheets.get('ScanStatusHistory').rows.length,archive.length+1);
});
test('failed checkpoint archive never discards old source progress',()=>{
 const h=manualJobFixture();h.c.pubState_('Collection query scope','2026');
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 h.logSheets.delete('ScanStatusHistory');const insert=h.logBook.insertSheet;h.logBook.insertSheet=name=>{if(name==='ScanStatusHistory')throw new Error('Archive unavailable');return insert(name);};
 assert.throws(()=>h.c.pubRefreshCollectionScope_(),/Archive unavailable/);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
});
test('published and ready checkpoints reenter automatic enrichment before final classification',()=>{
 for(const phase of ['Published','Ready to classify']){
  const h=manualJobFixture();h.c.pubState_('Pipeline phase',phase);let requests=0;
  h.c.pubCrossref_=p=>{requests++;const error=new Error('HTTP 429');error.retryable=true;throw error;};
  const result=h.c.runPublicationPipeline();assert.equal(result.phase,'Enrichment');assert.equal(requests,1);
  assert.equal(h.sheets.get('Publications').rows.length,1);assert.equal(h.mails.length,0);
  assert.equal(h.c.ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runPublicationPipeline').length,1);
 }
});
test('manual command queues existing publications during unfinished collection without scanning sources',()=>{
 const h=manualJobFixture();h.sheets.get('ScanStatus').rows[1][4]='Collecting';
 h.c.pubState_('Pipeline phase','Collection');
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows),triggers=mockContinuations(h),collection=triggers()[0];
 assert.equal(h.c.startEnrichmentAndClassification().status,'Queued');assert.equal(h.manualTriggers().length,1);
 assert.equal(h.c.startEnrichmentAndClassification().status,'Already started');assert.equal(h.manualTriggers().length,1);
 assert.equal(h.fetches.length,0);
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Pipeline phase')[1],'Collection');
 assert.throws(()=>h.c.classifyAndPublishPublications(),/Finish collection/);
 h.c.pubAcquirePage_=()=>{throw new Error('Manual enrichment must not collect');};
 h.c.pubCrossref_=p=>({...p,abstract:'Satellite navigation',enriched:true});
 const result=h.c.runEnrichmentAndClassification();
 assert.equal(result.status,'Completed');assert.equal(result.classification.snapshot,true);
 assert.equal(result.classification.pendingSources,1);assert.equal(result.classification.pendingEnrichment,0);
 assert.equal(h.jobStatus(),'Completed');assert.equal(h.manualTriggers().length,0);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
 assert.ok(triggers().includes(collection));
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Pipeline phase')[1],'Collection');
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Classification status')[1],'Snapshot');
 assert.match(h.mails[0].htmlBody,/SNAPSHOT/);
});
test('full pipeline restores an orphaned manual job and continues collection afterward',()=>{
 const h=manualJobFixture();h.c.pubState_('Collection query scope','2026');h.c.pubState_('Manual enrichment and classification','Classification');
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows),data=JSON.stringify(h.sheets.get('PublicationData').rows);
 const queued=h.c.startPublicationPipeline();assert.equal(queued.status,'Queued');assert.equal(queued.manualJob,true);
 assert.match(queued.message,/No sources were scanned/);assert.equal(h.manualTriggers().length,1);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),data);
 h.c.startPublicationPipeline();assert.equal(h.manualTriggers().length,1);
 assert.equal(h.c.ScriptApp.getProjectTriggers().filter(t=>t.getHandlerFunction()==='runPublicationPipeline').length,1);
 h.c.pubCrossref_=p=>({...p,enriched:true});assert.equal(h.c.runEnrichmentAndClassification().status,'Completed');
 let pages=0;h.advance(120000);h.c.pubAcquirePage_=()=>{pages++;return {items:[],complete:true,detail:'Rescanned'};};
 assert.equal(h.c.runPublicationPipeline().phase,'Enrichment');assert.equal(pages,4);
 assert.ok(h.sheets.get('ScanStatus').rows.slice(1).every(row=>row[8].getTime()>=120000));
 assert.equal(h.c.pubFromRow_(h.c.pubRows_('PublicationData')[0]).enriched,true);
 assert.equal(h.logSheets.get('ScanStatusHistory').rows.length,5);
});
test('repeating manual start restores a missing continuation without creating duplicates',()=>{
 const h=manualJobFixture();h.c.startEnrichmentAndClassification();h.c.pubClearManualContinuations_();
 assert.equal(h.manualTriggers().length,0);assert.equal(h.c.startEnrichmentAndClassification().status,'Already started');
 assert.equal(h.manualTriggers().length,1);h.c.startEnrichmentAndClassification();assert.equal(h.manualTriggers().length,1);
});
test('manual classification retries a transient Sheets timeout without losing its checkpoint',()=>{
 const h=manualJobFixture();h.c.startEnrichmentAndClassification();h.c.pubCrossref_=p=>({...p,enriched:true});
 const classify=h.c.pubClassifyAndPublishPublications_;h.c.pubClassifyAndPublishPublications_=()=>{throw new Error('Service Spreadsheets timed out while accessing document with id output.');};
 const result=h.c.runEnrichmentAndClassification();assert.equal(result.status,'Retry');assert.equal(h.jobStatus(),'Classification');
 assert.equal(h.manualTriggers().length,1);assert.equal(h.sheets.get('Publications').rows.length,1);
 h.c.pubClassifyAndPublishPublications_=classify;assert.equal(h.c.runEnrichmentAndClassification().status,'Completed');
 assert.equal(h.jobStatus(),'Completed');assert.equal(h.manualTriggers().length,0);
});
test('manual job enriches only unfinished 2026 records and automatically publishes classifications',()=>{
 const h=manualJobFixture(), older=h.c.pubNormalize_({...raw,id:'old',doi:'10.1234/old'},source);
 const complete=h.c.pubNormalize_({...raw,id:'done',title:'Completed satellite study',doi:'10.1234/done',date:'2026'},source);complete.enriched=true;
 h.c.pubWrite_('PublicationData',h.c.pubRows_('PublicationData').concat([older,complete].map(h.c.pubToRow_)));
 const history=JSON.stringify(h.sheets.get('PublicationData').rows.slice(2)),seen=[];
 h.c.pubCrossref_=p=>{seen.push(p.key);return {...p,abstract:'Spacecraft navigation',enriched:true};};
 h.c.startEnrichmentAndClassification();const result=h.c.runEnrichmentAndClassification();
 assert.equal(result.status,'Completed');assert.equal(result.classification.publications,2);assert.deepEqual(seen,['doi:10.1234/abc']);
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows.slice(2)),history);
 assert.equal(h.jobStatus(),'Completed');assert.equal(h.manualTriggers().length,0);
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Classification status')[1],'Final');
 assert.equal(h.mails.length,1);assert.match(h.mails[0].htmlBody,/CYCLE COMPLETE/);
 assert.ok(!h.mails[0].body.includes('enrichment is currently disabled'));
 assert.equal(h.c.runEnrichmentAndClassification().status,'Inactive');
});
test('manual enrichment resumes throttled metadata and bounded batches before classification',()=>{
 const h=manualJobFixture();let calls=0;
 const second=h.c.pubNormalize_({...raw,id:'next',title:'Next satellite study',doi:'10.1234/next',date:'2026'},source);
 h.c.pubWrite_('PublicationData',h.c.pubRows_('PublicationData').concat([h.c.pubToRow_(second)]));
 h.c.pubCrossref_=p=>{calls++;if(calls===1){const e=new Error('HTTP 429');e.retryable=true;throw e;}h.advance(166000);return {...p,enriched:true};};
 h.c.startEnrichmentAndClassification();assert.equal(h.c.runEnrichmentAndClassification().status,'Enrichment');
 assert.equal(h.manualTriggers().length,1);assert.equal(h.sheets.get('Classification').rows.length,1);
 assert.equal(h.c.runEnrichmentAndClassification().status,'Enrichment');assert.equal(h.manualTriggers().length,1);
 assert.equal(h.sheets.get('Publications').rows.length,1);
 assert.equal(h.c.runEnrichmentAndClassification().status,'Completed');assert.equal(calls,3);assert.equal(h.manualTriggers().length,0);
 assert.equal(h.sheets.get('Publications').rows.length,3);
});
test('manual continuation reschedules busy writers and stops on fatal storage errors',()=>{
 const h=manualJobFixture();h.c.startEnrichmentAndClassification();
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.equal(h.c.runEnrichmentAndClassification().status,'Busy');assert.equal(h.manualTriggers().length,1);assert.equal(h.jobStatus(),'Enrichment');
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
 h.c.pubCrossref_=p=>({...p,enriched:true});const write=h.c.pubWrite_;
 h.c.pubWrite_=(name,rows)=>{if(name==='PublicationData')throw new Error('Storage failed');return write(name,rows);};
 assert.throws(()=>h.c.runEnrichmentAndClassification(),/Storage failed/);assert.equal(h.jobStatus(),'Error');assert.equal(h.manualTriggers().length,0);
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Pipeline phase')[1],'Published');
});
test('manual start refuses duplicate identities and concurrent writes before queuing work',()=>{
 const h=manualJobFixture(),row=h.c.pubRows_('PublicationData')[0];h.sheets.get('PublicationData').rows=[h.sheets.get('PublicationData').rows[0],row,row];
 assert.throws(()=>h.c.startEnrichmentAndClassification(),/duplicate publication key/);assert.equal(h.manualTriggers().length,0);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){}})};
 assert.throws(()=>h.c.startEnrichmentAndClassification(),e=>e.publicationBusy===true);assert.equal(h.jobStatus(),undefined);
});

test('manual saved-data job accepts Pending and Retry sources and an empty source checkpoint',()=>{
 for (const statuses of [['Pending','Retry'],[]]) {
  const h=manualJobFixture();
  h.sheets.get('ScanStatus').rows.splice(1);
  for (const [i,status] of statuses.entries()) h.sheets.get('ScanStatus').rows.push(['s'+i,'m1','OpenAlex','https://example.org',status,'saved-cursor',7,2,new Date(),'HTTP 429']);
  const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);h.c.pubCrossref_=p=>({...p,enriched:true});
  assert.equal(h.c.startEnrichmentAndClassification().status,'Queued');
  assert.equal(h.c.runEnrichmentAndClassification().status,'Completed');
  assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
 }
});

test('stop removes ASRI continuations and retains all saved data and checkpoints',()=>{
 const h=manualJobFixture();h.c.startEnrichmentAndClassification();h.c.pubScheduleContinuation_('Collection');h.c.pubScheduleNewsletter_(60000);h.c.pubScheduleActivityCheck_();
 const before=JSON.stringify([h.sheets.get('PublicationData').rows,h.sheets.get('ScanStatus').rows,h.logSheets.get('NewsletterDelivery').rows]);
 const result=h.c.stopAllPublicationTasks();
 assert.equal(result.status,'Stopped');assert.equal(result.cancelledTriggers,4);
 assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);assert.equal(h.jobStatus(),'Stopped');
 assert.equal(h.c.pubPipelineState_()[1],'Published');assert.equal(h.c.pubTasksStopped_(),true);
 assert.equal(JSON.stringify([h.sheets.get('PublicationData').rows,h.sheets.get('ScanStatus').rows,h.logSheets.get('NewsletterDelivery').rows]),before);
 for (const method of ['runPublicationPipeline','runEnrichmentAndClassification','continuePublicationCollection','retryPendingPublicationNewsletter','classifyAvailablePublications','recoverPublicationSources','runAsriScan']) {
  assert.equal(h.c[method]().status,'Stopped');
 }
 h.c.pubScheduleContinuation_('Collection');h.c.pubScheduleManualContinuation_();h.c.pubScheduleNewsletter_(60000);h.c.pubScheduleActivityCheck_();
 assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);assert.equal(h.fetches.length,0);assert.equal(h.mails.length,0);
});

test('stop during enrichment saves fetched metadata and prevents next request and classification',()=>{
 const h=manualJobFixture();
 const second=h.c.pubNormalize_({...raw,doi:'10.1234/second',date:'2026'},source);
 h.c.pubWrite_('PublicationData',h.c.pubRows_('PublicationData').concat([h.c.pubToRow_(second)]));h.c.startEnrichmentAndClassification();
 const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);let busy=false,calls=0,stop;
 h.c.LockService={getScriptLock:()=>({tryLock:()=>!busy,releaseLock(){}})};
 h.c.pubCrossref_=p=>{calls++;busy=true;stop=h.c.stopAllPublicationTasks();busy=false;return {...p,abstract:'Saved abstract',enriched:true};};
 const result=h.c.runEnrichmentAndClassification();
 assert.equal(stop.status,'Stop requested');assert.equal(result.status,'Stopped');assert.equal(calls,1);
 const saved=h.c.pubRows_('PublicationData').map(h.c.pubFromRow_);
 assert.equal(saved[0].enriched,true);assert.equal(saved[0].abstract,'Saved abstract');assert.equal(saved[1].enriched,false);
 assert.equal(h.jobStatus(),'Stopped');assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);
 assert.equal(h.sheets.get('Publications').rows.length,1);assert.equal(h.mails.length,0);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);
 assert.equal(h.runSheet.rows.at(-1)[3],'Stopped');
 assert.ok(h.debugSheet.rows.some(row=>row[4]==='OperationStopped'));
});

test('stop during acquisition persists current page and cursor without fetching another page',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();let calls=0,busy=false;
 h.c.LockService={getScriptLock:()=>({tryLock:()=>!busy,releaseLock(){}})};
 h.c.pubAcquirePage_=()=>{calls++;busy=true;assert.equal(h.c.stopAllPublicationTasks().status,'Stop requested');busy=false;return {items:[{...raw,date:'2026'}],next:'saved-next',complete:false};};
 assert.equal(h.c.runPublicationPipeline().status,'Stopped');assert.equal(calls,1);
 assert.equal(h.c.pubRows_('PublicationData').length,1);
 const scan=h.c.pubRows_('ScanStatus');assert.equal(scan[0][5],'saved-next');assert.equal(Number(scan[0][6]),1);
 assert.equal(scan[1][4],'Pending');assert.equal(h.c.pubPipelineState_()[1],'Collection');
 assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);
});

test('explicit restart refuses an active old writer and then resumes saved enrichment markers',()=>{
 const h=manualJobFixture();h.c.startEnrichmentAndClassification();h.c.stopAllPublicationTasks();
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){throw new Error('Unheld lock');}})};
 assert.throws(()=>h.c.startEnrichmentAndClassification(),/still stopping/);assert.equal(h.c.pubTasksStopped_(),true);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};
 assert.equal(h.c.startEnrichmentAndClassification().status,'Queued');assert.equal(h.c.pubTasksStopped_(),false);
 assert.equal(h.manualTriggers().length,1);h.c.pubCrossref_=p=>({...p,enriched:true});
 assert.equal(h.c.runEnrichmentAndClassification().status,'Completed');
 h.c.stopAllPublicationTasks();assert.equal(h.c.startPublicationPipeline().phase,'Published');
 assert.equal(h.c.pubTasksStopped_(),false);
});

test('stop racing trigger creation removes the newly created continuation',()=>{
 for (const schedule of [c=>c.pubScheduleContinuation_('Collection'),c=>c.pubScheduleManualContinuation_(),c=>c.pubScheduleNewsletter_(60000),c=>c.pubScheduleActivityCheck_()]) {
  const h=manualJobFixture(),original=h.c.ScriptApp.newTrigger;
  h.c.ScriptApp.newTrigger=handler=>{const builder=original(handler),create=builder.create;builder.create=function(){const t=create.call(this);h.properties.set('ASRI_TASKS_STOPPED','operator stop');return t;};return builder;};
  schedule(h.c);assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);
 }
});

test('a stopped old invocation cannot revive when an explicit new start clears the stop flag',()=>{
 const h=manualJobFixture();
 const result=h.c.pubLoggedRun_('oldWorker','Pipeline',()=>{
  h.c.stopAllPublicationTasks();
  // Another invocation resumes after the old phase has released its writer lock.
  h.properties.delete('ASRI_TASKS_STOPPED');
  assert.equal(h.c.pubTasksStopped_(),false);
  h.c.pubScheduleContinuation_('Collection');
  h.c.pubCheckTaskStop_();
 });
 assert.equal(result.status,'Stopped');assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);
 assert.equal(h.runSheet.rows.at(-1)[3],'Stopped');
 // A genuinely new invocation captures the new epoch and can queue work.
 assert.equal(h.c.startEnrichmentAndClassification().status,'Queued');
});

test('stop observed under the writer lock always aborts even if resume races lock release',()=>{
 const h=manualJobFixture();h.c.stopAllPublicationTasks();
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){h.properties.delete('ASRI_TASKS_STOPPED');}})};
 assert.throws(()=>h.c.pubOperationLock_(1000),error=>error.publicationStopped===true);
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Phase')[1],'NA');
});

test('stop during an in-flight email preserves the Sent receipt and creates no retries',()=>{
 const h=manualJobFixture();let busy=false;
 h.c.LockService={getScriptLock:()=>({tryLock:()=>!busy,releaseLock(){}})};
 h.c.MailApp.sendEmail=message=>{h.mails.push(message);busy=true;assert.equal(h.c.stopAllPublicationTasks().status,'Stop requested');busy=false;};
 h.c.classifyAvailablePublications();
 assert.equal(h.mails.length,1);assert.equal(h.c.pubNewsletterRows_()[0][2],'Sent');
 assert.equal(h.c.ScriptApp.getProjectTriggers().length,0);
 assert.equal(h.c.retryPendingPublicationNewsletter().status,'Stopped');assert.equal(h.mails.length,1);
});

test('historical tabs initialize and write only in the logs workbook; sent aliases survive',()=>{
 const h=harness();h.c.initializePublications();
 for(const name of ['ScanStatusHistory','NewsletterDelivery']){
  assert.equal(h.sheets.has(name),false);assert.equal(h.logSheets.has(name),true);
 }
 const paper=h.c.pubNormalize_(raw,source),sent=[paper.key,JSON.stringify([...h.c.pubNewsletterAliases_(paper)]),'Sent','existing-batch','27/09/26 16:00',paper.title,'Member One',paper.date,'Venue',paper.link,'{}'];
 h.c.pubWrite_('NewsletterDelivery',[sent]);
 // A stale tab in Publications must never override migrated sent history.
 h.c.pubBook_().insertSheet('NewsletterDelivery');
 h.c.pubQueueNewsletter_([paper],[{value:'Yes'}],{snapshot:true,enrichment:true});
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][2],'Sent');
 assert.equal(h.logSheets.get('NewsletterDelivery').rows[1][3],'existing-batch');
 assert.equal(h.logSheets.get('NewsletterDelivery').rows.length,2);
 assert.equal(h.sheets.get('NewsletterDelivery').rows.length,0);assert.equal(h.mails.length,0);
 h.c.pubNewsletterRows_();h.c.pubNewsletterRows_();
 assert.equal(h.logSheets.get('NewsletterDelivery').rows.length,2);
});

function serpMock(h,{account={},profile={},status=200,headers={}}={}) {
 h.properties.set('SERPAPI_API_KEY','secret-test-serp-key');
 const free={account_email:'asri-recipient-1@example.invalid',account_status:'Active',plan_id:'free',plan_monthly_price:0,extra_credits:0,plan_searches_left:250,account_rate_limit_per_hour:250,this_hour_searches:0,plan_renewal_date:'2026-10-27',...account};
 h.c.UrlFetchApp.fetch=url=>{h.fetches.push(url);return {getResponseCode:()=>status,getAllHeaders:()=>headers,getContentText:()=>JSON.stringify(url.includes('/account.json')?free:{author:{name:'Member One',affiliations:'Technion'},search_parameters:{author_id:'scholar1'},articles:[{title:'Satellite recovery',citation_id:'scholar1:paper',year:'2026',authors:'A Author, B Author',publication:'Journal'}],...profile})};};
 return {...source,platform:'Google Scholar',url:'https://scholar.google.com/citations?user=scholar1'};
}
test('SerpAPI verifies free Asri entitlement before search and defers free limits without spending',()=>{
 for(const account of [{plan_id:'paid'},{plan_monthly_price:1},{account_email:'other@example.org'},{extra_credits:5},{account_status:'Inactive'}]){
  const h=harness({currentScope:true}),s=serpMock(h,{account});assert.throws(()=>h.c.pubAcquirePage_(s,''),/free entitlement/);assert.equal(h.fetches.length,1);
 }
 for(const account of [{plan_searches_left:0},{this_hour_searches:50}]){
  const h=harness({currentScope:true}),s=serpMock(h,{account});assert.throws(()=>h.c.pubAcquirePage_(s,''),/quota deferred/);assert.equal(h.fetches.length,1);assert.ok(h.c.pubProviderDeadline_('Google Scholar')>=60000);
 }
});
test('SerpAPI Scholar matches profile identity, preserves citation identity and validates advancing pagination',()=>{
 const h=harness({currentScope:true}),s=serpMock(h,{profile:{serpapi_pagination:{next:'https://serpapi.com/search.json?start=100&api_key=never-follow'}}});
 const page=h.c.pubAcquirePage_(s,'');assert.equal(page.next,'100');assert.equal(page.partial,false);assert.equal(page.items[0].date,'2026');assert.ok(page.items[0].id.includes('citation_for_view=scholar1%3Apaper'));
 assert.ok(h.fetches.every(url=>!url.includes('never-follow')));
 for(const profile of [{author:{name:'Another Person',affiliations:'Technion'}},{author:{name:'Member One',affiliations:'Other institute'}},{search_parameters:{author_id:'another'}},{articles:[{title:'Wrong profile',citation_id:'another:paper'}]},{serpapi_pagination:{next:'https://serpapi.com/search.json?start=0'}}]) {
  const h2=harness(),s2=serpMock(h2,{profile});assert.throws(()=>h2.c.pubAcquirePage_(s2,''),/identity|pagination/);
 }
});
test('Scholar date frontier stays Partial and retains cursor; verified aliases extend stable member identity',()=>{
 const h=harness({currentScope:true});h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{aliases:['Verified Other Name'],evidence:'Catalog-linked institutional profile'}}));
 const s=serpMock(h,{profile:{author:{name:'Verified Other Name',affiliations:'Technion'},articles:[{citation_id:'scholar1:old',title:'Historical',year:'2025'}],serpapi_pagination:{next:'https://serpapi.com/search.json?start=100'}}});
 const page=h.c.pubAcquirePage_(s,'');assert.equal(page.partial,true);assert.equal(page.next,'100');assert.equal(page.complete,false);assert.equal(h.c.pubInScope_(page.items[0]),false);
});
test('HTTP retry headers create durable cooldown and transport errors never expose credentials',()=>{
 const h=harness();h.c.UrlFetchApp.fetch=()=>({getResponseCode:()=>429,getContentText:()=>'',getAllHeaders:()=>({'Retry-After':'7200'})});
 assert.throws(()=>h.c.pubHttp_('https://api.openalex.org/works','OpenAlex'),/HTTP 429/);assert.equal(h.c.pubProviderWait_('OpenAlex',[],0),7200000);
 h.c.UrlFetchApp.fetch=()=>{throw new Error('Transport error https://provider?api_key=private-value');};assert.throws(()=>h.c.pubHttp_('https://example.org','Crossref'),e=>e.retryable && e.message==='Crossref request interrupted');
 h.properties.set('SERPAPI_API_KEY','private-value');assert.equal(h.c.pubLogText_('private-value'),'[REDACTED]');
});
test('Crossref enrichment keeps throttled records pending beyond three attempts and honors cooldown',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const p=h.c.pubNormalize_({...raw,date:'2026',abstract:''},source);p.note='Crossref retry attempts: 3';h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 h.c.UrlFetchApp.fetch=()=>({getResponseCode:()=>429,getContentText:()=>'',getAllHeaders:()=>({'Retry-After':'3600'})});
 const result=h.c.enrichPublicationMetadata();assert.equal(result.pending,true);assert.equal(result.nextDelayMs,3600000);assert.equal(h.sheets.get('PublicationData').rows[1][12],'false');
 h.c.UrlFetchApp.fetch=()=>{throw new Error('Cooldown must suppress request');};assert.equal(h.c.enrichPublicationMetadata().pending,true);
});
test('recovery requeues only supported Scholar failures and preserves cursors, counts, data and delivery',()=>{
 const h=harness();h.c.initializePublications();serpMock(h);
 const rows=h.sheets.get('ScanStatus').rows;rows[1]=['s1','m1','Google Scholar','https://scholar.google.com/citations?user=scholar1','Blocked','100',12,1,'','Google Scholar access challenge'];
 rows[2]=['s2','m2','Scopus','https://scopus.com/authid/detail.uri?authorId=123','Error','25',4,1,'','Scopus HTTP 307'];
 const before=JSON.stringify(h.sheets.get('PublicationData').rows),ledger=JSON.stringify(h.logSheets.get('NewsletterDelivery').rows);
 const result=h.c.recoverPublicationSources();assert.equal(result.requeued,1);assert.equal(result.accessRequired,1);assert.equal(rows[1][5],'100');assert.equal(rows[1][6],'12');assert.equal(rows[2][4],'Blocked');
 assert.equal(JSON.stringify(h.sheets.get('PublicationData').rows),before);assert.equal(JSON.stringify(h.logSheets.get('NewsletterDelivery').rows),ledger);
});
test('exact Scholar citation recovery adds precise metadata without guessing DOI or replacing identity',()=>{
 const h=harness({currentScope:true});const s=serpMock(h,{profile:{citation:{title:'Satellite recovery',authors:'Alice Author, Bob Author',publication_date:'2026/7/3',conference:'Space Conference',description:'Satellite orbit experiment'},search_parameters:{author_id:'scholar1',citation_id:'scholar1:paper'}}});
 const p=h.c.pubNormalize_({id:'https://scholar.google.com/citations?user=scholar1&citation_for_view=scholar1%3Apaper',title:'Satellite recovery',date:'2026',authors:['A Author','B Author'],link:s.url},s),key=p.key,provenance=JSON.stringify(p.provenance);
 assert.equal(h.c.pubSerpScholarMetadata_(p),true);assert.equal(p.date,'2026-07-03');assert.equal(p.venue,'Space Conference');assert.equal(p.abstract,'Satellite orbit experiment');assert.equal(p.doi,'');assert.equal(p.key,key);assert.equal(JSON.stringify(p.provenance),provenance);
});
test('Scholar metadata rejects other citation and title and quota leaves enrichment unfinished',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const s=serpMock(h,{account:{plan_searches_left:0}}),p=h.c.pubNormalize_({id:'https://scholar.google.com/citations?citation_for_view=scholar1%3Apaper',title:'Satellite recovery',date:'2026',link:s.url},s);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);const result=h.c.enrichPublicationMetadata();assert.equal(result.pending,true);assert.equal(h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]).enriched,false);
 serpMock(h,{profile:{citation:{title:'Unrelated'},search_parameters:{author_id:'scholar1',citation_id:'scholar1:paper'}}});assert.throws(()=>h.c.pubSerpScholarMetadata_(p),/identity mismatch/);
});
test('identity extension appends stable Crossref searches and retains original scan checkpoints',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.sheets.get('ScanStatus').rows[1][5]='saved-cursor';
 h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{orcid:'0000-0003-2198-3539',evidence:'Verified institutional page'}}));
 assert.equal(h.c.pubReconcileCrossrefSources_().added,2);assert.ok(h.sheets.get('ScanStatus').rows.some(r=>r[0]==='m1-orcid-01'&&r[2]==='ORCID'));assert.equal(h.sheets.get('ScanStatus').rows[1][5],'saved-cursor');assert.equal(h.c.pubReconcileCrossrefSources_().added,0);
 const s=h.c.pubCatalog_().find(s=>s.id==='m1-crossref-identity-01');let requested;
 h.c.UrlFetchApp.fetch=url=>{requested=url;return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({message:{items:[{DOI:'10.1234/orcid',title:['Exact identity'],author:[{given:'M',family:'One',ORCID:'https://orcid.org/0000-0003-2198-3539'}],published:{'date-parts':[[2026]]}}],'total-results':1}})};};
 const page=h.c.pubAcquirePage_(s,'');assert.equal(page.items.length,1);assert.ok(requested.includes('filter=orcid:0000-0003-2198-3539,from-pub-date:2026-01-01'));assert.equal((requested.match(/filter=/g)||[]).length,1);
 h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{aliases:['Another Person']}}));assert.throws(()=>h.c.pubMemberIdentity_('m1'),/requires evidence/);
});
test('initial Scholar evidence applies only to its pinned profile, never Crossref initials',()=>{
 const h=harness();const s=serpMock(h,{profile:{author:{name:'M One',affiliations:'Technion'}}});
 h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{scholarNames:['M One'],scholarId:'scholar1',evidence:'Original verified catalog profile'}}));assert.equal(h.c.pubAcquirePage_(s,'').items.length,1);
 assert.throws(()=>h.c.pubAcquirePage_({...s,url:'https://scholar.google.com/citations?user=wrong'},''),/identity unverified/);
});
test('Scholar transient failures stop after bounded retries while quota waits remain resumable',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const s=serpMock(h,{profile:{error:'temporary failure'}}),p=h.c.pubNormalize_({id:'https://scholar.google.com/citations?citation_for_view=scholar1%3Apaper',title:'Satellite recovery',date:'2026',link:s.url},s);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 assert.equal(h.c.enrichPublicationMetadata().pending,true);h.advance(60000);assert.equal(h.c.enrichPublicationMetadata().pending,true);h.advance(60000);
 assert.equal(h.c.enrichPublicationMetadata().pending,false);assert.match(h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]).note,/Scholar: SerpAPI search unavailable/);
 const h2=harness({currentScope:true});h2.c.initializePublications();h2.sheets.get('ScanStatus').rows.slice(1).forEach(r=>r[4]='Complete');
 const s2=serpMock(h2,{account:{plan_searches_left:0}}),p2=h2.c.pubNormalize_({id:'https://scholar.google.com/citations?citation_for_view=scholar1%3Apaper',title:'Satellite recovery',date:'2026',link:s2.url},s2);p2.note='Scholar retry attempts: 10';h2.c.pubWrite_('PublicationData',[h2.c.pubToRow_(p2)]);
 assert.equal(h2.c.enrichPublicationMetadata().pending,true);assert.equal(h2.c.pubFromRow_(h2.sheets.get('PublicationData').rows[1]).enriched,false);
});
test('merged OpenAlex identities require matching-author publication evidence and retain incomplete coverage',()=>{
 const h=harness();h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{orcid:'0000-0003-2198-3539',openalexRequireEvidence:true,evidence:'Verified institutional identity'}}));
 const author={id:'https://openalex.org/A123',display_name:'Member One'},make=(id,authorship)=>({id,title:'Satellite '+id,authorships:[{author,...authorship}],publication_year:2026});
 h.c.pubHttp_=()=>JSON.stringify({meta:{count:5,next_cursor:null},results:[make('correct',{raw_orcid:'https://orcid.org/0000-0003-2198-3539'}),make('affiliation',{institutions:[{display_name:'Technion'}]}),make('wrong',{raw_orcid:'https://orcid.org/0000-0001-6969-0634',institutions:[{display_name:'Technion'}]}),make('missing',{}),{...make('coauthor',{}),authorships:[{author},{author:{id:'https://openalex.org/A999'},institutions:[{display_name:'Technion'}]}]}]});
 const page=h.c.pubOpenAlexPage_(source,'');assert.deepEqual([...page.items].map(w=>w.id),['correct','affiliation']);assert.equal(page.complete,false);assert.equal(page.partial,true);assert.match(page.detail,/3 records excluded/);
});
test('known wrong author matches retain stored associations, provenance and delivery history while leaving active output',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{excludedPublicationIds:['10.1234/abc'],evidence:'Publisher author identity contradicts member'}}));
 const p=h.c.pubNormalize_({...raw,date:'2026',abstract:'Space satellite'},source);h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);const before=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);const ledger=JSON.stringify(h.logSheets.get('NewsletterDelivery').rows);
 assert.equal(h.c.recoverPublicationSources().identityQuarantined,1);const after=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);assert.equal(after.key,before.key);assert.deepEqual([...after.memberIds],[...before.memberIds]);assert.equal(JSON.stringify(after.provenance),JSON.stringify(before.provenance));assert.equal(after.enriched,before.enriched);
 assert.equal(h.c.classifyAvailablePublications().publications,0);assert.equal(h.sheets.get('PublicationData').rows.length,2);assert.equal(JSON.stringify(h.logSheets.get('NewsletterDelivery').rows),ledger);assert.equal(h.c.pubPendingEnrichment_([after]),0);
});
function arxivMock(h,{id='2608.07357',title='Satellite recovery',authors=['Alice Author'],summary='Complete satellite telescope abstract',published='2026-08-07T15:56:27Z'}={}) {
 const entry={getChildText:key=>({id:'https://arxiv.org/abs/'+id+'v1',title,summary,published}[key]),getChildren:()=>authors.map(name=>({getChildText:()=>name}))};
 h.c.XmlService={getNamespace:()=>({}),parse:()=>({getRootElement:()=>({getChildren:()=>[entry]})})};
 h.c.pubHttp_=url=>{h.fetches.push(url);return '<feed/>';};
}
test('exact arXiv metadata preserves DOI and precise publication date, adds provenance and rejects unrelated identity',()=>{
 const h=harness({currentScope:true});arxivMock(h);const p=h.c.pubNormalize_({id:'known',title:'Satellite recovery',doi:'10.48550/arxiv.2608.07357',date:'2026-07-13',authors:['Alice Author'],abstract:'Short excerpt',type:'Unknown'},source),key=p.key;
 assert.equal(h.c.pubArxivMetadata_(p),true);assert.equal(p.abstract,'Complete satellite telescope abstract');assert.equal(p.date,'2026-07-13');assert.equal(p.doi,'10.48550/arxiv.2608.07357');assert.equal(p.key,key);assert.equal(p.provenance[0].id,'known');assert.equal(p.provenance[1].platform,'arXiv');assert.ok(h.fetches[0].endsWith('id_list=2608.07357'));
 arxivMock(h,{title:'Unrelated'});assert.throws(()=>h.c.pubArxivMetadata_(p),/publication identity mismatch/);arxivMock(h,{authors:['Another Person']});assert.throws(()=>h.c.pubArxivMetadata_(p),/author identity mismatch/);
 const count=h.fetches.length;assert.equal(h.c.pubArxivMetadata_(p,'https://untrusted.example/abs/2608.07357'),false);assert.equal(h.fetches.length,count);
});
test('repository recovery fills failed Crossref arXiv abstract without resetting completion or existing provenance',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();arxivMock(h);const p=h.c.pubNormalize_({id:'known',title:'Satellite recovery',doi:'10.48550/arxiv.2608.07357',date:'2026',authors:['Alice Author'],abstract:''},source);p.enriched=true;p.note='Crossref: Crossref HTTP 404';h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 assert.equal(h.c.recoverPublicationSources().repositoryRecovered,1);const after=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);assert.equal(after.enriched,true);assert.equal(after.provenance[0].id,'known');assert.equal(after.abstract,'Complete satellite telescope abstract');assert.match(after.note,/Crossref HTTP 404/);assert.equal(h.c.recoverPublicationSources().repositoryRecovered,0);
});
test('Scholar repository references survive storage and recover during collection without spending exhausted SerpAPI quota',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const s=serpMock(h,{account:{plan_searches_left:0}});arxivMock(h,{authors:['Member One','Alice Author']});
 const p=h.c.pubNormalize_({id:'https://scholar.google.com/citations?citation_for_view=scholar1%3Apaper',title:'Satellite recovery',date:'2026',authors:['M One'],arxivId:'2608.07357'},s);h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);
 const states=JSON.stringify(h.sheets.get('ScanStatus').rows);assert.equal(h.c.recoverPublicationSources().scholarMetadataRecovered,1);const after=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);assert.equal(after.doi,'');assert.equal(after.key,p.key);assert.equal(after.enriched,true);assert.equal(after.provenance[0].arxivId,'2608.07357');assert.equal(after.abstract,'Complete satellite telescope abstract');assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),states);assert.equal(h.fetches.filter(url=>url.includes('/search.json')).length,0);
});
test('partial provider refresh preserves a recovered full author list and completed work',()=>{
 const h=harness(),old=h.c.pubNormalize_({...raw,authors:['Alice Author','Bob Author']},source);old.enriched=true;
 const incoming=h.c.pubNormalize_({...raw,authors:['A Author','B Author','...'],authorsTruncated:true},source);
 const merged=h.c.pubMerge_(old,incoming);assert.deepEqual([...merged.authors],['Alice Author','Bob Author']);assert.equal(merged.enriched,true);assert.doesNotMatch(merged.note,/truncated authors/);
 const restored=h.c.pubMerge_(incoming,old);assert.deepEqual([...restored.authors],['Alice Author','Bob Author']);assert.doesNotMatch(restored.note,/truncated authors/);
});
test('oversized non-author field is held explicitly while safe publications and other sources persist',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const big='x'.repeat(50000);
 h.c.pubState_('Collection query scope','2026+');
 h.c.pubAcquirePage_=(s,cursor)=>({items:[{...raw,id:s.id,title:'Satellite safe study '+s.id,doi:s.id==='s1'?'10.1234/safe1':'10.1234/safe2',date:'2026'},...(s.id==='s1'?[{...raw,id:'oversized',doi:'10.1234/oversized',date:'2026',abstract:big}]:[])],next:'',complete:true,detail:'Test page'});
 const states=h.sheets.get('ScanStatus').rows;states[1][5]='saved-cursor';states[1][6]=7;const result=h.c.continuePublicationCollection();const held=h.sheets.get('ScanStatus').rows[1];
 assert.equal(held[4],'Blocked');assert.equal(held[5],'saved-cursor');assert.equal(held[6],'7');assert.match(held[9],/cell capacity.*valid records saved/);assert.equal(h.sheets.get('PublicationData').rows.length,3);assert.equal(result.pending,0);assert.equal(h.sheets.get('ScanStatus').rows[2][4],'Complete');assert.ok(!h.sheets.get('PublicationData').rows.some(r=>r[8]==='10.1234/oversized'));
});
test('approved author overflow retains all names across collection, reread, replay and classification',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.c.pubState_('Collection query scope','2026+');
 const authors=Array.from({length:5275},(_,i)=>'Full Author Name '+i);
 h.c.pubAcquirePage_=s=>({items:[{...raw,id:s.id,doi:'10.1234/overflow',date:'2026',authors}],complete:true,detail:'Full author list'});
 h.c.continuePublicationCollection();const row=h.sheets.get('PublicationData').rows[1];
 assert.ok(row[6].length<49000);assert.match(row[6],/PREVIEW ONLY.*5275-author list/);
 h.c.pubResetRecoveryCache_();assert.deepEqual([...h.c.pubFromRow_(row).authors],authors);
 const overflow=JSON.stringify(h.sheets.get('AuthorsOverflow').rows);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(h.c.pubFromRow_(row))]);assert.equal(JSON.stringify(h.sheets.get('AuthorsOverflow').rows),overflow);
 h.c.classifyAvailablePublications();assert.match(h.sheets.get('Publications').rows[1][4],/PREVIEW ONLY/);
 h.c.cleanPublicationNames();h.c.pubResetRecoveryCache_();assert.deepEqual([...h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]).authors],authors);
});
test('author overflow storage failure prevents publication persistence and cursor advancement',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();h.c.pubState_('Collection query scope','2026+');
 h.sheets.get('AuthorsOverflow').getRange=()=>({setNumberFormat(){return this;},setValues(){throw new Error('Overflow write unavailable');},getValues:()=>[['Publication key','Author list hash','Chunk','Authors','Total authors']]});
 h.c.pubAcquirePage_=()=>({items:[{...raw,date:'2026',authors:Array.from({length:5275},(_,i)=>'Author long name '+i)}],next:'advanced'});
 assert.throws(()=>h.c.continuePublicationCollection(),/Overflow write unavailable/);assert.equal(h.sheets.get('PublicationData').rows.length,1);assert.equal(h.sheets.get('ScanStatus').rows[1][5],'');
});
test('missing or damaged overflow never presents preview as a full list',()=>{
 const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_({...raw,authors:Array.from({length:5275},(_,i)=>'Author long name '+i)},source);
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);const row=h.sheets.get('PublicationData').rows[1];
 h.sheets.get('AuthorsOverflow').rows.pop();h.c.pubResetRecoveryCache_();assert.throws(()=>h.c.pubFromRow_(row),/integrity mismatch|unavailable/);
});
test('exact repository recovery tolerates a removed indefinite article only with ID and author proof',()=>{
 const h=harness();arxivMock(h,{id:'2603.05363',title:'Comprehensive Approach to Directly Addressing Estimation Delays in Stochastic Guidance',authors:['Liraz Mudrik','Yaakov Oshman']});
 const title='A Comprehensive Approach to Directly Addressing Estimation Delays in Stochastic Guidance';
 const p=h.c.pubNormalize_({id:'known',title,doi:'10.48550/arxiv.2603.05363',date:'2026',authors:['Liraz Mudrik','Y. Oshman']},source);
 assert.equal(h.c.pubArxivMetadata_(p),true);assert.equal(p.title,title);assert.equal(p.doi,'10.48550/arxiv.2603.05363');assert.deepEqual([...p.authors],['Liraz Mudrik','Yaakov Oshman']);
 arxivMock(h,{id:'2603.05363',title:'Different Comprehensive Approach',authors:['Liraz Mudrik']});assert.throws(()=>h.c.pubArxivMetadata_(p),/publication identity mismatch/);
 arxivMock(h,{id:'2603.05363',title:title.slice(2),authors:['Unrelated Author']});assert.throws(()=>h.c.pubArxivMetadata_(p),/author identity mismatch/);
});
test('reconciliation preserves existing presentation and skips the formatting call that timed out live',()=>{
 const h=harness();h.c.initializePublications();const old=JSON.stringify(h.sheets.get('ScanStatus').rows);
 h.sheets.forEach(sheet=>{sheet.setColumnWidths=()=>{throw new Error('Existing sheet formatting must be preserved');};});
 h.logSheets.forEach(sheet=>{sheet.setColumnWidths=()=>{throw new Error('Existing log formatting must be preserved');};});
 assert.equal(h.c.initializePublications().sources,4);assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),old);
});
test('observed Scholar mathematical title losses require an exact evidenced repository pair and full author proof',()=>{
 const cases=[
  ['2602.03600','Evidence for Many-Body States in NiPS Revealed by Angle-Resolved Photoelectron Spectroscopy','Evidence for Many-Body States in NiPS$_3$ Revealed by Angle-Resolved Photoelectron Spectroscopy'],
  ['2609.08731','Stratified Wind Geometries of GRS 1915+ 105: Density Profiles and Radii','Stratified Wind Geometries of GRS 1915+105: Density Profiles and Radii'],
  ['2608.30698','Constraining Baryonic Feedback at with the H Luminosity Function','Constraining Baryonic Feedback at $z\\sim 1$ with the H$α$ Luminosity Function'],
  ['2607.05246','The emergence of X-ray emission lines during relativistic radio-jet formation in the changing-look active galactic nucleus 1ES 1927+ 654','The emergence of X-ray emission lines during relativistic radio-jet formation in the changing-look active galactic nucleus 1ES 1927+654'],
  ['2604.10595','Low-ionization Metal Absorption at Confronting Cosmological Simulations with Observations','Low-ionization Metal Absorption at $0.7 \\lesssim z \\lesssim 2$ Confronting Cosmological Simulations with Observations'],
  ['2607.24931','S301 and friends: Measuring the spin of Sgr A','S301 and friends: Measuring the spin of Sgr A*'],
  ['2607.12664','Discovery of a star sensitive to the spin of Sgr A','Discovery of a star sensitive to the spin of Sgr A*'],
  ['2602.09670','Talking with the Latents--how to convert your LLM into an astronomer','Talking with the Latents -- how to convert your LLM into an astronomer'],
  ['2606.17594','Low-Thrust Orbital Differential Games with Speed Constraint Enforcement Using CostWeighting','Low-Thrust Orbital Differential Games with Speed Constraint Enforcement Using Cost Weighting'],
  ['2608.24801','Supernova 1987A was a" failed supernova" twenty thousand years before its jet-driven explosion','Supernova 1987A was a "failed supernova" twenty thousand years before its jet-driven explosion'],
  ['2602.09993','The supernova remnant J0450. 4-7050 possesses a jets-shaped point-symmetric morphology','The supernova remnant J0450.4-7050 possesses a jets-shaped point-symmetric morphology']
 ];
 for(const [id,saved,title] of cases){
  const h=harness();arxivMock(h,{id,title});const p=h.c.pubNormalize_({id:'saved',title:saved,date:'2026',authors:['Alice Author']},source);
  assert.equal(h.c.pubArxivMetadata_(p,'https://arxiv.org/abs/'+id),true);assert.equal(p.title,saved);assert.equal(p.doi,'');
  assert.equal(h.c.pubRepositoryTitleMatches_(saved,title,'2601.99999'),false);
  arxivMock(h,{id,title:title+' unrelated extension'});assert.throws(()=>h.c.pubArxivMetadata_(p,'https://arxiv.org/abs/'+id),/publication identity mismatch/);
  arxivMock(h,{id,title,authors:['Unrelated Author']});assert.throws(()=>h.c.pubArxivMetadata_(p,'https://arxiv.org/abs/'+id),/author identity mismatch/);
 }
});
test('saved repository recovery bypasses a Scholar quota only through exact repository IDs and preserves completed work and source cursors',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();arxivMock(h);
 const p=h.c.pubNormalize_({id:'known',title:'Satellite recovery',date:'2026',authors:['Alice Author']},source);
 p.provenance.push({platform:'Google Scholar',arxivId:'2608.07357'});p.enriched=true;
 h.c.pubWrite_('PublicationData',[h.c.pubToRow_(p)]);const scan=JSON.stringify(h.sheets.get('ScanStatus').rows);
 h.c.pubDeferProvider_('Google Scholar',3600000);
 const r=h.c.recoverSavedRepositoryMetadata();assert.equal(r.recovered,1);assert.equal(r.pending,0);
 const after=h.c.pubFromRow_(h.sheets.get('PublicationData').rows[1]);assert.equal(after.enriched,true);assert.equal(after.key,p.key);assert.equal(after.doi,'');assert.deepEqual([...after.memberIds],[...p.memberIds]);
 assert.equal(JSON.stringify(h.sheets.get('ScanStatus').rows),scan);assert.equal(h.c.recoverSavedRepositoryMetadata().attempted,0);
});

test('reviewed astronomy and orbital terminology establishes explicit subjects',()=>{
 const {c}=harness();
 for(const title of ['The bound origin of low-mass stellar binaries','Crab Nebula jets','The Early R-Process Nucleosynthesis Scenarios','Cosmic Web Environment','NGC 3516 Revealed by XRISM','Mrk 335 with XMM-Newton','NuSTAR data in RS Oph','Perseus cluster core','Wind in GX 13+1','AGN Corona','Mars-Deimos system','Harmonic decomposition for eccentric orbits','Orbital Linear-Quadratic Differential Games'])assert.equal(c.pubSpaceDecision_({title}).value,'Yes',title);
 for(const title of ['X-ray spectroscopy of materials','A generic disk wind model','Powered descent guidance','Optimal soft landing guidance','Atomic orbitals and orbital elements','Electron orbitals in an eccentric orbit model'])assert.equal(c.pubSpaceDecision_({title}).value,'No',title);
 assert.equal(c.pubSpaceDecision_({title:'Short periodic J2 corrections',abstract:'This paper presents a new orbit propagation method.'}).value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'A generic method',abstract:'XRISM provides relevant context. We develop a general optimization algorithm.'}).value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A method',abstract:'This method could be applied to XRISM in future work.'}).value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A model',abstract:'I analyze images of the Crab Nebula.'}).value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'A milli-tidal disruption event model for GRB 250702B: main-sequence star disrupted by an IMBH'}).value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'Momentum Transfer Coefficient Constraints for the 2024 PDC25 Hypothetical Asteroid Impact Scenario'}).value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'Improved He-like K α Line Diagnostics for Photoionized Plasmas',abstract:'We modeled line ratios for astrophysically important ions in a photoionized plasma.'}).value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'Improved He-like K α Line Diagnostics for Photoionized Plasmas',abstract:''}).value,'No');
 assert.equal(c.pubSpaceDecision_({title:'C3IEL, the Cluster for Cloud evolution ClImatE and Lightning Mission to Study Convective Clouds at High Spatial and Temporal Resolutions'}).value,'Yes');
});
test('only explicit manual classifications override rules, including conservative guidance cases',()=>{
 const {c}=harness();
 assert.equal(c.pubSpaceDecision_({title:'Powered descent guidance'},'Yes space').value,'Yes');
 assert.equal(c.pubSpaceDecision_({title:'Spacecraft dynamics'},'No space').value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A generic method'},'duplicate').value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A generic method'},'check if Yes space').value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A generic method'},'Unavailavble Link').value,'No');
 assert.equal(c.pubSpaceDecision_({title:'A generic method'},'Yes space').version,'manual-review-1');
 assert.throws(()=>c.pubSpaceDecision_({title:'Spacecraft'},'Yes space\nNo space'),/Conflicting manual/);
});
test('classification keeps manual review notes attached to DOI when publications reorder',()=>{
 const h=harness();h.c.initializePublications();h.c.pubQueueNewsletter_=()=>{};
 const a=h.c.pubNormalize_({...raw,title:'Powered descent guidance',doi:'10.1234/review-a'},source),b=h.c.pubNormalize_({...raw,title:'Satellite dynamics',doi:'10.1234/review-b'},source);
 h.c.pubWrite_('PublicationData',[b,a].map(h.c.pubToRow_));
 const sheet=h.sheets.get('Publications');sheet.rows[0][9]='manual review';
 const row=p=>[p.members.join('\n'),p.title,p.link,p.date,p.authors.join('\n'),p.venue,p.doi,p.type,'No'];
 sheet.rows.push([...row(a),'Yes space'],[...row(b),'No space']);
 h.c.classifyAvailablePublications();
 assert.equal(sheet.rows[1][6],b.doi);assert.equal(sheet.rows[1][9],'No space');assert.equal(sheet.rows[1][8],'No');
 assert.equal(sheet.rows[2][6],a.doi);assert.equal(sheet.rows[2][9],'Yes space');assert.equal(sheet.rows[2][8],'Yes');
 assert.equal(h.sheets.get('Classification').rows[2][3],'manual-review-1');
});
test('journal preference transfers duplicate annotations through old identity aliases',()=>{
 const h=harness();h.c.initializePublications();h.c.pubQueueNewsletter_=()=>{};
 const journal=h.c.pubNormalize_({...raw,title:'Powered descent guidance',doi:'10.1234/journal',venue:'Journal of Guidance'},source);
 const repository=h.c.pubNormalize_({...raw,title:journal.title,doi:'10.13016/repository',venue:'University repository'},source);
 h.c.pubWrite_('PublicationData',[journal,repository].map(h.c.pubToRow_));
 const sheet=h.sheets.get('Publications');sheet.rows[0][9]='manual review';sheet.rows.push(['Member One',repository.title,repository.link,repository.date,'A','University repository',repository.doi,'article','No','Yes space']);
 h.c.classifyAvailablePublications();assert.equal(sheet.rows[1][6],journal.doi);assert.equal(sheet.rows[1][9],'Yes space');assert.equal(sheet.rows[1][8],'Yes');
});
test('unmatched and conflicting reviews stop before replacing classification or results',()=>{
 const h=harness();h.c.initializePublications();const p=h.c.pubNormalize_(raw,source);h.c.pubWrite_('PublicationData',[p].map(h.c.pubToRow_));
 const sheet=h.sheets.get('Publications');sheet.rows[0][9]='manual review';sheet.rows.push(['Member One','Missing paper','','2024','','','','article','No','Yes space']);
 let before=JSON.stringify(sheet.rows);assert.throws(()=>h.c.classifyAvailablePublications(),/no matching publication/);assert.equal(JSON.stringify(sheet.rows),before);assert.equal(h.sheets.get('Classification').rows.length,1);
 sheet.rows[1][1]=p.title;sheet.rows[1][6]=p.doi;sheet.rows[1][9]='Yes space\nNo space';before=JSON.stringify(sheet.rows);
 assert.throws(()=>h.c.classifyAvailablePublications(),/Conflicting manual/);assert.equal(JSON.stringify(sheet.rows),before);assert.equal(h.sheets.get('Classification').rows.length,1);
});
test('A&A PDF document route normalizes before DOI identity, leaving other DOI suffixes intact',()=>{
 const {c}=harness();assert.equal(c.pubProviderDoi_('https://doi.org/10.1051/0004-6361/202557710/pdf'),'10.1051/0004-6361/202557710');
 assert.equal(c.pubDoi_('10.1051/0004-6361/202557710/pdf'),'10.1051/0004-6361/202557710/pdf');
 assert.equal(c.pubDoi_('10.1234/valid/pdf'),'10.1234/valid/pdf');assert.equal(c.pubDoi_('10.1051/other/202557710/pdf'),'10.1051/other/202557710/pdf');
 assert.equal(c.pubProviderDoi_('10.1234/valid/pdf'),'10.1234/valid/pdf');assert.equal(c.pubProviderDoi_('10.1051/other/202557710/pdf'),'10.1051/other/202557710/pdf');
 const p=c.pubNormalize_({...raw,doi:'10.1051/0004-6361/202557710/pdf'},source);assert.equal(p.link,'https://doi.org/10.1051/0004-6361/202557710');assert.equal(p.key,'doi:10.1051/0004-6361/202557710');
});
test('reviewed title rendering variants merge without collapsing numbered studies',()=>{
 const {c}=harness();
 const title='Resolving the Outflows in PG 1211+143. I. The Fe–K Absorption Structure';
 const journal=c.pubNormalize_({...raw,title,doi:'10.1234/rendered'},source);
 const citation=c.pubNormalize_({...raw,id:'citation',title:title.replace('+143','+ 143'),doi:''},source);
 assert.equal(c.pubDeduplicate_([journal,citation]).publications.length,1);
 assert.equal(c.pubTitleIdentity_('Fe K$α$ Line'),c.pubTitleIdentity_('Fe K α Line'));
 assert.equal(c.pubTitleIdentity_('Fe K$\\alpha$ Line'),c.pubTitleIdentity_('Fe Kα Line'));
 assert.notEqual(c.pubTitleIdentity_(title),c.pubTitleIdentity_(title.replace('. I.','. II.')));
 assert.notEqual(c.pubTitleIdentity_('PG 1211+143'),c.pubTitleIdentity_('PG 1211+144'));
});
function crisRecord({uuid,title,doi='',date='2026-03-01',people,abstract='',genre='contributiontojournal.article',deleted=false}) {
 if(deleted) return `<record><header status="deleted"><identifier>oai:pure.atira.dk:publications/${uuid}</identifier></header></record>`;
 const names=people.map(p=>`<mods:name type="personal" authority="local"><mods:role><mods:roleTerm type="text" authority="pure/role">author</mods:roleTerm></mods:role>${p.uuid?`<mods:nameIdentifier type="pure/uuid">${p.uuid}</mods:nameIdentifier>`:''}${p.orcid?`<mods:nameIdentifier type="orcid" typeURI="x">${p.orcid}</mods:nameIdentifier>`:''}<mods:role><mods:roleTerm type="text" authority="pure/email">private@technion.ac.il</mods:roleTerm></mods:role><mods:namePart type="given">${p.given}</mods:namePart><mods:namePart type="family">${p.family}</mods:namePart></mods:name>`).join('');
 return `<record><header><identifier>oai:pure.atira.dk:publications/${uuid}</identifier></header><metadata><mods:mods><mods:identifier type="pure/uuid">${uuid}</mods:identifier>${doi?`<mods:identifier type="doi">${doi}</mods:identifier>`:''}<mods:relatedItem type="host"><mods:titleInfo><mods:title>Host Journal</mods:title></mods:titleInfo><mods:identifier type="doi">10.9999/host</mods:identifier></mods:relatedItem><mods:titleInfo lang="eng"><mods:title>${title}</mods:title></mods:titleInfo>${names}<mods:genre type="publicationType" authority="dct">???researchoutput.researchoutputtypes.${genre}???</mods:genre><mods:originInfo><mods:dateIssued encoding="w3cdtf">${date}</mods:dateIssued></mods:originInfo><mods:abstract type="content">${abstract}</mods:abstract></mods:mods></metadata></record>`;
}
function crisPage(records,token='',total=records.length) { return `<?xml version="1.0" encoding="UTF-8"?><OAI-PMH><ListRecords>${records.join('')}<resumptionToken cursor="0" completeListSize="${total}">${token}</resumptionToken></ListRecords></OAI-PMH>`; }
function crisMock(h,pages,redirects) {
 const requests=[];
 h.c.UrlFetchApp.fetch=(url,options={})=>{requests.push({url,options});
  const person=url.match(/\/en\/persons\/([^/]+)\/$/);
  if(person){assert.equal(options.followRedirects,false);const target=redirects[person[1]];return {getResponseCode:()=>target?301:200,getAllHeaders:()=>target?{Location:'https://cris.technion.ac.il/en/persons/'+target+'/'}:{},getContentText:()=>''};}
  const token=decodeURIComponent((url.match(/resumptionToken=([^&]+)/)||[])[1]||''),body=pages[token||url.match(/set=([^&]+)/)[1]];
  if(body==null) throw new Error('Mock missing: '+url);
  return {getResponseCode:()=>200,getContentText:()=>body};};
 return requests;
}
const crisSource={id:'m1-cris',memberId:'m1',memberName:'Member One',platform:'Technion CRIS',url:'https://cris.technion.ac.il/en/persons/member-one/'};
test('CRIS OAI-PMH collects only records whose Pure person UUID redirects to the catalog profile',()=>{
 const h=harness({currentScope:true});
 const own=crisRecord({uuid:'p1',title:'Satellite attitude control',doi:'10.1234/Sat',abstract:'&lt;p&gt;Orbit &amp;amp; access denied captcha study&lt;/p&gt;',people:[{uuid:'u-member',given:'Member',family:'One'},{given:'Ext',family:'Author'}]});
 const namesake=crisRecord({uuid:'p2',title:'Different One paper',people:[{uuid:'u-other',given:'Other',family:'One'}]});
 const unrelated=crisRecord({uuid:'p3',title:'Unrelated',people:[{uuid:'u-x',given:'X',family:'Person'}]});
 const pages={'publications%3Ayear2026':crisPage([own,namesake],'tok-1',4),'tok-1':crisPage([unrelated,crisRecord({uuid:'p4',deleted:true})],'',4)};
 const requests=crisMock(h,pages,{'u-member':'member-one','u-other':'other-one'});
 const first=h.c.pubAcquirePage_(crisSource,'');
 assert.equal(first.items.length,1);assert.equal(first.next,'publications:year2026|tok-1');assert.equal(first.complete,false);
 const item=first.items[0];assert.equal(item.doi,'10.1234/Sat');assert.equal(item.venue,'Host Journal');assert.equal(item.type,'journal-article');
 assert.deepEqual([...item.authors],['Member One','Ext Author']);assert.equal(item.date,'2026-03-01');
 const p=h.c.pubNormalize_(item,crisSource);assert.equal(p.doi,'10.1234/sat');assert.equal(p.type,'article');assert.equal(p.abstract,'Orbit & access denied captcha study');
 assert.doesNotMatch(JSON.stringify(p),/private@technion/);
 assert.deepEqual(JSON.parse(h.properties.get('ASRI_CRIS_PERSONS')),{'u-member':'member-one'});
 const last=h.c.pubAcquirePage_(crisSource,first.next);assert.equal(last.items.length,0);assert.equal(last.next,'');assert.equal(last.complete,true);
 assert.equal(requests.filter(r=>/\/persons\//.test(r.url)).length,2);
 // A second member source reuses the harvested pages and the verified UUID without new requests.
 const before=requests.length;h.c.pubAcquirePage_(crisSource,'');h.c.pubAcquirePage_(crisSource,first.next);assert.equal(requests.length,before);
});
test('CRIS accepts verified ORCID matches, marks unseen members partial and restarts expired tokens',()=>{
 const h=harness({currentScope:true});h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{orcid:'0000-0003-2198-3539',evidence:'Verified institutional page'}}));
 const orcidOnly=crisRecord({uuid:'p1',title:'ORCID-proved work',people:[{uuid:'u-renamed',given:'M.',family:'Renamed',orcid:'0000-0003-2198-3539'}]});
 crisMock(h,{'publications%3Ayear2026':crisPage([orcidOnly])},{});
 const page=h.c.pubAcquirePage_(crisSource,'');assert.equal(page.items.length,1);assert.equal(page.partial,true);assert.match(page.detail,/coverage unverified/);
 const h2=harness({currentScope:true});crisMock(h2,{'publications%3Ayear2026':crisPage([]),'stale':'<?xml version="1.0"?><OAI-PMH><error code="badResumptionToken">expired</error></OAI-PMH>'},{});
 const restart=h2.c.pubAcquirePage_(crisSource,'publications:year2026|stale');assert.equal(restart.next,'publications:year2026|');assert.equal(restart.items.length,0);
 const h3=harness({currentScope:true});crisMock(h3,{'publications%3Ayear2026':'<?xml version="1.0"?><OAI-PMH><error code="noRecordsMatch">none</error></OAI-PMH>'},{});
 assert.equal(h3.c.pubAcquirePage_(crisSource,'').next,'');
});
test('ORCID public works use the verified member ORCID, prefer DOI summaries and request JSON',()=>{
 const h=harness({currentScope:true});h.properties.set('ASRI_MEMBER_IDENTITIES',JSON.stringify({m1:{orcid:'0000-0003-2198-3539',evidence:'Verified institutional page'}}));
 const s=h.c.pubCatalog_().find(s=>s.platform==='ORCID');assert.equal(s.id,'m1-orcid-01');assert.equal(s.url,'https://pub.orcid.org/v3.0/0000-0003-2198-3539/works');
 let options;h.c.UrlFetchApp.fetch=(url,o)=>{options=o;return {getResponseCode:()=>200,getContentText:()=>JSON.stringify({group:[
  {'work-summary':[{'put-code':1,title:{title:{value:'No DOI copy'}},type:'journal-article','publication-date':{year:{value:'2026'}}},
   {'put-code':2,title:{title:{value:'Orbit paper'}},type:'journal-article','journal-title':{value:'Space Journal'},'publication-date':{year:{value:'2026'},month:{value:'04'},day:{value:'02'}},
    'external-ids':{'external-id':[{'external-id-type':'issn','external-id-value':'1234-5678','external-id-relationship':'part-of'},{'external-id-type':'doi','external-id-value':'10.1234/ORBIT','external-id-relationship':'self'}]}}]},
  {'work-summary':[{'put-code':3,title:{title:{value:'Old talk'}},type:'lecture-speech','publication-date':{year:{value:'2019'}}}]}]})};};
 const page=h.c.pubAcquirePage_(s,'');assert.equal(options.headers.Accept,'application/json');assert.equal(page.complete,true);assert.equal(page.items.length,2);
 const [orbit]=page.items;assert.equal(orbit.doi,'10.1234/ORBIT');assert.equal(orbit.date,'2026-04-02');assert.equal(orbit.venue,'Space Journal');
 const p=h.c.pubNormalize_(orbit,s);assert.equal(p.type,'article');assert.equal(p.note,'Author list unavailable from provider');assert.equal(h.c.pubInScope_(h.c.pubNormalize_(page.items[1],s)),false);
 assert.throws(()=>h.c.pubAcquirePage_({...s,url:'https://pub.orcid.org/v3.0/0000-0001-6969-0634/works'},''),/does not match verified member identity/);
});
test('recovery requeues HTML-blocked CRIS sources for OAI-PMH without touching other blocks',()=>{
 const h=harness();h.c.initializePublications();
 const rows=h.sheets.get('ScanStatus').rows;rows[1]=['s1','m1','Technion CRIS','https://cris.technion.ac.il/en/persons/member-one/','Blocked','https://cris.technion.ac.il/old',3,2,'','Technion CRIS HTTP 403'];
 rows[2]=['s2','m2','ResearchGate','https://www.researchgate.net/profile/Two','Blocked','',0,1,'','ResearchGate HTTP 403'];
 const result=h.c.recoverPublicationSources();assert.equal(result.crisRequeued,1);
 assert.deepEqual(rows[1].slice(4,8).map(String),['Pending','','3','0']);assert.equal(rows[2][4],'Blocked');
});

test('hard execution termination retains recovery and resumes the same selected task',()=>{
 const h=selectedStageFixture();h.c.startFullPublicationPipeline();const id=h.selected().id;
 vm.runInContext('pubRunPublicationPipeline_ = function() { while (true) {} };',h.c);
 assert.throws(()=>vm.runInContext('runSelectedPublicationTask()',h.c,{timeout:100}),/Script execution timed out/);
 assert.equal(h.selected().status,'Running');assert.equal(h.stageTriggers().length,1);
 h.c.refreshPublicationActivity();assert.equal(h.selected().status,'Queued');assert.equal(h.stageTriggers().length,1);
 h.c.pubRunPublicationPipeline_=()=>({phase:'Published'});
 assert.equal(h.c.runSelectedPublicationTask().status,'Completed');assert.equal(h.selected().id,id);assert.equal(h.stageTriggers().length,0);
});
test('failed recovery trigger creation retains the previous continuation and does not start work',()=>{
 const h=selectedStageFixture();h.c.startFullPublicationPipeline();const prior=h.stageTriggers()[0];
 h.c.ScriptApp.newTrigger=()=>{throw Error('Trigger service unavailable');};
 let ran=false;h.c.pubRunPublicationPipeline_=()=>{ran=true;return {phase:'Published'};};
 assert.throws(()=>h.c.runSelectedPublicationTask(),/Trigger service unavailable/);
 assert.equal(ran,false);assert.equal(h.stageTriggers()[0],prior);
});
test('normal provider cooldown replaces emergency recovery with the requested delay',()=>{
 const h=selectedStageFixture();h.c.startFullPublicationPipeline();const delays=[],original=h.c.ScriptApp.newTrigger;
 h.c.ScriptApp.newTrigger=name=>{const builder=original(name);builder.after=ms=>{if(name==='runSelectedPublicationTask')delays.push(ms);return builder;};return builder;};
 h.c.pubRunPublicationPipeline_=()=>({phase:'Collection',nextDelayMs:86400000});
 assert.equal(h.c.runSelectedPublicationTask().status,'Queued');assert.deepEqual(delays,[420000,86400000]);assert.equal(h.stageTriggers().length,1);
});
test('idle recovery does not resume stopped or failed selected tasks',()=>{
 for(const status of ['Stopped','Error','Completed']) {
  const h=selectedStageFixture();h.c.startFullPublicationPipeline();h.c.pubClearSelectedContinuations_();h.c.pubUpdateSelectedTask_(h.selected().id,status,'test');
  h.c.refreshPublicationActivity();assert.equal(h.selected().status,status);assert.equal(h.stageTriggers().length,0);
 }
});

test('task-control lock contention preserves a retry even when status cannot be updated',()=>{
 const h=selectedStageFixture();h.c.startFullPublicationPipeline();const id=h.selected().id;
 h.c.LockService.getUserLock=()=>({tryLock:()=>false,releaseLock(){}});
 const result=h.c.runSelectedPublicationTask();assert.equal(result.status,'Queued');
 assert.equal(h.selected().id,id);assert.notEqual(h.selected().status,'Error');assert.equal(h.stageTriggers().length,1);
});
