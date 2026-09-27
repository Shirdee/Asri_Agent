// A selected task is durable control state; RunStatus is its human-readable display.
const ASRI_SELECTED_TASK = 'ASRI_SELECTED_PUBLICATION_TASK';
const ASRI_SELECTED_HANDLER = 'runSelectedPublicationTask';
function pubSelectedTask_() {
  const raw = PropertiesService.getScriptProperties().getProperty(ASRI_SELECTED_TASK);
  return raw ? JSON.parse(raw) : null;
}
function pubTaskControlLock_() {
  // Keep operator requests independent of the long-lived data writer lock.
  const lock = LockService.getUserLock();
  if (!lock.tryLock(1000)) throw new Error('Another task selection is being saved; retry shortly');
  return lock;
}
function pubClearSelectedContinuations_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_SELECTED_HANDLER)
    .forEach(t => ScriptApp.deleteTrigger(t));
}
function pubScheduleSelectedContinuation_(id, delayMs = 60000, explicitSelection = false) {
  const selected = pubSelectedTask_();
  const stopped = () => pubTasksStopped_() || !explicitSelection && pubStopRequested_();
  if (!selected || selected.id !== id || !['Queued','Running'].includes(selected.status) || stopped()) return;
  if (!ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === ASRI_SELECTED_HANDLER)) {
    const trigger = ScriptApp.newTrigger(ASRI_SELECTED_HANDLER).timeBased().after(Math.max(60000,delayMs)).create();
    const current = pubSelectedTask_();
    if (stopped() || !current || current.id !== id) ScriptApp.deleteTrigger(trigger);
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
function pubSelectPublicationTask_(mode) {
  if (!['Pipeline','Collection','Enrichment','Classification'].includes(mode)) throw new Error('Unknown publication task');
  const lock = pubTaskControlLock_();
  try {
    // Validate contracts before changing which operation may continue.
    pubSheet_('RunStatus'); pubSheet_('PublicationData');
    const previous = pubSelectedTask_();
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
  return pubLoggedRun_(ASRI_SELECTED_HANDLER,selected.mode,() => {
    if (pubSelectedTask_().id !== selected.id) return {status:'Superseded'};
    pubClearSelectedContinuations_();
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
      if (pending) pubScheduleSelectedContinuation_(selected.id,result.nextDelayMs || result.result && result.result.nextDelayMs || 60000);
      return {status:pending ? 'Queued' : 'Completed',mode:selected.mode,result};
    } catch (error) {
      if (error.publicationStopped) throw error;
      if (error.publicationBusy || /Service Spreadsheets timed out/i.test(error.message || '')) {
        pubScheduleSelectedContinuation_(selected.id);
        return {status:'Queued',mode:selected.mode,message:'Waiting for the active writer or a transient Sheets timeout'};
      }
      pubUpdateSelectedTask_(selected.id,'Error',error.message);
      throw error;
    }
  });
}
