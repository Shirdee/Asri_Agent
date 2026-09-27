const ASRI_LOG = Object.freeze({
  WORKBOOK_ID: 'REPLACE_WITH_ASRI_WORKBOOK_ID',
  RUN_HEADERS: ['Timestamp local','Run ID','Operation','Event','Duration ms','Phase','Result / error'],
  DEBUG_HEADERS: ['Timestamp local','Run ID','Phase','Level','Event','Source ID / DOI','Platform','Source URL','Detail']
});
let pubLogContext_ = null;

function pubLogText_(value) {
  let text = typeof value === 'string' ? value : JSON.stringify(value == null ? '' : value);
  // Only bibliographic identifiers and operating metadata belong in logs.
  try {
    const properties = PropertiesService.getScriptProperties();
    ['OPENALEX_API_KEY','SEMANTIC_SCHOLAR_API_KEY','SCOPUS_API_KEY','SERPAPI_API_KEY'].forEach(key => {
      const secret = properties.getProperty(key);
      if (secret) {
        text = text.split(secret).join('[REDACTED]');
        text = text.split(encodeURIComponent(secret)).join('[REDACTED]');
      }
    });
  } catch (_) { /* Generic credential patterns below still apply if properties are unavailable. */ }
  text = text.replace(/((?:api[_-]?key|access[_-]?token|refresh[_-]?token|authorization|password|client[_-]?secret)["']?\s*[:=]\s*["']?)[^\s&,}"']+/gi,'$1[REDACTED]')
    .replace(/Bearer\s+[^\s,"']+/gi,'Bearer [REDACTED]');
  text = asriLocalTimestampText_(text);
  return text.length > 45000 ? text.slice(0,44950) + ' [log detail truncated]' : text;
}
function pubAppendLog_(kind, values) {
  const headers = kind === 'Runs' ? ASRI_LOG.RUN_HEADERS : ASRI_LOG.DEBUG_HEADERS;
  const cache = pubLogContext_ && pubLogContext_.sheets;
  let sheet = cache && cache[kind];
  if (!sheet) {
    sheet = SpreadsheetApp.openById(ASRI_LOG.WORKBOOK_ID).getSheetByName(kind);
    if (!sheet) throw new Error('Unexpected logging headers: ' + kind);
    const actual = sheet.getRange(1,1,1,headers.length).getValues()[0];
    // Accept the previous timestamp label during the explicit history migration.
    if (!['Timestamp local','Timestamp UTC'].includes(actual[0]) || actual.slice(1).join('|') !== headers.slice(1).join('|')) throw new Error('Unexpected logging headers: ' + kind);
    if (cache) cache[kind] = sheet;
  }
  if (values.length !== headers.length) throw new Error('Unexpected logging row width: ' + kind);
  sheet.appendRow(values.map(v => typeof v === 'number' ? v : asriLiteral_(pubLogText_(v))));
  sheet.getRange(sheet.getLastRow(),1,1,headers.length).setNumberFormat('@').setWrap(true);
}
function pubSafeLog_(kind, values) {
  try { pubAppendLog_(kind,values); }
  catch (error) {
    if (pubLogContext_) pubLogContext_.failures++;
    console.error('ASRI logging failure: ' + pubLogText_(error.message));
  }
}
function pubDebug_(level, event, source, detail) {
  if (!pubLogContext_) return;
  pubSafeLog_('Debug',[formatAsriTimestamp(),pubLogContext_.id,pubLogContext_.phase,level,event,
    source && (source.id || source.doi) || '',source && source.platform || '',source && source.url || '',detail]);
}
function pubLoggedRun_(operation, phase, task) {
  if (pubStopRequested_() && !['stopAllPublicationTasks','verifyPublicationLogging'].includes(operation)) return pubStoppedResult_();
  // Pipeline and its phase share a run ID; manual entrypoints get their own ID.
  const root = !pubLogContext_, previous = pubLogContext_ && pubLogContext_.phase;
  if (root) pubResetRecoveryCache_();
  if (root) pubLogContext_ = {id:Utilities.getUuid(),started:Date.now(),phase,failures:0,sheets:{},
    stopEpoch:PropertiesService.getScriptProperties().getProperty(ASRI_TASK_STOP_EPOCH)};
  pubLogContext_.phase = phase;
  if (root) pubSafeLog_('Runs',[formatAsriTimestamp(),pubLogContext_.id,operation,'Started',0,phase,'']);
  pubDebug_('INFO','OperationStarted',null,{operation});
  try {
    let result = task();
    const stopped = operation !== 'stopAllPublicationTasks' && operation !== 'verifyPublicationLogging' && pubStopRequested_();
    if (stopped) result = pubStoppedResult_();
    pubDebug_('INFO',stopped ? 'OperationStopped' : 'OperationCompleted',null,{operation,result});
    if (root) pubSafeLog_('Runs',[formatAsriTimestamp(),pubLogContext_.id,operation,stopped ? 'Stopped' : 'Completed',Date.now()-pubLogContext_.started,result && result.phase || phase,result]);
    return result;
  } catch (error) {
    if (error.publicationStopped) {
      const result = pubStoppedResult_();
      pubDebug_('INFO','OperationStopped',null,{operation,...result});
      if (root) {
        pubSafeLog_('Runs',[formatAsriTimestamp(),pubLogContext_.id,operation,'Stopped',Date.now()-pubLogContext_.started,phase,result]);
        return result;
      }
      throw error;
    }
    const detail = {message:error.message,stack:error.stack || ''};
    pubDebug_('ERROR','OperationFailed',null,{operation,...detail});
    if (root) pubSafeLog_('Runs',[formatAsriTimestamp(),pubLogContext_.id,operation,'Failed',Date.now()-pubLogContext_.started,phase,detail]);
    throw error;
  } finally {
    if (root) {
      const context = pubLogContext_;
      const lock = LockService.getScriptLock(); let held = false;
      try {
        held = lock.tryLock(1000);
        if (!held) throw new Error('Logging status deferred while another publication operation is active');
        pubState_('Logging',context.failures ? 'Warning' : 'OK',context.id + '; ' + context.failures + ' failed log writes; inspect Apps Script execution log if Warning');
      }
      catch (error) { console.error('ASRI logging status failure: ' + pubLogText_(error.message)); }
      finally { if (held) lock.releaseLock(); }
      pubLogContext_ = null;
    } else pubLogContext_.phase = previous;
  }
}
function verifyPublicationLogging() {
  return pubLoggedRun_('verifyPublicationLogging','Verification',() => {
    // Strict verification reports failures instead of relying on best-effort events.
    pubAppendLog_('Runs',[formatAsriTimestamp(),pubLogContext_.id,'verifyPublicationLogging','LoggingVerified',0,'Verification','Run log schema and append access verified']);
    pubAppendLog_('Debug',[formatAsriTimestamp(),pubLogContext_.id,'Verification','INFO','LoggingVerified','','','','Run/debug schemas and append access verified']);
    return {logWorkbook:ASRI_LOG.WORKBOOK_ID,tabs:['Runs','Debug']};
  });
}
