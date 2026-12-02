// A selected task is durable control state; RunStatus is its human-readable display.
const ASRI_SELECTED_TASK = 'ASRI_SELECTED_PUBLICATION_TASK';
const ASRI_SELECTED_HANDLER = 'runSelectedPublicationTask';
const ASRI_MONTHLY_PIPELINE = Object.freeze({handler:'runScheduledFullPublicationPipeline',retryHandler:'retryScheduledFullPublicationPipeline',
  days:[13,27],hour:18,timeZone:'Asia/Jerusalem'});
function pubSelectedTask_() {
  const raw = PropertiesService.getScriptProperties().getProperty(ASRI_SELECTED_TASK);
  return raw ? JSON.parse(raw) : null;
}
function pubTaskControlLock_() {
  // Keep operator requests independent of the long-lived data writer lock.
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) {
    const error = new Error('Another task selection is being saved; retry shortly');
    error.publicationBusy = true;
    throw error;
  }
  return lock;
}
function pubClearSelectedContinuations_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_SELECTED_HANDLER)
    .forEach(t => ScriptApp.deleteTrigger(t));
}
function pubScheduleSelectedContinuation_(id, delayMs = 60000, explicitSelection = false, replace = false) {
  const selected = pubSelectedTask_();
  const stopped = () => pubTasksStopped_() || !explicitSelection && pubStopRequested_();
  if (!selected || selected.id !== id || !['Queued','Running'].includes(selected.status) || stopped()) return;
  const existing = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_SELECTED_HANDLER);
  if (replace || !existing.length) {
    const trigger = ScriptApp.newTrigger(ASRI_SELECTED_HANDLER).timeBased().after(Math.max(60000,delayMs)).create();
    const current = pubSelectedTask_();
    if (stopped() || !current || current.id !== id) ScriptApp.deleteTrigger(trigger);
    else existing.forEach(t => ScriptApp.deleteTrigger(t));
  }
}
function pubUpdateSelectedTask_(id, status, detail) {
  const lock = pubTaskControlLock_();
  try {
    const selected = pubSelectedTask_();
    if (!selected || selected.id !== id) return false;
    selected.status = status;
    PropertiesService.getScriptProperties().setProperty(ASRI_SELECTED_TASK,JSON.stringify(selected));
    pubState_('Selected task',selected.mode,status + (detail ? '; ' + detail : ''));
    pubState_('Selected task status',status,detail || '');
    SpreadsheetApp.flush();
    return true;
  } finally { lock.releaseLock(); }
}
function startFullPublicationPipeline() { return pubSelectPublicationTask_('Pipeline'); }
function startCollectionOnly() { return pubSelectPublicationTask_('Collection'); }
function startEnrichmentOnly() { return pubSelectPublicationTask_('Enrichment'); }
function startClassificationOnly() { return pubSelectPublicationTask_('Classification'); }
function installTwiceMonthlyPublicationPipeline() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== ASRI_NEWSLETTER.RECIPIENT) throw new Error('Install the schedule as the Asri account');
  const existing = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_MONTHLY_PIPELINE.handler), created = [];
  try {
    ASRI_MONTHLY_PIPELINE.days.forEach(day => created.push(ScriptApp.newTrigger(ASRI_MONTHLY_PIPELINE.handler).timeBased()
      .onMonthDay(day).atHour(ASRI_MONTHLY_PIPELINE.hour).inTimezone(ASRI_MONTHLY_PIPELINE.timeZone).create()));
  } catch (error) { created.forEach(t => ScriptApp.deleteTrigger(t)); throw error; }
  existing.forEach(t => ScriptApp.deleteTrigger(t));
  return {status:'Installed',days:ASRI_MONTHLY_PIPELINE.days,hour:ASRI_MONTHLY_PIPELINE.hour,timeZone:ASRI_MONTHLY_PIPELINE.timeZone,
    triggerIds:created.map(t => t.getUniqueId())};
}
function removeTwiceMonthlyPublicationPipeline() {
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_MONTHLY_PIPELINE.handler);
  triggers.forEach(t => ScriptApp.deleteTrigger(t));
  return {status:'Removed',count:triggers.length};
}
function publicationScheduleStatus() {
  const triggers = ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_MONTHLY_PIPELINE.handler);
  return {account:Session.getEffectiveUser().getEmail(),triggers:triggers.length,triggerIds:triggers.map(t => t.getUniqueId()),
    startDays:ASRI_MONTHLY_PIPELINE.days,startHour:ASRI_MONTHLY_PIPELINE.hour,timeZone:ASRI_MONTHLY_PIPELINE.timeZone,
    stopped:pubTasksStopped_(),selected:pubSelectedTask_()};
}
function runScheduledFullPublicationPipeline() {
  if (Session.getEffectiveUser().getEmail().toLowerCase() !== ASRI_NEWSLETTER.RECIPIENT) throw new Error('Scheduled pipeline must run as the Asri account');
  try { return pubSelectPublicationTask_('Pipeline',true); }
  catch (error) {
    if (!error.publicationBusy && !/Another task selection is being saved/.test(error.message || '')) throw error;
    if (!pubTasksStopped_() && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === ASRI_MONTHLY_PIPELINE.retryHandler))
      ScriptApp.newTrigger(ASRI_MONTHLY_PIPELINE.retryHandler).timeBased().after(60000).create();
    return {status:'Deferred',message:'Active writer; scheduled pipeline will retry shortly'};
  }
}
function retryScheduledFullPublicationPipeline() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_MONTHLY_PIPELINE.retryHandler)
    .forEach(t => ScriptApp.deleteTrigger(t));
  return runScheduledFullPublicationPipeline();
}
function pubPrepareScheduledCycle_() {
  const lock = pubOperationLock_(1000,'Schedule');
  try {
    const phase = pubPipelineState_();
    if (phase && phase[1] === 'Error') return {status:'Needs review',message:'Resolve the saved pipeline error before a scheduled refresh'};
    if (!phase || phase[1] !== 'Published') return {status:'Resume'};
    const rows = pubRows_('ScanStatus'), ids = new Set();
    rows.forEach(row => { if (!row[0] || ids.has(row[0])) throw new Error('Missing or duplicate source ID in ScanStatus'); ids.add(row[0]); });
    const headers = ASRI_PUB.HEADERS.ScanStatusHistory, book = pubStorageBook_('ScanStatusHistory');
    const archive = book.getSheetByName('ScanStatusHistory') || book.insertSheet('ScanStatusHistory');
    if (!archive.getLastRow()) archive.getRange(1,1,1,headers.length).setValues([headers]);
    if (archive.getRange(1,1,1,headers.length).getValues()[0].join('|') !== headers.join('|')) throw new Error('Unexpected ScanStatusHistory headers');
    if (rows.length) archive.getRange(archive.getLastRow()+1,1,rows.length,headers.length).setNumberFormat('@')
      .setValues(rows.map(row => [pubScopeLabel_(),formatAsriTimestamp(),row[0],JSON.stringify(row)]));
    SpreadsheetApp.flush();
    pubWrite_('ScanStatus',rows.map(row => [row[0],row[1],row[2],row[3],'Pending','',0,0,'','Scheduled refresh for the 14th/28th report; prior checkpoint archived']));
    pubState_('Pipeline phase','Collection','Scheduled source refresh; saved publications and delivery history retained');
    return {status:'Restarted',sources:rows.length};
  } finally { lock.releaseLock(); }
}
function pubSelectPublicationTask_(mode, scheduled = false) {
  if (!['Pipeline','Collection','Enrichment','Classification'].includes(mode)) throw new Error('Unknown publication task');
  const lock = pubTaskControlLock_();
  try {
    // Validate contracts before changing which operation may continue.
    pubSheet_('RunStatus'); pubSheet_('PublicationData');
    const previous = pubSelectedTask_();
    if (scheduled) {
      if (pubTasksStopped_()) return {status:'Stopped',message:'Operator stop remains in effect; scheduled pipeline skipped'};
      if (previous && ['Queued','Running'].includes(previous.status)) return {status:'Already started',mode:previous.mode,message:'An operator task is active; scheduled pipeline skipped'};
      if (previous && previous.status === 'Error') return {status:'Needs review',message:'Resolve the selected task error before a scheduled run'};
      const cycle = pubPrepareScheduledCycle_();
      if (cycle.status === 'Needs review') return cycle;
    }
    if (previous && previous.mode === mode && ['Queued','Running'].includes(previous.status) && !pubTasksStopped_()) {
      pubScheduleSelectedContinuation_(previous.id,60000,true);
      return {status:'Already started',mode,message:'Check Selected task status and Phase in RunStatus.'};
    }
    const selected = {id:Utilities.getUuid(),mode,status:'Queued'}, properties = PropertiesService.getScriptProperties();
    // Older workers save their current request, then see their captured epoch has changed.
    properties.setProperty(ASRI_TASK_STOP_EPOCH,selected.id);
    properties.setProperty(ASRI_SELECTED_TASK,JSON.stringify(selected));
    properties.deleteProperty(ASRI_TASK_STOP);
    pubClearTaskTriggers_();
    pubState_('Selected task',mode,'Queued; previous processing pauses after saving its current request');
    pubState_('Selected task status','Queued','Only the selected task continues; saved data and source cursors retained');
    pubState_('Tasks','Running','Explicit task selection resumes saved progress');
    SpreadsheetApp.flush();
    pubScheduleSelectedContinuation_(selected.id,60000,true);
    return {status:'Queued',mode,message:'Previous work saves its current request and pauses. The selected task starts in about one minute and continues in bounded batches. Check Selected task status; Phase shows the active worker.'};
  } finally { lock.releaseLock(); }
}
function runSelectedPublicationTask() {
  const selected = pubSelectedTask_();
  if (!selected || !['Queued','Running'].includes(selected.status) || pubTasksStopped_()) return {status:'Inactive'};
  // Arm recovery before logging, reads or provider calls can exhaust the execution limit.
  // Create before deleting the old trigger so a failed replacement retains recovery.
  pubScheduleSelectedContinuation_(selected.id,7 * 60000,false,true);
  return pubLoggedRun_(ASRI_SELECTED_HANDLER,selected.mode,() => {
    if (pubSelectedTask_().id !== selected.id) return {status:'Superseded'};
    try {
      const lock = pubOperationLock_(1000,'Control');
      try {
        const publications = pubRows_('PublicationData').map(pubFromRow_), keys = new Set();
        publications.forEach(p => { if (!p.key || keys.has(p.key)) throw new Error('Missing or duplicate publication key'); keys.add(p.key); });
        if (pubManualJobActive_()) pubState_(ASRI_MANUAL_JOB,'Stopped','Replaced by explicit task selection; saved metadata retained');
      } finally { lock.releaseLock(); }
      if (!pubUpdateSelectedTask_(selected.id,'Running','Processing ' + selected.mode)) return {status:'Superseded'};
      let result, pending;
      if (selected.mode === 'Pipeline') {
        result = pubRunPublicationPipeline_();
        pending = result.phase !== 'Published';
      } else if (selected.mode === 'Collection') {
        pubReconcileCrossrefSources_();
        result = continuePublicationCollection(); pending = result.pending > 0;
      } else if (selected.mode === 'Enrichment') {
        result = pubEnrichPublicationMetadata_(true,true); pending = !!result.pending;
      } else {
        result = pubClassifyAndPublishPublications_(false); pending = false;
      }
      pubCheckTaskStop_();
      if (!pubUpdateSelectedTask_(selected.id,pending ? 'Queued' : 'Completed',pending ? 'Waiting for next batch or provider cooldown' : 'Selected task finished')) return {status:'Superseded'};
      if (pending) pubScheduleSelectedContinuation_(selected.id,result.nextDelayMs || result.result && result.result.nextDelayMs || 60000,false,true);
      else if (pubSelectedTask_().id === selected.id) pubClearSelectedContinuations_();
      return {status:pending ? 'Queued' : 'Completed',mode:selected.mode,result};
    } catch (error) {
      if (error.publicationStopped) throw error;
      if (error.publicationBusy || /Service Spreadsheets timed out/i.test(error.message || '')) {
        pubScheduleSelectedContinuation_(selected.id,60000,false,true);
        try { pubUpdateSelectedTask_(selected.id,'Queued','Waiting for writer or retry after Sheets timeout'); }
        catch (updateError) { if (!updateError.publicationBusy) throw updateError; }
        return {status:'Queued',mode:selected.mode,message:'Waiting for the active writer or a transient Sheets timeout'};
      }
      if (pubUpdateSelectedTask_(selected.id,'Error',error.message)) pubClearSelectedContinuations_();
      throw error;
    }
  });
}
