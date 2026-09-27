function asriRecordToRow_(record) {
  return [record.recordId, asriLiteral_(record.sourceId), asriLiteral_(record.externalId), asriRecordTimestamp_(record.firstFound), asriRecordTimestamp_(record.lastSeen),
    asriLiteral_(record.title), asriLiteral_(record.url), asriLiteral_(record.content), record.contentHash,
    record.change, asriLiteral_(record.status), asriLiteral_(record.notes)];
}
function asriRowToRecord_(row) {
  return {recordId: row[0], sourceId: asriUnliteral_(row[1]), externalId: asriUnliteral_(row[2]), firstFound: row[3], lastSeen: row[4],
    title: asriUnliteral_(row[5]), url: asriUnliteral_(row[6]), content: asriUnliteral_(row[7]), contentHash: row[8],
    change: row[9], status: asriUnliteral_(row[10]), notes: asriUnliteral_(row[11])};
}
function asriUpsert_(records) {
  const sheet = asriSheet_('Records'), rows = asriRows_('Records'), positions = new Map();
  rows.forEach((row, index) => positions.set(row[0], index));
  const summary = {added: 0, updated: 0, unchanged: 0}, seen = new Set(), updates = [];
  records.forEach(record => {
    if (seen.has(record.recordId)) return;
    seen.add(record.recordId);
    const index = positions.get(record.recordId);
    if (index === undefined) {
      summary.added++;
      updates.push({index: rows.length, row: asriRecordToRow_(record)});
      rows.push(updates[updates.length - 1].row);
    } else {
      const old = asriRowToRecord_(rows[index]);
      const changed = old.contentHash !== record.contentHash;
      const merged = Object.assign({}, record, {firstFound: old.firstFound, status: old.status, notes: old.notes, change: changed ? 'Updated' : 'Unchanged'});
      summary[changed ? 'updated' : 'unchanged']++;
      updates.push({index, row: asriRecordToRow_(merged)});
    }
  });
  updates.forEach(update => sheet.getRange(update.index + 2, 1, 1, ASRI.HEADERS.Records.length).setValues([update.row]));
  return summary;
}
function asriLog_(runId, sourceId, status, found, summary, error) {
  const counts = summary || {};
  asriSheet_('Logs').appendRow([formatAsriTimestamp(), runId, asriLiteral_(sourceId), status, found || 0,
    counts.added || 0, counts.updated || 0, counts.unchanged || 0, asriLiteral_(error || '')]);
}
