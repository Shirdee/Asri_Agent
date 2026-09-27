function onOpen() {
  SpreadsheetApp.getUi().createMenu('Asri Agent')
    .addItem('Initialize publication workbook', 'initializePublications')
    .addItem('Run whole pipeline', 'startFullPublicationPipeline')
    .addItem('Run collection only', 'startCollectionOnly')
    .addItem('Run enrichment only', 'startEnrichmentOnly')
    .addItem('Run classification only', 'startClassificationOnly')
    .addItem('Retry incomplete sources', 'retryIncompleteSources')
    .addItem('Stop all tasks', 'stopAllPublicationTasks')
    .addToUi();
}
function asriSpreadsheet_() {
  const id = PropertiesService.getScriptProperties().getProperty(ASRI.SPREADSHEET_PROPERTY);
  const sheet = SpreadsheetApp.getActiveSpreadsheet() || (id ? SpreadsheetApp.openById(id) : null);
  if (!sheet) throw new Error('Run initializeAsri from the bound Google Sheet first');
  return sheet;
}
function asriSheet_(name) {
  const sheet = asriSpreadsheet_().getSheetByName(name), headers = ASRI.HEADERS[name];
  if (!sheet) throw new Error('Missing ' + name + ' sheet; run initializeAsri first');
  const actual = sheet.getRange(1, 1, 1, headers.length).getValues()[0];
  if (actual.some((value, index) => value !== headers[index])) throw new Error('Unexpected headers in ' + name);
  return sheet;
}
function initializeAsri() {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Another Asri operation is active');
  try {
    const spreadsheet = asriSpreadsheet_();
    // Validate every existing tab before modifying any tab.
    Object.keys(ASRI.HEADERS).forEach(name => {
      const sheet = spreadsheet.getSheetByName(name);
      if (sheet && sheet.getLastRow()) asriSheet_(name);
    });
    Object.keys(ASRI.HEADERS).forEach(name => {
      const sheet = spreadsheet.getSheetByName(name) || spreadsheet.insertSheet(name);
      if (!sheet.getLastRow()) sheet.getRange(1, 1, 1, ASRI.HEADERS[name].length).setValues([ASRI.HEADERS[name]]);
      sheet.setFrozenRows(1);
    });
    const settings = asriSheet_('Settings');
    if (settings.getLastRow() === 1) settings.getRange(2, 1, ASRI_DEFAULT_SETTINGS.length, 3).setValues(ASRI_DEFAULT_SETTINGS);
    PropertiesService.getScriptProperties().setProperty(ASRI.SPREADSHEET_PROPERTY, spreadsheet.getId());
    return {spreadsheetId: spreadsheet.getId(), version: ASRI.VERSION};
  } finally { lock.releaseLock(); }
}
function asriRows_(name) {
  const sheet = asriSheet_(name);
  return sheet.getLastRow() < 2 ? [] : sheet.getRange(2, 1, sheet.getLastRow() - 1, ASRI.HEADERS[name].length).getValues();
}
function asriSources_() {
  const seen = new Set();
  return asriRows_('Sources').filter(row => asriBool_(row[0])).map(row => {
    const source = {id: asriText_(row[1]), name: asriText_(row[2]), type: asriText_(row[3]).toUpperCase(), url: asriUrl_(row[4])};
    if (!source.id || !source.name || !source.url) throw new Error('Enabled source requires ID, name, and URL');
    if (seen.has(source.id)) throw new Error('Duplicate enabled Source ID: ' + source.id);
    if (!['JSON', 'RSS', 'HTML'].includes(source.type)) throw new Error('Unsupported source type: ' + source.type);
    seen.add(source.id);
    return source;
  });
}
function installAsriDailyTrigger() {
  const settings = Object.fromEntries(asriRows_('Settings').map(row => [row[0], row[1]]));
  const hour = Number(settings['Daily trigger hour']), timeZone = asriText_(settings['Time zone']);
  if (!Number.isInteger(hour) || hour < 0 || hour > 23 || !timeZone) throw new Error('Invalid daily trigger settings');
  // Build first so invalid time zones cannot remove a working schedule.
  const trigger = ScriptApp.newTrigger('runAsriScan').timeBased().atHour(hour).everyDays(1).inTimezone(timeZone).create();
  ScriptApp.getProjectTriggers().filter(item => item.getHandlerFunction() === 'runAsriScan' && item.getUniqueId() !== trigger.getUniqueId())
    .forEach(item => ScriptApp.deleteTrigger(item));
  return trigger.getUniqueId();
}
function removeAsriDailyTrigger() {
  const triggers = ScriptApp.getProjectTriggers().filter(item => item.getHandlerFunction() === 'runAsriScan');
  triggers.forEach(item => ScriptApp.deleteTrigger(item));
  return triggers.length;
}
