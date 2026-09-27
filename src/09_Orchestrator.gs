// JobHunter's lock, source isolation, and runtime reserve adapted for generic records.
function runAsriScan() {
  if (pubTasksStopped_()) return pubStoppedResult_();
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) throw new Error('Another Asri operation is active');
  const started = Date.now(), runId = Utilities.getUuid();
  try {
    ['Settings', 'Sources', 'Records', 'Logs'].forEach(asriSheet_);
    const sources = asriSources_(), properties = PropertiesService.getScriptProperties();
    const saved = Number(properties.getProperty(ASRI.CURSOR_PROPERTY));
    const cursor = sources.length && Number.isInteger(saved) && saved >= 0 ? saved % sources.length : 0;
    const summary = {scanned: 0, failed: 0, deferred: 0, found: 0, added: 0, updated: 0, unchanged: 0};
    for (let step = 0; step < sources.length; step++) {
      if (pubTasksStopped_()) { summary.deferred = sources.length-step; break; }
      if (Date.now() - started >= ASRI.SCAN_BUDGET_MS - ASRI.SOURCE_RESERVE_MS) {
        summary.deferred = sources.length - step;
        break;
      }
      const index = (cursor + step) % sources.length, source = sources[index];
      let raw = [], records;
      // Acquisition failures are isolated. Storage/log failures stop the run.
      try {
        raw = asriAcquire_(source);
        const now = new Date();
        records = raw.map(record => asriNormalize_(record, source, now));
      } catch (error) {
        summary.failed++;
        asriLog_(runId, source.id, 'Failed', raw.length, null, error.message);
      }
      if (records) {
        const savedCounts = asriUpsert_(records);
        summary.found += records.length;
        ['added', 'updated', 'unchanged'].forEach(key => summary[key] += savedCounts[key]);
        asriLog_(runId, source.id, 'Success', records.length, savedCounts, '');
      }
      summary.scanned++;
      properties.setProperty(ASRI.CURSOR_PROPERTY, String((index + 1) % sources.length));
    }
    const status = pubTasksStopped_() ? 'Stopped' : !sources.length ? 'No sources' : summary.failed || summary.deferred ? 'Partial' : 'Success';
    asriLog_(runId, 'System', status, summary.found, summary, summary.deferred ? summary.deferred + ' sources deferred until next scan' : '');
    return {runId, status, summary};
  } finally { lock.releaseLock(); }
}
