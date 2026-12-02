// RunStatus separates live execution activity from the durable pipeline checkpoint.
let pubActivityContext_ = null;
const ASRI_ACTIVITY_HANDLER = 'refreshPublicationActivity';

function pubPipelineState_() {
  const rows = pubRows_('RunStatus');
  return rows.find(row => row[0] === 'Pipeline phase') || rows.find(row => row[0] === 'Phase' && row[1] !== 'NA');
}
function pubActivityRange_() {
  const rows = pubRows_('RunStatus');
  let index = rows.findIndex(row => row[0] === 'Phase');
  if (index >= 0 && rows[index+1] && rows[index+1][0] === 'Current row' && rows[index+2] && rows[index+2][0] === 'Last update'
      && rows.some(row => row[0] === 'Pipeline phase')) {
    return pubSheet_('RunStatus').getRange(index+2,1,3,3);
  }
  const checkpoint = rows.find(row => row[0] === 'Pipeline phase') || rows.find(row => row[0] === 'Phase');
  const remaining = rows.filter(row => !['Phase','Current row','Last update','Pipeline phase'].includes(row[0]));
  index = index < 0 ? 0 : Math.min(index,remaining.length);
  remaining.splice(index,0,['Phase','NA','No active publication operation'],['Current row','NA',''],['Last update','',''],
    ['Pipeline phase',checkpoint ? checkpoint[1] : 'Collection',checkpoint ? checkpoint[2] : 'Saved checkpoint for the next invocation']);
  pubWrite_('RunStatus',remaining);
  return pubSheet_('RunStatus').getRange(index+2,1,3,3);
}
function pubClearActivityChecks_() {
  ScriptApp.getProjectTriggers().filter(trigger => trigger.getHandlerFunction() === ASRI_ACTIVITY_HANDLER)
    .forEach(trigger => ScriptApp.deleteTrigger(trigger));
}
function pubScheduleActivityCheck_() {
  if (pubStopRequested_()) return;
  if (!ScriptApp.getProjectTriggers().some(trigger => trigger.getHandlerFunction() === ASRI_ACTIVITY_HANDLER)) {
    ScriptApp.newTrigger(ASRI_ACTIVITY_HANDLER).timeBased().after(60000).create();
    if (pubStopRequested_()) pubClearActivityChecks_();
  }
}
function pubStartActivity_(phase) {
  if (!pubBook_().getSheetByName('RunStatus')) return;
  pubActivityContext_ = {range:pubActivityRange_(),updated:-Infinity,phase:''};
  // Normal completion clears immediately; the check also clears cancelled/timed-out work.
  pubScheduleActivityCheck_();
  pubProgress_(phase,'NA','Preparing operation',true);
}
function pubProgress_(phase, row, detail, force = false) {
  if (!pubActivityContext_) return;
  const context = pubActivityContext_, now = Date.now();
  // Sample fast in-memory loops; slow provider requests report their row before fetching.
  if (!force && context.phase === phase && now-context.updated < 5000) return;
  context.range.setNumberFormat('@').setValues([
    ['Phase',asriLiteral_(phase),'Active publication operation'],
    ['Current row',asriLiteral_(row || 'NA'),asriLiteral_(detail || '')],
    ['Last update',formatAsriTimestamp(),'Asia/Jerusalem']
  ]);
  SpreadsheetApp.flush();
  context.updated = now; context.phase = phase;
}
function pubFinishActivity_() {
  if (!pubActivityContext_) return;
  pubActivityContext_.range.setValues([['Phase','NA','No active publication operation'],['Current row','NA',''],['Last update','','']]);
  SpreadsheetApp.flush();
  pubActivityContext_ = null;
  pubClearActivityChecks_();
}
function refreshPublicationActivity() {
  // Clear stale activity and restore continuation without changing checkpoints or source cursors.
  pubClearActivityChecks_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) { pubScheduleActivityCheck_(); return {active:true}; }
  try {
    if (!pubBook_().getSheetByName('RunStatus')) return {active:false};
    pubActivityRange_().setValues([['Phase','NA','No active publication operation'],['Current row','NA',''],['Last update','','']]);
    SpreadsheetApp.flush();
    pubRecordTaskStop_();
    const selected = pubSelectedTask_();
    if (!pubTasksStopped_() && selected && selected.status === 'Running') {
      pubScheduleSelectedContinuation_(selected.id);
      pubUpdateSelectedTask_(selected.id,'Queued','No active writer; recovery continuation scheduled');
    }
    return {active:false};
  } finally { lock.releaseLock(); }
}
