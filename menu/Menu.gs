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
    .addSeparator()
    .addItem('Collect next batch', 'asriMenuCollect')
    .addItem('Start enrichment and classification', 'asriMenuEnrich')
    .addItem('Classify available data (snapshot)', 'asriMenuSnapshot')
    .addItem('Classify and publish finished import', 'asriMenuPublish')
    .addSeparator()
    .addItem('Retry incomplete sources', 'asriMenuRetry')
    .addSubMenu(ui.createMenu('Maintenance')
      .addItem('Initialize / reconcile workbook', 'asriMenuInitialize')
      .addItem('Clean member and author names', 'asriMenuCleanNames')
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

function asriMenuCollect() { return asriMenuRun_('Publication pipeline', () => AsriRuntime.startPublicationPipeline()); }
function asriMenuEnrich() { return asriMenuRun_('Enrichment and classification', () => AsriRuntime.startEnrichmentAndClassification()); }
function asriMenuSnapshot() { return asriMenuRun_('Classification snapshot', () => AsriRuntime.classifyAvailablePublications()); }
function asriMenuPublish() { return asriMenuRun_('Final classification', () => AsriRuntime.classifyAndPublishPublications()); }
function asriMenuRetry() { return asriMenuRun_('Retry sources', () => AsriRuntime.retryIncompleteSources()); }
function asriMenuInitialize() { return asriMenuRun_('Workbook initialization', () => AsriRuntime.initializePublications()); }
function asriMenuCleanNames() { return asriMenuRun_('Name cleanup', () => AsriRuntime.cleanPublicationNames()); }
function asriMenuVerifyLogs() { return asriMenuRun_('Logging verification', () => AsriRuntime.verifyPublicationLogging()); }

function asriMenuStatus() {
  const sheet = asriMenuBook_().getSheetByName('RunStatus'), ui = SpreadsheetApp.getUi();
  const message = !sheet || sheet.getLastRow() < 2
    ? 'No run status yet. Use Maintenance > Initialize / reconcile workbook.'
    : sheet.getRange(2, 1, sheet.getLastRow() - 1, 3).getDisplayValues()
      .map(row => row[0] + ': ' + row[1] + (row[2] ? '\n' + row[2] : '')).join('\n\n');
  ui.alert('Asri run status', message, ui.ButtonSet.OK);
}

function refreshPublicationActivity() { return AsriRuntime.refreshPublicationActivity(); }

function runEnrichmentAndClassification() { return AsriRuntime.runEnrichmentAndClassification(); }

function runPublicationPipeline() { return AsriRuntime.runPublicationPipeline(); }

function retryPendingPublicationNewsletter() { return AsriRuntime.retryPendingPublicationNewsletter(); }
