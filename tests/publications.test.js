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
    PropertiesService:{getScriptProperties:()=>({getProperty:k=>properties.get(k)||null,setProperty:(k,v)=>properties.set(k,v),deleteProperty:k=>properties.delete(k)})},LockService:{getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})},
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
 h.c.LockService={getScriptLock:()=>({tryLock:()=>true,releaseLock(){}})};h.c.pubWrite_('PublicationData',[row,row]);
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
 h.c.pubAcquirePage_=(s,cursor)=>{const page=Number(cursor||0);h.advance(90000);return {items:Array.from({length:100},(_,i)=>({...raw,id:'W'+(page*100+i),doi:'10.1234/'+(page*100+i)})),next:page<3?String(page+1):'',complete:page===3};};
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
  h.c.pubWrite_('PublicationData',invalid==='duplicate key'?[row,row]:[row]);h.c.pubState_('Pipeline phase','Error','Original error');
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
 assert.equal(merged.length,1);assert.equal(merged[0].members.length,2);assert.equal(merged[0].provenance.at(-1).platform,'Crossref');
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
 h.c.pubAcquirePage_=s=>{visited.push(s.id);h.advance(20000);return {items:[{...raw,id:s.id,doi:'10.1234/'+s.id,date:'2026'}],complete:true};};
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
 h.c.pubAcquirePage_=()=>({items:['2025','2026','2027',''].map(date=>({...raw,date,doi:'10.1234/'+(date||'unknown')})),complete:true});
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
 h.c.pubWrite_('PublicationData',['2024','2026','2027',''].map(date=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date,doi:'10.1234/'+(date||'unknown')},source))));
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
 h.c.pubWrite_('PublicationData',['2024','2026','2027','2026'].map((date,index)=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date,doi:'10.1234/'+index},source))));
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
 quota=1;assert.equal(h.c.retryPendingPublicationNewsletter().status,'Sent');assert.equal(h.mails.length,1);
 assert.equal(h.sheets.get('RunStatus').rows.find(r=>r[0]==='Pipeline phase')[1],'Collection');
 assert.ok(!triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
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
 h.c.pubWrite_('PublicationData',Array.from({length:23},(_,i)=>h.c.pubToRow_(h.c.pubNormalize_({...raw,date:'2026',id:'W'+i,doi:'10.1234/'+i},source))));
 const first=h.c.classifyAvailablePublications();assert.equal(first.newsletter.articles,20);assert.equal(first.newsletter.pending,3);
 assert.match(h.mails[0].body,/3 more queued publications/);assert.equal(h.c.retryPendingPublicationNewsletter().articles,3);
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
test('newsletter includes every Yes publication type and member within 2026 onward',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const types=['article','JournalArticle','journal-article',' ARTICLE ','Review; JournalArticle','proceedings-article','conference','preprint','Unknown'];
 const papers=types.map((type,i)=>h.c.pubNormalize_({...raw,id:'t'+i,doi:'10.1234/t'+i,date:i===2?'2027':'2026',type},source));
 papers.push(h.c.pubNormalize_({...raw,id:'inactive',doi:'10.1234/inactive',date:'2026'}, {...source,memberName:'Inactive Person'}));
 papers.push(h.c.pubNormalize_({...raw,id:'old',doi:'10.1234/old',date:'2025'},source));
 papers.push(h.c.pubNormalize_({...raw,id:'no',doi:'10.1234/no',date:'2026'},source));
 const decisions=papers.map((p,i)=>({value:i===papers.length-1?'No':'Yes'}));
 h.c.pubQueueNewsletter_(papers,decisions,{snapshot:true,enrichment:true});
 const rows=h.c.pubNewsletterRows_();assert.equal(rows.length,10);assert.ok(rows.some(r=>r[0]==='doi:10.1234/inactive'));types.forEach((type,i)=>assert.ok(rows.some(r=>r[0]==='doi:10.1234/t'+i)));
 assert.ok(rows.every(r=>JSON.parse(r[10]).year==='2026+'));assert.equal(h.c.pubDeliverNewsletter_().articles,10);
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
 assert.match(html,/&quot;<a href="https:\/\/doi.org\/10.1234\/shared"[^>]*>Zebra satellite study<\/a>&quot;, P\. Gurfil, J\. J\. Wang, <em>Space Journal<\/em>/);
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
test('newsletter includes incomplete author metadata with explicit labels and never repeats updated sent items',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();const triggers=mockContinuations(h);
 const papers=[[],['Pini Gurfil','et al.'],['Pini Gurfil'],['Pini Gurfil','Ada Lovelace']].map((authors,i)=>
  h.c.pubNormalize_({...raw,id:'authors'+i,doi:'10.1234/authors'+i,date:'2026',authors},source));
 papers[2].note='truncated authors';
 h.c.pubQueueNewsletter_(papers,papers.map(()=>({value:'Yes'})),{snapshot:true,enrichment:true});
 const sent=h.c.pubDeliverNewsletter_();assert.equal(sent.articles,4);assert.equal(sent.needsMetadata,3);assert.equal(sent.pending,0);
 assert.equal(h.mails.length,1);assert.match(h.mails[0].body,/Author names not supplied/);
 assert.match(h.mails[0].body,/P\. Gurfil \(full author list not supplied\)/);assert.ok(!h.mails[0].body.includes('et al.'));
 assert.ok(!triggers().some(t=>t.getHandlerFunction()==='retryPendingPublicationNewsletter'));
 papers.forEach(p=>{p.authors=['Pini Gurfil','Ada Lovelace'];p.note='';});
 h.c.pubQueueNewsletter_(papers,papers.map(()=>({value:'Yes'})),{snapshot:true,enrichment:true});
 assert.equal(h.c.pubDeliverNewsletter_().status,'No new articles');assert.equal(h.mails.length,1);
});
test('legacy newsletter entries send with metadata labels and inactive members remain eligible',()=>{
 const h=harness({currentScope:true});h.c.initializePublications();
 const paper=h.c.pubNormalize_({...raw,date:'2026'},source);
 h.c.pubQueueNewsletter_([paper],[{value:'Yes'}],{snapshot:true,enrichment:true});
 const row=h.c.pubNewsletterRows_()[0];row[10]=JSON.stringify({year:'2026',snapshot:true,enrichment:false});h.c.pubWrite_('NewsletterDelivery',[row]);
 assert.equal(h.c.pubDeliverNewsletter_().status,'Sent');assert.equal(h.mails.length,1);assert.match(h.mails[0].body,/Author names not supplied/);
 const second=h.c.pubNormalize_({...raw,id:'pending',doi:'10.1234/pending',date:'2026'},source);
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
test('manual command queues one job and waits for finished collection',()=>{
 const h=manualJobFixture();h.sheets.get('ScanStatus').rows[1][4]='Collecting';
 assert.throws(()=>h.c.startEnrichmentAndClassification(),/Finish collection/);assert.equal(h.manualTriggers().length,0);
 h.sheets.get('ScanStatus').rows[1][4]='Partial';
 assert.equal(h.c.startEnrichmentAndClassification().status,'Queued');assert.equal(h.manualTriggers().length,1);
 assert.equal(h.c.startEnrichmentAndClassification().status,'Already started');assert.equal(h.manualTriggers().length,1);
 assert.equal(h.fetches.length,0);
 assert.equal(h.sheets.get('RunStatus').rows.find(row=>row[0]==='Pipeline phase')[1],'Published');
 assert.throws(()=>h.c.classifyAndPublishPublications(),/Finish enrichment/);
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
 const complete=h.c.pubNormalize_({...raw,id:'done',doi:'10.1234/done',date:'2026'},source);complete.enriched=true;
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
 const second=h.c.pubNormalize_({...raw,id:'next',doi:'10.1234/next',date:'2026'},source);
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
 const h=manualJobFixture(),row=h.c.pubRows_('PublicationData')[0];h.c.pubWrite_('PublicationData',[row,row]);
 assert.throws(()=>h.c.startEnrichmentAndClassification(),/duplicate publication key/);assert.equal(h.manualTriggers().length,0);
 h.c.LockService={getScriptLock:()=>({tryLock:()=>false,releaseLock(){}})};
 assert.throws(()=>h.c.startEnrichmentAndClassification(),e=>e.publicationBusy===true);assert.equal(h.jobStatus(),undefined);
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
