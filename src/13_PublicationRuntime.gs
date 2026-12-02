function pubBook_() {
  const active = SpreadsheetApp.getActiveSpreadsheet();
  if (active && active.getId() === ASRI_PUB.SOURCE_ID) throw new Error('Bind publication runtime to output workbook, never the sources workbook');
  return active && active.getId() === ASRI_PUB.OUTPUT_ID ? active : SpreadsheetApp.openById(ASRI_PUB.OUTPUT_ID);
}
// Historical archives and delivery checkpoints share the dedicated log workbook.
function pubStorageBook_(name) {
  return ['ScanStatusHistory','NewsletterDelivery'].includes(name) ? SpreadsheetApp.openById(ASRI_LOG.WORKBOOK_ID) : pubBook_();
}
function pubSheet_(name) {
  const sheet = pubStorageBook_(name).getSheetByName(name), headers = ASRI_PUB.HEADERS[name];
  if (!sheet || !headers) throw new Error('Run initializePublications first: ' + name);
  const actual = sheet.getRange(1,1,1,headers.length).getValues()[0];
  if (actual.some((v,i) => v !== headers[i])) throw new Error('Unexpected publication headers: ' + name);
  return sheet;
}
function pubRows_(name) {
  const sheet = pubSheet_(name);
  const lastRow = sheet.getLastRow();
  return lastRow < 2 ? [] : sheet.getRange(2,1,lastRow-1,ASRI_PUB.HEADERS[name].length).getValues();
}
function pubWrite_(name, rows, manualReviews) {
  const sheet = pubSheet_(name), width = ASRI_PUB.HEADERS[name].length, old = sheet.getLastRow()-1;
  if (rows.some(r => r.length !== width || r.some(v => String(v == null ? '' : v).length > 49000))) throw new Error('Sheet cell limit exceeded in ' + name + '; no silent truncation');
  if (['PublicationData','Publications'].includes(name)) {
    const dois = new Set(), column = name === 'PublicationData' ? 8 : 6;
    rows.forEach(row => {const doi=pubDoi_(asriUnliteral_(row[column]));if (doi && dois.has(doi)) throw new Error('Duplicate normalized DOI in ' + name);if (doi) dois.add(doi);});
  }
  if (name === 'Publications') {
    manualReviews = manualReviews || pubManualReviews_(rows.map(r => ({key:pubDoi_(r[6]) ? 'doi:' + pubDoi_(r[6]) : '',doi:r[6],title:r[1],provenance:[]})));
    if (manualReviews.notes.length !== rows.length) throw new Error('Manual review alignment mismatch');
  }
  if (rows.length + 1 > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(), rows.length + 1 - sheet.getMaxRows());
  // Persist immutable full lists before any referencing publication row/checkpoint.
  if (['PublicationData','Publications','NewsletterDelivery'].includes(name)) pubPersistAuthorsOverflow_();
  // Raw text writes avoid formula execution; dates preserve source precision as text.
  if (rows.length) {
    sheet.getRange(2,1,rows.length,width).setNumberFormat('@').setValues(rows.map(r => r.map((value,index) =>
      name === 'ScanStatus' && index === 8 && value !== '' ? asriTimestampDate_(value) : asriLiteral_(value))));
    // Native dates retain milliseconds for the 60-second retry delay while displaying local minutes.
    if (name === 'ScanStatus') sheet.getRange(2,9,rows.length,1).setNumberFormat('dd/MM/yy HH:mm');
  }
  if (old > rows.length) sheet.getRange(rows.length+2,1,old-rows.length,width).clearContent();
  if (name === 'Publications' && manualReviews.enabled) {
    if (rows.length) sheet.getRange(2,10,rows.length,1).setValues(manualReviews.notes.map(note => [asriLiteral_(note)]));
    if (old > rows.length) sheet.getRange(rows.length+2,10,old-rows.length,1).setValues(Array.from({length:old-rows.length},() => ['']));
  }
}
function pubCatalog_() {
  const catalog = SpreadsheetApp.openById(ASRI_PUB.SOURCE_ID);
  const membersSheet = catalog.getSheetByName('Members'), sourcesSheet = catalog.getSheetByName('Sources');
  if (!membersSheet || !sourcesSheet) throw new Error('Source catalog missing Members/Sources');
  if (membersSheet.getRange(1,1,1,2).getValues()[0].join('|') !== 'Member ID|Name') throw new Error('Member catalog headers changed');
  const header = sourcesSheet.getRange(1,1,1,9).getValues()[0];
  if (header.slice(0,7).join('|') !== 'Enabled|Source ID|Name|Type|URL|Member ID|Platform') throw new Error('Source catalog headers changed');
  const members = new Map(membersSheet.getRange(2,1,membersSheet.getLastRow()-1,2).getValues().map(r => [r[0],r[1]]));
  const seen = new Set();
  // Founder requested every member/link. Original scaffold Enabled flags stay unchanged and do not filter this full import.
  const sources = (sourcesSheet.getLastRow() < 2 ? [] : sourcesSheet.getRange(2,1,sourcesSheet.getLastRow()-1,9).getValues()).filter(r => r[1]).map(r => {
    if (seen.has(r[1])) throw new Error('Duplicate catalog source ID'); seen.add(r[1]);
    if (!members.has(r[5])) throw new Error('Source member missing: ' + r[1]);
    return {id:r[1], memberId:r[5], memberName:members.get(r[5]), platform:r[6], url:asriUrl_(r[4])};
  });
  // Crossref has no researcher profile URLs. Derive stable searches from stored member IDs.
  members.forEach((name, memberId) => {
    if (sources.some(s => s.id === memberId + '-crossref-01')) return;
    const id = memberId + '-crossref-01';
    if (seen.has(id)) throw new Error('Crossref source ID collision: ' + id);
    seen.add(id);
    sources.push({id,memberId,memberName:name,platform:'Crossref',url:pubCrossrefSearchUrl_(name)});
  });
  members.forEach((name,memberId) => {
    const identity = pubMemberIdentity_(memberId);
    if (!(identity.aliases && identity.aliases.length || identity.orcid)) return;
    const id = memberId + '-crossref-identity-01';
    if (seen.has(id)) throw new Error('Identity search source ID collision');
    seen.add(id);
    sources.push({id,memberId,memberName:name,platform:'Crossref',identityQuery:true,
      url:identity.orcid ? 'https://api.crossref.org/works?filter=orcid:' + identity.orcid + '&rows=100&mailto=asri-recipient-1%40example.invalid'
        : pubCrossrefSearchUrl_(identity.aliases.join(' / '))});
  });
  // A verified ORCID adds the researcher's public works list, which Scopus and Crossref also feed.
  members.forEach((name,memberId) => {
    const identity = pubMemberIdentity_(memberId);
    if (!identity.orcid) return;
    const id = memberId + '-orcid-01';
    if (seen.has(id)) throw new Error('ORCID source ID collision: ' + id);
    seen.add(id);
    sources.push({id,memberId,memberName:name,platform:'ORCID',url:pubOrcidUrl_(identity.orcid)});
  });
  return sources;
}
function pubState_(key, value, note) {
  const rows = pubRows_('RunStatus'), index = rows.findIndex(r => r[0] === key);
  const row = [key,value,note || ''];
  if (row.some(v => String(v == null ? '' : v).length > 49000)) throw new Error('Sheet cell limit exceeded in RunStatus; no silent truncation');
  const literal = row.map(asriLiteral_), sheet = pubSheet_('RunStatus');
  // A status update must not replay an old copy of another task's checkpoint.
  if (index < 0) sheet.appendRow(literal);
  else sheet.getRange(index+2,2,1,2).setNumberFormat('@').setValues([literal.slice(1)]);
}
function pubOperationLock_(waitMs, phase) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(waitMs)) {
    const error = new Error('Asri publication operation active; retry after this invocation');
    error.publicationBusy = true;
    throw error;
  }
  if (pubStopRequested_()) { lock.releaseLock(); throw pubStopError_(); }
  try { pubStartActivity_(phase || (pubLogContext_ && pubLogContext_.phase) || 'Maintenance'); }
  catch (error) {
    try { pubFinishActivity_(); } catch (_) { /* The scheduled check can retry cleanup. */ }
    lock.releaseLock(); throw error;
  }
  return {releaseLock:() => {
    try { pubFinishActivity_(); pubRecordTaskStop_(); }
    catch (error) { console.error('ASRI activity cleanup failure: ' + pubLogText_(error.message)); }
    finally { lock.releaseLock(); }
  }};
}
function cleanPublicationNames() { return pubLoggedRun_('cleanPublicationNames','Formatting',pubCleanPublicationNames_); }
function pubCleanPublicationNames_() {
  const lock = pubOperationLock_(30000,'Formatting');
  try {
    const sheet = pubSheet_('PublicationData'), count = sheet.getLastRow()-1;
    if (!count) return {publications:0,updatedCells:0};
    pubProgress_('Formatting','PublicationData!2:' + (count+1),'Cleaning member and author names',true);
    // Read and validate both name columns before writing. Other fields/cursors stay untouched.
    let updatedCells = 0;
    const columns = [3,7].map(column => {
      const range = sheet.getRange(2,column,count,1), current = range.getValues();
      const values = current.map(row => {
        const text = asriUnliteral_(row[0]);
        if (column === 7 && pubOverflowReference_(text)) return [row[0]];
        const names = pubNamesFromCell_(text), clean = pubNameCell_(names);
        if (JSON.stringify(pubNamesFromCell_(clean)) !== JSON.stringify(names)) throw new Error('Name list contains embedded line breaks; refusing a lossy conversion');
        if (clean.length > 49000) throw new Error('Name cell exceeds Sheets limit');
        if (clean !== text) updatedCells++;
        return [asriLiteral_(clean)];
      });
      return {range,values};
    });
    columns.forEach(({range,values}) => range.setNumberFormat('@').setValues(values));
    pubState_('Name formatting','Plain text',count + ' publication rows; member names and authors use one name per line');
    return {publications:count,updatedCells};
  } finally { lock.releaseLock(); }
}
function initializePublications() { return pubLoggedRun_('initializePublications','Initialization',pubInitializePublications_); }
function pubInitializePublications_() {
  const lock = pubOperationLock_(1000);
  try {
    const book = pubBook_();
    Object.keys(ASRI_PUB.HEADERS).forEach(name => { const s = pubStorageBook_(name).getSheetByName(name); if (s && s.getLastRow()) pubSheet_(name); });
    Object.keys(ASRI_PUB.HEADERS).forEach(name => {
      const storage = pubStorageBook_(name), sheet = storage.getSheetByName(name) || storage.insertSheet(name), headers = ASRI_PUB.HEADERS[name];
      if (!sheet.getLastRow()) {
        sheet.getRange(1,1,1,headers.length).setValues([headers]);
        sheet.setFrozenRows(1);
        sheet.getRange(1,1,1,headers.length).setFontWeight('bold').setBackground('#e8edf3').setWrap(true);
        sheet.setColumnWidths(1,headers.length,180);
        if (name === 'Publications') { sheet.setColumnWidth(1,280); sheet.setColumnWidth(2,450); sheet.setColumnWidth(5,450); }
      }
    });
    if (!pubActivityContext_) pubStartActivity_('Initialization');
    const old = new Map(pubRows_('ScanStatus').map(r => [r[0],r]));
    pubWrite_('ScanStatus',pubCatalog_().map(s => {
      const r = old.get(s.id);
      return r && r[1] === s.memberId && r[2] === s.platform && r[3] === s.url ? r : [s.id,s.memberId,s.platform,s.url,'Pending','',0,0,'',''];
    }));
    if (!old.size) pubState_('Collection query scope',pubScopeLabel_(),'Initial collection uses the current date query scope');
    pubState_('Version',ASRI_PUB.VERSION,'Publication runtime; source workbook is read-only');
    pubState_('Source workbook','https://docs.google.com/spreadsheets/d/' + ASRI_PUB.SOURCE_ID + '/edit','All members; all mapped profile URLs plus a Crossref search per member; active publication year ' + pubScopeLabel_());
    pubRecordScope_();
    pubState_('Pipeline phase','Collection','Collect in-scope publications, then classify stored metadata; enrichment follows the active policy');
    return {sources:pubRows_('ScanStatus').length,output:book.getId()};
  } finally { lock.releaseLock(); }
}
function continuePublicationCollection() { return pubLoggedRun_('continuePublicationCollection','Collection',pubContinuePublicationCollection_); }
function pubRateLimitedRow_(row) { return /\bHTTP 429$/.test(asriUnliteral_(row[9])); }
function pubProviderWait_(platform, states, now) {
  return states.reduce((wait,row) => {
    if (row[2] !== platform || row[4] !== 'Retry' || !pubRateLimitedRow_(row)) return wait;
    // Persist cooldown in the existing attempt count and precise last-attempt timestamp.
    const delay = Math.min(86400000,60000 * Math.pow(2,Math.min(11,Math.max(0,Number(row[7])-1))));
    return Math.max(wait,new Date(row[8]).getTime() + delay - now);
  },Math.max(0,pubProviderDeadline_(platform)-now));
}
function pubCollectionWait_(row, states, now) {
  const retry = row[4] === 'Retry' ? Math.max(0,new Date(row[8]).getTime() + 60000 - now) : 0;
  return Math.max(retry,pubProviderWait_(row[2],states,now));
}
// Call under the publication lock. Recover only the old terminal rate-limit policy.
function pubRequeueRateLimitedSources_() {
  const phase = pubPipelineState_();
  if (phase && phase[1] === 'Error') return 0;
  const rows = pubRows_('ScanStatus'); let recovered = 0;
  rows.forEach(row => { if (row[4] === 'Error' && pubRateLimitedRow_(row)) { row[4] = 'Retry'; recovered++; } });
  if (recovered) {
    pubWrite_('ScanStatus',rows);
    pubState_('Pipeline phase','Collection',recovered + ' throttled sources requeued; saved cursors, counts and publications retained');
    pubDebug_('INFO','RateLimitedSourcesRequeued',null,{sources:recovered});
  }
  return recovered;
}
// A wider date query cannot reuse cursors or terminal coverage from the old exact-year scan.
// Call only while holding the publication write lock; archive checkpoints before requeuing.
function pubRefreshCollectionScope_() {
  const scope = pubScopeLabel_(), state = pubRows_('RunStatus').find(row => row[0] === 'Collection query scope');
  if (state && state[1] === scope) return false;
  const rows = pubRows_('ScanStatus');
  if (rows.some(row => row[4] !== 'Pending' || row[5])) {
    const headers = ASRI_PUB.HEADERS.ScanStatusHistory;
    const book = pubStorageBook_('ScanStatusHistory'), archive = book.getSheetByName('ScanStatusHistory') || book.insertSheet('ScanStatusHistory');
    if (!archive.getLastRow()) archive.getRange(1,1,1,headers.length).setValues([headers]);
    if (archive.getRange(1,1,1,headers.length).getValues()[0].join('|') !== headers.join('|')) throw new Error('Unexpected ScanStatusHistory headers');
    const previous = state ? state[1] : '2026 (previous exact-year policy)', now = formatAsriTimestamp();
    archive.getRange(archive.getLastRow()+1,1,rows.length,headers.length).setNumberFormat('@')
      .setValues(rows.map(row => [previous,now,row[0],JSON.stringify(row)]));
    SpreadsheetApp.flush();
    pubWrite_('ScanStatus',rows.map(row => [row[0],row[1],row[2],row[3],'Pending','',0,0,'','Date scope broadened to ' + scope + '; previous checkpoint retained in ScanStatusHistory']));
    pubState_('Pipeline phase','Collection','Date queries changed; collect again before enrichment and classification');
  }
  pubState_('Collection query scope',scope,'Cursors and terminal source coverage belong to this query scope');
  return true;
}
function pubContinuePublicationCollection_() {
  const lock = pubOperationLock_(1000);
  const started = Date.now();
  try {
    pubRefreshCollectionScope_();
    pubRequeueRateLimitedSources_();
    const sources = pubCatalog_(), states = pubRows_('ScanStatus'), byId = new Map(states.map((r,i) => [r[0],i]));
    if (states.length !== sources.length || sources.some(s => !byId.has(s.id))) throw new Error('Catalog changed; run initializePublications to reconcile');
    let publications = pubRows_('PublicationData').map(pubFromRow_), pages = 0, publicationWriteDone = false;
    for (const source of sources) {
      const index = byId.get(source.id), row = states[index];
      if (row[1] !== source.memberId || row[2] !== source.platform || row[3] !== source.url) throw new Error('Catalog changed; run initializePublications');
      if (['Complete','Blocked','Error','Partial'].includes(row[4])) continue;
      if (pubCollectionWait_(row,states,Date.now()) > 0) continue;
      pubCheckTaskStop_();
      while (Date.now() - started < ASRI_PUB.BUDGET_MS - 20000) {
        pubCheckTaskStop_();
        pubProgress_('Collection','ScanStatus!' + (index+2),source.id + ' · ' + source.memberName + ' · ' + source.platform + '; cursor: ' + (asriUnliteral_(row[5]) || 'First page'),true);
        let page, incoming, oversized = [];
        try {
          page = pubAcquirePage_(source,asriUnliteral_(row[5]));
          incoming = page.items.filter(p => pubInScope_(p) && pubMemberPublicationAllowed_(source.memberId,p)).map(p => pubNormalize_(p,source));
          incoming = incoming.filter(p => {
            const fields = pubToRow_(p).map((value,index) => ({field:ASRI_PUB.HEADERS.PublicationData[index],characters:String(value == null ? '' : value).length})).filter(field => field.characters > 49000);
            if (!fields.length) return true;
            oversized.push({doi:p.doi || p.key,fields}); return false;
          });
        }
        catch (error) {
          if (error.publicationStopped) throw error;
          row[7] = Number(row[7]) + 1; row[8] = new Date(); row[9] = error.message;
          row[4] = error.blocked ? 'Blocked' : error.deferred || pubRateLimitedRow_(row) || error.retryable && row[7] < 3 ? 'Retry' : 'Error';
          pubWrite_('ScanStatus',states);
          pubDebug_('WARN','SourceFailed',source,{status:row[4],cursor:asriUnliteral_(row[5]),attempts:row[7],message:error.message});
          break;
        }
        // Persist data before cursor. If interrupted, replaying the page only merges records.
        // The first page still canonicalizes saved history; later empty pages need no full-sheet rewrite.
        if (incoming.length || !publicationWriteDone) {
          publications = pubUpsert_(publications,incoming);
          pubWrite_('PublicationData',publications.map(pubToRow_));
          publicationWriteDone = true;
        }
        if (oversized.length) {
          row[4] = 'Blocked'; row[7] = Number(row[7]) + 1; row[8] = new Date();
          row[9] = 'Workbook cell capacity requires founder storage decision; ' + incoming.length + ' valid records saved; ' + JSON.stringify(oversized) + '; cursor and completed count retained for safe replay';
          pubWrite_('ScanStatus',states); pages++;
          pubDebug_('WARN','OversizedPublicationHeld',source,{cursor:asriUnliteral_(row[5]),saved:incoming.length,oversized,storedPublications:publications.length});
          break;
        }
        const previous = String(row[5]); row[5] = page.next || '';
        if (row[5] && row[5] === previous) throw new Error('Repeated publication cursor; stopping safely');
        row[4] = page.partial ? 'Partial' : page.complete ? 'Complete' : 'Collecting';
        row[6] = Number(row[6]) + incoming.length; row[7] = 0; row[8] = new Date(); row[9] = page.detail;
        pubWrite_('ScanStatus',states); pages++;
        pubProgress_('Collection','ScanStatus!' + (index+2),source.id + ' · ' + source.memberName + ' · ' + source.platform + '; page saved; ' + incoming.length + ' publications',true);
        pubDebug_(page.partial ? 'WARN' : 'INFO','PagePersisted',source,{status:row[4],previousCursor:asriUnliteral_(previous),nextCursor:row[5],items:incoming.length,storedPublications:publications.length,detail:page.detail || ''});
        if (row[4] !== 'Collecting') break;
        Utilities.sleep(source.platform === 'Semantic Scholar' ? 1100 : 250);
      }
      if (Date.now() - started >= ASRI_PUB.BUDGET_MS - 20000) break;
    }
    const unfinished = states.filter(r => ['Pending','Collecting','Retry'].includes(r[4])), pending = unfinished.length;
    const nextDelayMs = pending ? Math.max(60000,Math.min(...unfinished.map(row => pubCollectionWait_(row,states,Date.now())))) : 60000;
    const incomplete = states.filter(r => ['Blocked','Error','Partial'].includes(r[4])).length;
    pubRecordScope_();
    pubState_('Pipeline phase',pending ? 'Collection' : pubAfterCollectionPhase_(),pending + ' unfinished sources; ' + incomplete + ' sources with incomplete coverage');
    pubState_('Collection coverage',incomplete || pending ? 'Partial' : 'Complete','Status refers to catalog/provider coverage, never universal bibliographic completeness');
    pubState_('Stored publications',publications.length,'DOI unique across members; DOI-less items retained');
    pubState_('Last collection',formatAsriTimestamp(),pages + ' pages persisted this invocation');
    return {pages,publications:publications.length,pending,incomplete,nextDelayMs};
  } finally { lock.releaseLock(); }
}
function enrichPublicationMetadata() { return pubLoggedRun_('enrichPublicationMetadata','Enrichment',pubEnrichPublicationMetadata_); }
function pubEnrichPublicationMetadata_(manual = false, standalone = false) {
  const lock = pubOperationLock_(1000);
  const started = Date.now();
  let publications, processed = 0;
  try {
    if (!ASRI_PUB.ENRICHMENT_ENABLED && !manual) {
      pubRecordScope_();
      return {processed:0,pending:false,disabled:true};
    }
    if (!manual && pubRows_('ScanStatus').some(r => ['Pending','Collecting','Retry'].includes(r[4]))) throw new Error('Finish collection attempts before enrichment/classification');
    publications = pubRows_('PublicationData').map(pubFromRow_);
    for (let i=0;i<publications.length;i++) {
      const p = publications[i]; if (!pubInScope_(p) || !pubHasVerifiedAssociation_(p) || p.enriched) continue;
      pubCheckTaskStop_();
      if (Date.now()-started >= ASRI_PUB.BUDGET_MS-15000) break;
      pubProgress_('Enrichment','PublicationData!' + (i+2),p.doi || p.key,true);
      if (p.doi && p.abstract && p.authors.length && p.venue && p.type !== 'Unknown' && p.date.length >= 7 && !/truncated|unavailable|abbreviated/.test(p.note)) { p.enriched = true; processed++; continue; }
      if (p.doi) {
        const metadataProvider = /^10\.48550\/arxiv\.\d{4}\.\d{4,5}$/i.test(p.doi) ? 'arXiv' : 'Crossref';
        const wait = Math.max(0,pubProviderDeadline_(metadataProvider)-Date.now());
        if (wait) { pubWrite_('PublicationData',publications.map(pubToRow_)); return {processed,pending:true,nextDelayMs:wait}; }
        try {
          if (metadataProvider === 'arXiv') { pubArxivMetadata_(p); p.enriched = true; }
          else publications[i] = pubCrossref_(p);
        }
        catch (error) {
          if (error.publicationStopped) throw error;
          pubDebug_('WARN','EnrichmentFailed',{doi:p.doi,platform:metadataProvider},{message:error.message,retryable:!!error.retryable});
          p.note = pubUnique_([p.note,metadataProvider + ': ' + error.message]).join('; ');
          if (error.retryable) {
            const retryPattern = new RegExp(metadataProvider + ' retry attempts: (\\d+)'), match = p.note.match(retryPattern), attempts = (match ? Number(match[1]) : 0) + 1;
            p.note = p.note.replace(new RegExp('(?:; )?' + metadataProvider + ' retry attempts: \\d+'), '') + '; ' + metadataProvider + ' retry attempts: ' + attempts;
            if (error.deferred || /HTTP 429$/.test(error.message) || attempts < 3) { pubWrite_('PublicationData',publications.map(pubToRow_)); pubState_(standalone ? 'Enrichment stage' : manual ? ASRI_MANUAL_JOB : 'Pipeline phase','Enrichment','Provider unavailable; continue later'); return {processed,pending:true,nextDelayMs:Math.max(60000,pubProviderDeadline_(metadataProvider)-Date.now())}; }
          }
          p.enriched = true;
        }
        Utilities.sleep(300);
      } else {
        const repository = p.provenance.find(s => s.platform === 'Google Scholar' && /^\d{4}\.\d{4,5}$/.test(s.arxivId || ''));
        if (repository || PropertiesService.getScriptProperties().getProperty('SERPAPI_API_KEY') && p.provenance.some(s => s.platform === 'Google Scholar')) {
          const wait = Math.max(0,pubProviderDeadline_(repository ? 'arXiv' : 'Google Scholar')-Date.now());
          if (wait) { pubWrite_('PublicationData',publications.map(pubToRow_)); return {processed,pending:true,nextDelayMs:wait}; }
          try { if (repository) pubArxivMetadata_(p,'https://arxiv.org/abs/' + repository.arxivId); else pubSerpScholarMetadata_(p); }
          catch (error) {
            if (error.publicationStopped) throw error;
            pubDebug_('WARN','EnrichmentFailed',{doi:p.key,platform:'Google Scholar'},{message:error.message,retryable:!!error.retryable});
            if (error.retryable) {
              const match = p.note.match(/Scholar retry attempts: (\d+)/), attempts = (match ? Number(match[1]) : 0) + 1;
              p.note = p.note.replace(/(?:; )?Scholar retry attempts: \d+/, '') + '; Scholar retry attempts: ' + attempts;
              if (error.deferred || /HTTP 429$/.test(error.message) || attempts < 3) {
                pubDeferProvider_('Google Scholar',60000); pubWrite_('PublicationData',publications.map(pubToRow_));
                return {processed,pending:true,nextDelayMs:Math.max(60000,pubProviderDeadline_('Google Scholar')-Date.now(),pubProviderDeadline_('arXiv')-Date.now())};
              }
            }
            p.note = pubUnique_([p.note,'Scholar: ' + error.message]).join('; ');
          }
        }
        p.enriched = true; p.note = pubUnique_([p.note,'No DOI supplied; no fuzzy DOI assigned']).join('; ');
      }
      processed++;
      if (processed % 20 === 0) pubWrite_('PublicationData',publications.map(pubToRow_));
    }
    pubWrite_('PublicationData',publications.map(pubToRow_));
    const pending = pubPendingEnrichment_(publications,manual) > 0;
    pubState_(standalone ? 'Enrichment stage' : manual ? ASRI_MANUAL_JOB : 'Pipeline phase',pending ? 'Enrichment' : standalone ? 'Completed' : manual ? 'Classification' : 'Ready to classify','Missing abstracts/authors remain explicit in stored metadata');
    return {processed,pending};
  } catch (error) {
    // Preserve metadata already fetched before stopping between saved records.
    if (error.publicationStopped && publications) pubWrite_('PublicationData',publications.map(pubToRow_));
    throw error;
  } finally { lock.releaseLock(); }
}
// Manual snapshots use already stored metadata and never advance the scrape/enrichment phase.
function classifyAvailablePublications() { return pubLoggedRun_('classifyAvailablePublications','Classification',() => pubClassifyAndPublishPublications_(false)); }
function classifyAndPublishPublications() { return pubLoggedRun_('classifyAndPublishPublications','Classification',() => pubClassifyAndPublishPublications_(true)); }
function pubClassifyAndPublishPublications_(requireComplete = true, manual = false) {
  const lock = pubOperationLock_(requireComplete ? 1000 : 30000);
  try {
    const states = pubRows_('ScanStatus'), pendingSources = states.filter(r => ['Pending','Collecting','Retry'].includes(r[4])).length;
    if (requireComplete && pendingSources && !manual) throw new Error('Finish collection attempts before classification');
    const final = requireComplete && !pendingSources;
    const stored = pubRows_('PublicationData').map(pubFromRow_);
    const keys = new Set(); stored.forEach(p => { if (keys.has(p.key)) throw new Error('Duplicate publication key'); keys.add(p.key); });
    const publications = pubUpsert_([],stored).filter(p => pubInScope_(p) && pubHasVerifiedAssociation_(p));
    const manualReviews = pubManualReviews_(publications);
    const pendingEnrichment = pubPendingEnrichment_(publications,manual || pubManualJobActive_());
    if (requireComplete && pendingEnrichment) throw new Error('Finish enrichment before classification');
    const rowByKey = new Map(stored.map((publication,index) => [publication.key,index+2]));
    const decisions = publications.map((publication,index) => {
      pubCheckTaskStop_();
      pubProgress_('Classification','PublicationData!' + rowByKey.get(publication.key),publication.doi || publication.key,index === 0 || index === publications.length-1);
      return pubSpaceDecision_(publication,manualReviews.notes[index]);
    }), now = formatAsriTimestamp();
    pubWrite_('Classification',publications.map((p,i) => [p.key,decisions[i].value,decisions[i].evidence,decisions[i].version,now]));
    // Preserve stored name separators: adding spaces can push a valid full list beyond the cell limit.
    pubWrite_('Publications',publications.map((p,i) => [pubNameCell_(p.members),p.title,p.link,p.date,pubAuthorsCell_(p),p.venue,p.doi,p.type,decisions[i].value]),manualReviews);
    const incomplete = states.filter(r => r[4] !== 'Complete').length, spaceRelated = decisions.filter(d => d.value === 'Yes').length;
    pubRecordScope_();
    pubState_('Deferred publications',stored.length - publications.length,'Stored history outside active publication year or with contradicted member identity; excluded from Publications and Classification');
    pubState_('Classification status',final ? 'Final' : 'Snapshot',pendingSources + ' unfinished sources; ' + pendingEnrichment + ' publications awaiting enrichment; ' + incomplete + ' sources with incomplete coverage');
    pubState_('Last classification',now,publications.length + ' publications; ' + spaceRelated + ' space related; title/abstract rules');
    // Both manual snapshots and final classification report newly relevant articles.
    pubCheckTaskStop_();
    pubQueueNewsletter_(publications,decisions,{incomplete,snapshot:!final,pendingSources,pendingEnrichment,
      enrichment:ASRI_PUB.ENRICHMENT_ENABLED || manual || pubManualJobActive_()});
    if (final) {
      pubState_('Pipeline phase','Published',incomplete ? 'Collected results classified; ' + incomplete + ' catalog sources have incomplete coverage' : 'Catalog scan completed and collected publications classified');
      pubState_('Published at',now,publications.length + ' publications; ' + spaceRelated + ' space related');
    }
    if (manual) pubState_(ASRI_MANUAL_JOB,'Completed',publications.length + ' existing publications classified at ' + now + (final ? '' : '; collection remains incomplete'));
    const newsletter = pubDeliverNewsletter_();
    return {publications:publications.length,spaceRelated,incomplete,pendingSources,pendingEnrichment,snapshot:!final,newsletter};
  } finally { lock.releaseLock(); }
}
function retryIncompleteSources() { return pubLoggedRun_('retryIncompleteSources','Recovery',pubRetryIncompleteSources_); }
function pubRetryIncompleteSources_() {
  const lock = pubOperationLock_(1000,'Recovery');
  try {
    const rows = pubRows_('ScanStatus'); rows.forEach(r => { if (['Blocked','Error','Partial'].includes(r[4])) { r[4]='Pending';r[7]=0; } });
    pubWrite_('ScanStatus',rows); pubState_('Pipeline phase','Collection','Retry incomplete sources; previously stored publications retained');
  } finally { lock.releaseLock(); }
}
// One-shot continuation triggers keep the initial import within Apps Script's execution limit.
// They stop when the pipeline publishes or fails; this is not a permanent daily schedule.
function resumePublicationPipeline() { return pubLoggedRun_('resumePublicationPipeline','Recovery',pubResumePublicationPipeline_); }
function pubResumePublicationPipeline_() {
  const lock = pubOperationLock_(1000);
  try {
    const previous = pubPipelineState_();
    if (!previous || previous[1] !== 'Error') throw new Error('Recovery requires Pipeline phase = Error; use the current pipeline step otherwise');
    const states = pubRows_('ScanStatus');
    if (!states.length || states.some(r => !['Pending','Collecting','Retry','Complete','Blocked','Error','Partial'].includes(r[4]))) {
      throw new Error('Missing or invalid source scan state; inspect ScanStatus before recovery');
    }
    // Validate stored rows before clearing Error. Names may be plain text or legacy JSON arrays.
    const publications = pubRows_('PublicationData').map(pubFromRow_), keys = new Set();
    publications.forEach(p => { if (!p.key || keys.has(p.key)) throw new Error('Missing or duplicate publication key'); keys.add(p.key); });
    const pendingSources = states.filter(r => ['Pending','Collecting','Retry'].includes(r[4])).length;
    const pendingEnrichment = pubPendingEnrichment_(publications);
    const phase = pendingSources ? 'Collection' : pendingEnrichment ? 'Enrichment' : 'Ready to classify';
    pubState_('Recovery',formatAsriTimestamp(),'Previous error: ' + previous[2]);
    pubState_('Pipeline phase',phase,'Resumed from saved data; ' + pendingSources + ' unfinished sources; ' + pendingEnrichment + ' publications awaiting enrichment');
    pubDebug_('INFO','PipelineResumed',null,{phase,publications:publications.length,pendingSources,pendingEnrichment});
  } finally { lock.releaseLock(); }
  // Phase operations acquire their own lock. Existing cursors and enrichment markers are preserved.
  return runPublicationPipeline();
}
// Kept for existing editor bookmarks; apply the current policy, never the superseded pause.
function focusOn2026Publications() { return applyPublicationPolicy(); }
function applyPublicationPolicy() {
  return pubLoggedRun_('applyPublicationPolicy','Scope change',() => {
    const lock = pubOperationLock_(30000);
    try {
      const publications = pubRows_('PublicationData').map(pubFromRow_), keys = new Set();
      publications.forEach(p => { if (!p.key || keys.has(p.key)) throw new Error('Missing or duplicate publication key'); keys.add(p.key); });
      const pendingSources = pubRows_('ScanStatus').filter(r => ['Pending','Collecting','Retry'].includes(r[4])).length;
      const pendingEnrichment = pubPendingEnrichment_(publications);
      const phase = pendingSources ? 'Collection' : pendingEnrichment ? 'Enrichment' : 'Ready to classify';
      pubRecordScope_();
      pubState_('Version',ASRI_PUB.VERSION,'Automatic enrichment follows scraping; minimum publication year ' + pubScopeLabel_());
      pubState_('Pipeline phase',phase,'Saved publications, completion markers and source progress retained');
      return {scope:pubScopeLabel_(),enrichment:ASRI_PUB.ENRICHMENT_ENABLED ? 'Enabled' : 'Disabled',phase,pendingSources,pendingEnrichment};
    } finally { lock.releaseLock(); }
  });
}
function startPublicationPipeline() {
  if (pubSelectedTask_()) return startFullPublicationPipeline();
  pubResumeTasks_();
  pubClearContinuations_();
  return runPublicationPipeline();
}
function pubClearContinuations_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === 'runPublicationPipeline').forEach(t => ScriptApp.deleteTrigger(t));
}
function runPublicationPipeline() {
  const selected = pubSelectedTask_();
  if (selected) return selected.mode === 'Pipeline' ? runSelectedPublicationTask() : {status:'Paused',message:'A separate stage was selected; full pipeline remains paused.'};
  return pubLoggedRun_('runPublicationPipeline','Pipeline',pubRunPublicationPipeline_);
}
function pubScheduleContinuation_(phase, delayMs = 60000) {
  const selected = pubSelectedTask_();
  if (selected) { if (selected.mode === 'Pipeline') pubScheduleSelectedContinuation_(selected.id,delayMs); return; }
  if (pubStopRequested_()) return;
  ScriptApp.newTrigger('runPublicationPipeline').timeBased().after(delayMs).create();
  if (pubStopRequested_()) { pubClearContinuations_(); return; }
  pubDebug_('INFO','ContinuationScheduled',null,{phase,delayMs});
}
function pubRunPublicationPipeline_() {
  pubClearContinuations_();
  let phase = 'Collection';
  try {
    if (!pubBook_().getSheetByName('RunStatus')) initializePublications();
    if (pubManualJobActive_()) {
      const lock = pubOperationLock_(1000,'Recovery');
      try { pubScheduleManualContinuation_(); }
      finally { lock.releaseLock(); }
      pubScheduleContinuation_('Waiting for saved-data job');
      return {status:'Queued',manualJob:true,message:'Waiting for the saved-data job. Its continuation is restored; the full pipeline continues automatically afterward. No sources were scanned in this invocation.'};
    }
    const previous = pubPipelineState_();
    phase = previous && previous[1] || 'Collection';
    const scopeLock = pubOperationLock_(1000,'Policy');
    try { pubRefreshCollectionScope_(); pubRequeueRateLimitedSources_(); } finally { scopeLock.releaseLock(); }
    pubReconcileCrossrefSources_();
    const current = pubPipelineState_();
    phase = current && current[1] || phase;
    let result;
    if (['Published','Ready to classify'].includes(phase) && pubPendingEnrichment_(pubRows_('PublicationData').map(pubFromRow_))) {
      const lock = pubOperationLock_(1000,'Policy');
      try { phase = 'Enrichment'; pubState_('Pipeline phase',phase,'Enrichment must finish before final classification'); pubRecordScope_(); }
      finally { lock.releaseLock(); }
    }
    if (phase === 'Published') return {phase,newsletter:retryPendingPublicationNewsletter()};
    if (phase === 'Collection') result = continuePublicationCollection();
    else if (phase === 'Enrichment') {
      if (ASRI_PUB.ENRICHMENT_ENABLED) result = enrichPublicationMetadata();
      else {
        pubState_('Pipeline phase','Ready to classify','Metadata enrichment disabled by founder');
        result = classifyAndPublishPublications();
      }
    }
    else if (phase === 'Ready to classify') result = classifyAndPublishPublications();
    else throw new Error('Pipeline stopped at ' + phase + '; inspect RunStatus and resume the relevant step');
    pubCheckTaskStop_();
    phase = pubPipelineState_()[1];
    if (phase !== 'Published') pubScheduleContinuation_(phase,result.nextDelayMs || 60000);
    return {phase,result};
  } catch (error) {
    if (error.publicationStopped) throw error;
    // A manual snapshot can hold the write lock when a continuation starts. Resume without marking a scrape failure.
    if (error.publicationBusy) {
      pubScheduleContinuation_(phase);
      return {phase,busy:true};
    }
    pubState_('Pipeline phase','Error',error.message); pubClearContinuations_(); throw error;
  }
}

// Migrate presentation only under the same write lock used by collection and classification.
function localizePublicationTimestamps() {
  const lock = pubOperationLock_(30000,'Formatting');
  try {
    const output = pubBook_(), logs = SpreadsheetApp.openById(ASRI_LOG.WORKBOOK_ID), updates = [];
    let updatedCells = 0;
    function plan(sheet, column, convert, numberFormat = '@') {
      const count = sheet.getLastRow()-1;
      if (count < 1) return;
      const range = sheet.getRange(2,column,count,1), values = range.getValues().map(([value]) => {
        const local = value === '' ? '' : convert(value);
        if (local instanceof Date && value instanceof Date ? local.getTime() !== value.getTime() : local !== value) updatedCells++;
        return [local];
      });
      updates.push({range,values,numberFormat});
    }
    plan(pubSheet_('ScanStatus'),9,asriTimestampDate_,'dd/MM/yy HH:mm');
    plan(pubSheet_('Classification'),5,formatAsriTimestamp);
    // RunStatus mixes timestamps with counts, phases and diagnostic notes.
    plan(pubSheet_('RunStatus'),2,asriLocalTimestampText_);
    plan(pubSheet_('RunStatus'),3,asriLocalTimestampText_);
    const logSheets = ['Runs','Debug'].map(kind => {
      const sheet = logs.getSheetByName(kind), headers = kind === 'Runs' ? ASRI_LOG.RUN_HEADERS : ASRI_LOG.DEBUG_HEADERS;
      if (!sheet) throw new Error('Unexpected logging headers: ' + kind);
      const actual = sheet.getRange(1,1,1,headers.length).getValues()[0];
      if (!['Timestamp UTC','Timestamp local'].includes(actual[0]) || actual.slice(1).join('|') !== headers.slice(1).join('|')) throw new Error('Unexpected logging headers: ' + kind);
      plan(sheet,1,formatAsriTimestamp);
      plan(sheet,headers.length,asriLocalTimestampText_);
      return sheet;
    });
    // Validate every conversion before changing either workbook. Repeating this is safe.
    updates.forEach(({range,values,numberFormat}) => range.setNumberFormat(numberFormat).setValues(values));
    logSheets.forEach(sheet => sheet.getRange(1,1,1,1).setValue('Timestamp local'));
    output.setSpreadsheetTimeZone(ASRI.TIME_ZONE);
    logs.setSpreadsheetTimeZone(ASRI.TIME_ZONE);
    pubState_('Time zone',ASRI.TIME_ZONE,'Operating timestamps display dd/mm/yy HH:mm in Asia/Jerusalem; publication dates retain source precision');
    const result = {timeZone:ASRI.TIME_ZONE,updatedCells};
    console.log(JSON.stringify(result));
    return result;
  } finally { lock.releaseLock(); }
}

// The optional manual command resumes enrichment and final classification in bounded batches.
const ASRI_MANUAL_JOB = 'Manual enrichment and classification';
const ASRI_MANUAL_HANDLER = 'runEnrichmentAndClassification';
function pubManualJobActive_() {
  const row = pubRows_('RunStatus').find(row => row[0] === ASRI_MANUAL_JOB);
  return !!row && ['Enrichment','Classification'].includes(row[1]);
}
function pubClearManualContinuations_() {
  ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === ASRI_MANUAL_HANDLER)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}
function pubScheduleManualContinuation_(delayMs = 60000) {
  if (pubStopRequested_()) return;
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === ASRI_MANUAL_HANDLER)) {
    ScriptApp.newTrigger(ASRI_MANUAL_HANDLER).timeBased().after(Math.max(60000,delayMs)).create();
    if (pubStopRequested_()) pubClearManualContinuations_();
  }
}
function startEnrichmentAndClassification() {
  pubResumeTasks_();
  return pubLoggedRun_('startEnrichmentAndClassification','Manual start',() => {
    const lock = pubOperationLock_(1000);
    try {
      if (pubManualJobActive_()) {
        pubScheduleManualContinuation_();
        return {status:'Already started',message:'The current job continues automatically. Its continuation is restored if needed. Check RunStatus.'};
      }
      const publications = pubRows_('PublicationData').map(pubFromRow_), keys = new Set();
      publications.forEach(publication => {
        if (!publication.key || keys.has(publication.key)) throw new Error('Missing or duplicate publication key');
        keys.add(publication.key);
      });
      const pending = pubPendingEnrichment_(publications,true);
      pubClearManualContinuations_();
      pubState_(ASRI_MANUAL_JOB,'Enrichment',pending + ' saved publications awaiting enrichment; classification follows automatically');
      pubState_('Manual job started',formatAsriTimestamp(),'Only the active publication year; saved enrichment markers are retained');
      pubScheduleManualContinuation_();
      return {status:'Queued',pending,message:'Starts in about one minute. Enriches existing saved publications only, then classifies them automatically. Unfinished collection does not block this job. Check RunStatus.'};
    } finally { lock.releaseLock(); }
  });
}
function runEnrichmentAndClassification() {
  if (pubSelectedTask_()) return {status:'Inactive',message:'Replaced by the selected stage controller.'};
  return pubLoggedRun_(ASRI_MANUAL_HANDLER,'Enrichment',() => {
    pubClearManualContinuations_();
    if (!pubManualJobActive_()) return {status:'Inactive'};
    try {
      const enrichment = pubEnrichPublicationMetadata_(true);
      if (enrichment.pending) {
        pubScheduleManualContinuation_(enrichment.nextDelayMs || 60000);
        return {status:'Enrichment',...enrichment};
      }
      const classification = pubClassifyAndPublishPublications_(true,true);
      return {status:'Completed',enrichment,classification};
    } catch (error) {
      if (error.publicationStopped) throw error;
      if (error.publicationBusy) { pubScheduleManualContinuation_(); return {status:'Busy',pending:true}; }
      // A transient Sheets timeout can also prevent writing Error. Retain the checkpoint and retry.
      if (/Service Spreadsheets timed out/i.test(error.message || '')) {
        pubScheduleManualContinuation_();
        return {status:'Retry',pending:true,message:'Google Sheets timed out; saved progress is retained and the job retries automatically.'};
      }
      const lock = pubOperationLock_(1000,'Manual error');
      try { pubState_(ASRI_MANUAL_JOB,'Error',error.message); }
      finally { lock.releaseLock(); }
      throw error;
    }
  });
}
