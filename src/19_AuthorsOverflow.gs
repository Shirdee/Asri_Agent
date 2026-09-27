// Approved optional full-author storage; existing column order remains unchanged.
let pubOverflowCache_ = null;
let pubOverflowPending_ = new Map();
function pubOverflowReference_(cell) {
  if (!String(cell).startsWith('[ASRI AuthorsOverflow ')) return null;
  const match = String(cell).match(/^\[ASRI AuthorsOverflow (\{[^\n]+\})\]\n/);
  if (!match) throw new Error('Malformed full author list reference');
  const reference = JSON.parse(match[1]);
  if (typeof reference.key !== 'string' || !/^[a-f0-9]{64}$/.test(reference.hash) || !Number.isInteger(reference.count) || reference.count < 1) throw new Error('Invalid full author list reference');
  return reference;
}
function pubAuthorsCell_(p,force) {
  const text = pubNameCell_(p.authors);
  if (text.length <= 49000 && !force) return text;
  const reference = {key:p.key,hash:asriHash_(text),count:p.authors.length};
  pubOverflowPending_.set(reference.key + '|' + reference.hash,{reference,authors:p.authors.slice()});
  return '[ASRI AuthorsOverflow ' + JSON.stringify(reference) + ']\n'
    + 'PREVIEW ONLY — complete ' + reference.count + '-author list in AuthorsOverflow\n' + p.authors.slice(0,100).join('\n').slice(0,10000);
}
function pubOverflowLists_() {
  if (pubOverflowCache_) return pubOverflowCache_;
  pubOverflowCache_ = new Map();
  const sheet = pubBook_().getSheetByName('AuthorsOverflow');
  if (!sheet || !sheet.getLastRow()) return pubOverflowCache_;
  const rows = pubRows_('AuthorsOverflow');
  rows.forEach(row => {
    const r = row.map(asriUnliteral_), key = r[0] + '|' + r[1], chunk = Number(r[2]), count = Number(r[4]);
    if (!/^[a-f0-9]{64}$/.test(r[1]) || !Number.isInteger(chunk) || chunk < 1 || !Number.isInteger(count) || count < 1) throw new Error('Invalid full author list chunk');
    const list = pubOverflowCache_.get(key) || {reference:{key:r[0],hash:r[1],count},chunks:new Map()};
    if (list.reference.count !== count || list.chunks.has(chunk)) throw new Error('Conflicting full author list chunks');
    list.chunks.set(chunk,r[3]);pubOverflowCache_.set(key,list);
  });
  return pubOverflowCache_;
}
function pubAuthorsFromCell_(key,cell) {
  const reference = pubOverflowReference_(cell);
  if (!reference) return pubNamesFromCell_(cell);
  if (reference.key !== key) throw new Error('Full author list publication identity mismatch');
  const id = key + '|' + reference.hash, pending = pubOverflowPending_.get(id);
  if (pending) return pending.authors.slice();
  const list = pubOverflowLists_().get(id);
  if (!list || list.reference.count !== reference.count) throw new Error('Full author list unavailable; refusing preview as complete authors');
  const parts = [...list.chunks].sort((a,b) => a[0]-b[0]);
  if (parts.some((part,i) => part[0] !== i+1)) throw new Error('Incomplete full author list chunks');
  const text = parts.map(part => part[1]).join('\n'), authors = pubNamesFromCell_(text);
  if (authors.length !== reference.count || asriHash_(text) !== reference.hash) throw new Error('Full author list integrity mismatch');
  return authors;
}
function pubPersistAuthorsOverflow_() {
  if (!pubOverflowPending_.size) return;
  const known = pubOverflowLists_(), rows = [];
  [...pubOverflowPending_].forEach(([id,{reference,authors}]) => {
    if (known.has(id)) {
      // Check the stored list; interruption must not make a partial append look complete.
      const pending = pubOverflowPending_.get(id);pubOverflowPending_.delete(id);
      try { pubAuthorsFromCell_(reference.key,'[ASRI AuthorsOverflow ' + JSON.stringify(reference) + ']\n'); }
      finally { pubOverflowPending_.set(id,pending); }
      return;
    }
    let names = [], length = 0, chunk = 1;
    const emit = () => {if (names.length) rows.push([reference.key,reference.hash,chunk++,names.join('\n'),reference.count]);names=[];length=0;};
    authors.forEach(name => {
      if (name.length > 40000) throw new Error('Individual author name exceeds overflow chunk capacity');
      if (length + name.length + (names.length ? 1 : 0) > 40000) emit();
      length += name.length + (names.length ? 1 : 0);names.push(name);
    });emit();
  });
  if (rows.length) {
    const sheet = pubBook_().getSheetByName('AuthorsOverflow') || pubBook_().insertSheet('AuthorsOverflow');
    if (!sheet.getLastRow()) sheet.getRange(1,1,1,ASRI_PUB.HEADERS.AuthorsOverflow.length).setValues([ASRI_PUB.HEADERS.AuthorsOverflow]);
    pubSheet_('AuthorsOverflow');
    if (sheet.getLastRow()+rows.length > sheet.getMaxRows()) sheet.insertRowsAfter(sheet.getMaxRows(),sheet.getLastRow()+rows.length-sheet.getMaxRows());
    sheet.getRange(sheet.getLastRow()+1,1,rows.length,5).setNumberFormat('@').setValues(rows.map(row => row.map(asriLiteral_)));
    SpreadsheetApp.flush();pubOverflowCache_ = null;
  }
  // Full data is durable before publication writes. Old hashes/chunks are retained.
  const pending = pubOverflowPending_;pubOverflowPending_ = new Map();
  pending.forEach(({reference}) => pubAuthorsFromCell_(reference.key,'[ASRI AuthorsOverflow ' + JSON.stringify(reference) + ']\n'));
}
