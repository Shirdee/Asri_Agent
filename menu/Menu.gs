// This workbook-bound menu delegates writes to the standalone runtime's shared lock.
const ASRI_MENU_OUTPUT_ID = 'REPLACE_WITH_ASRI_OUTPUT_ID';

function asriMenuBook_() {
  const book = SpreadsheetApp.getActiveSpreadsheet();
  if (!book || book.getId() !== ASRI_MENU_OUTPUT_ID) throw new Error('Use this menu only in Asri Publications.');
  return book;
}

function onOpen() {
  asriMenuBook_();
  const ui = SpreadsheetApp.getUi();
  ui.createMenu('Asri Agent')
    .addItem('View running scripts', 'asriMenuRunning')
    .addItem('View run status', 'asriMenuStatus')
    .addItem('Stop all tasks', 'asriMenuStopAll')
    .addSeparator()
    .addItem('Run whole pipeline', 'asriMenuPipeline')
    .addItem('Run collection only', 'asriMenuCollect')
    .addItem('Run enrichment only', 'asriMenuEnrich')
    .addItem('Run classification only', 'asriMenuSnapshot')
    .addSeparator()
    .addItem('Retry incomplete sources', 'asriMenuRetry')
    .addSubMenu(ui.createMenu('Maintenance')
      .addItem('Initialize / reconcile workbook', 'asriMenuInitialize')
      .addItem('Clean member and author names', 'asriMenuCleanNames')
      .addItem('Preview duplicate cleanup', 'asriMenuPreviewDuplicates')
      .addItem('Verify logging', 'asriMenuVerifyLogs'))
    .addToUi();
}

function asriMenuRun_(label, operation) {
  const book = asriMenuBook_();
  book.toast('Running. Large batches may take about three minutes.', label, 10);
  let message, outcome = 'completed';
  try {
    const result = operation();
    if (result && result.status === 'Queued') outcome = 'queued';
    else if (result && result.status === 'Stop requested') outcome = 'stop requested';
    else if (result && result.status === 'Stopped') outcome = 'stopped';
    else if (result && result.status === 'Already started') outcome = 'already started';
    else if (result && result.manualJob) outcome = 'waiting for saved-data job';
    else if (result && result.phase && result.phase !== 'Published') outcome = 'continuing automatically';
    message = result && typeof result === 'object'
      ? Object.keys(result).map(key => key + ': ' + (typeof result[key] === 'object' ? JSON.stringify(result[key]) : result[key])).join('\n')
      : 'Completed. Check RunStatus and ScanStatus for progress and coverage.';
  } catch (error) {
    // The runtime releases its lock before opening a dialog, which suspends execution.
    SpreadsheetApp.getUi().alert(label + ' failed', error.message || String(error), SpreadsheetApp.getUi().ButtonSet.OK);
    throw error;
  }
  SpreadsheetApp.getUi().alert(label + ' ' + outcome, message, SpreadsheetApp.getUi().ButtonSet.OK);
}

function asriMenuPipeline() { return asriMenuRun_('Whole pipeline', () => AsriRuntime.startFullPublicationPipeline()); }
function asriMenuCollect() { return asriMenuRun_('Collection only', () => AsriRuntime.startCollectionOnly()); }
function asriMenuEnrich() { return asriMenuRun_('Enrichment only', () => AsriRuntime.startEnrichmentOnly()); }
function asriMenuSnapshot() { return asriMenuRun_('Classification only', () => AsriRuntime.startClassificationOnly()); }
function asriMenuPublish() { return asriMenuRun_('Final classification', () => AsriRuntime.classifyAndPublishPublications()); }
function asriMenuRetry() { return asriMenuRun_('Retry sources', () => AsriRuntime.retryIncompleteSources()); }
function asriMenuInitialize() { return asriMenuRun_('Workbook initialization', () => AsriRuntime.initializePublications()); }
function asriMenuCleanNames() { return asriMenuRun_('Name cleanup', () => AsriRuntime.cleanPublicationNames()); }
function asriMenuPreviewDuplicates() {
  return asriMenuRun_('Duplicate cleanup preview', () => {
    const result=AsriRuntime.previewPublicationDeduplication();
    return {before:result.before,after:result.after,removed:result.removed,message:'Preview only. Current workbook data is unchanged.'};
  });
}
function asriMenuVerifyLogs() { return asriMenuRun_('Logging verification', () => AsriRuntime.verifyPublicationLogging()); }
function asriMenuStopAll() {
  return asriMenuRun_('All tasks', () => {
    const result = AsriRuntime.stopAllPublicationTasks();
    // Remove continuations owned by the bound project as well as runtime triggers.
    const handlers = ['runPublicationPipeline','runEnrichmentAndClassification','runSelectedPublicationTask',
      'retryPendingPublicationNewsletter','refreshPublicationActivity','runAsriScan'];
    ScriptApp.getProjectTriggers().filter(trigger => handlers.includes(trigger.getHandlerFunction()))
      .forEach(trigger => ScriptApp.deleteTrigger(trigger));
    return result;
  });
}

function asriMenuStatus() {
  const sheet = asriMenuBook_().getSheetByName('RunStatus'), ui = SpreadsheetApp.getUi();
  const message = !sheet || sheet.getLastRow() < 2
    ? 'No run status yet. Use Maintenance > Initialize / reconcile workbook.'
    : sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getDisplayValues()
      .filter(row => row[0])
      .map(row => row[0] + ': ' + row[1] + (row[2] ? '\n' + row[2] : '')).join('\n\n');
  ui.alert('Asri run status', message, ui.ButtonSet.OK);
}

function refreshPublicationActivity() { return AsriRuntime.refreshPublicationActivity(); }

function runEnrichmentAndClassification() { return AsriRuntime.runEnrichmentAndClassification(); }

function runPublicationPipeline() { return AsriRuntime.runPublicationPipeline(); }

function retryPendingPublicationNewsletter() { return AsriRuntime.retryPendingPublicationNewsletter(); }
function runSelectedPublicationTask() { return AsriRuntime.runSelectedPublicationTask(); }
