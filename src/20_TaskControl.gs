// A shared stop flag covers workers invoked in either the runtime or bound menu.
const ASRI_TASK_STOP = 'ASRI_TASKS_STOPPED';
const ASRI_TASK_STOP_EPOCH = 'ASRI_TASK_STOP_EPOCH';
const ASRI_TASK_HANDLERS = ['runPublicationPipeline','runEnrichmentAndClassification',
  'runSelectedPublicationTask','retryScheduledFullPublicationPipeline','retryPendingPublicationNewsletter','refreshPublicationActivity','runAsriScan'];

function pubTasksStopped_() {
  return !!PropertiesService.getScriptProperties().getProperty(ASRI_TASK_STOP);
}
function pubStopRequested_() {
  return pubTasksStopped_() || !!(pubLogContext_ && pubLogContext_.stopEpoch !==
    PropertiesService.getScriptProperties().getProperty(ASRI_TASK_STOP_EPOCH));
}
function pubStopError_() {
  const error = new Error('Asri tasks stopped by operator');
  error.publicationStopped = true;
  return error;
}
function pubStoppedResult_() {
  return {status:'Stopped',message:'Tasks are stopped. Saved publications, source checkpoints and delivery history are retained. Choose Collect next batch or Start enrichment and classification to resume.'};
}
function pubCheckTaskStop_() {
  if (pubStopRequested_()) throw pubStopError_();
}
function pubClearTaskTriggers_() {
  const triggers = ScriptApp.getProjectTriggers().filter(trigger => ASRI_TASK_HANDLERS.includes(trigger.getHandlerFunction()));
  triggers.forEach(trigger => ScriptApp.deleteTrigger(trigger));
  return triggers.length;
}
// Call under the writer lock; never replace the durable pipeline checkpoint.
function pubRecordTaskStop_() {
  if (!pubTasksStopped_() || !pubBook_().getSheetByName('RunStatus')) return;
  pubState_('Tasks','Stopped','Stopped by operator; saved data and pipeline checkpoint retained');
  if (pubManualJobActive_()) pubState_(ASRI_MANUAL_JOB,'Stopped','Saved enrichment markers retained; restart the manual command to continue');
  pubClearTaskTriggers_();
}
function stopAllPublicationTasks() {
  return pubLoggedRun_('stopAllPublicationTasks','Control',() => {
    // Do not wait for an active worker before requesting its cooperative stop.
    PropertiesService.getScriptProperties().setProperty(ASRI_TASK_STOP,formatAsriTimestamp());
    PropertiesService.getScriptProperties().setProperty(ASRI_TASK_STOP_EPOCH,Utilities.getUuid());
    const selected = pubSelectedTask_();
    if (selected) pubUpdateSelectedTask_(selected.id,'Stopped','Saved progress retained');
    const cancelledTriggers = pubClearTaskTriggers_(), lock = LockService.getScriptLock();
    const active = !lock.tryLock(1000);
    if (!active) {
      try {
        pubRecordTaskStop_();
        if (pubBook_().getSheetByName('RunStatus')) {
          pubActivityRange_().setValues([['Phase','NA','No active publication operation'],['Current row','NA',''],['Last update','','']]);
          SpreadsheetApp.flush();
        }
      } finally { lock.releaseLock(); }
    }
    return {status:active ? 'Stop requested' : 'Stopped',cancelledTriggers,
      message:'Scheduled tasks are cancelled. Active work saves its current request before stopping; an in-flight request or email cannot be recalled. Saved data is retained.'};
  });
}
// Only explicit start commands clear the stop flag, after any old writer exits.
function pubResumeTasks_() {
  if (!pubTasksStopped_()) return;
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) {
    const error = new Error('Asri operation is still stopping; retry after this invocation');
    error.publicationBusy = true; throw error;
  }
  try {
    PropertiesService.getScriptProperties().deleteProperty(ASRI_TASK_STOP);
    if (pubBook_().getSheetByName('RunStatus')) pubState_('Tasks','Running','Resumed by an explicit start command; saved progress retained');
  } finally { lock.releaseLock(); }
}
