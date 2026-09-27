const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const crypto = require('node:crypto');
const {formatDate} = require('./date-mock');

const root = path.resolve(__dirname, '..');
function harness() {
  let clock = 1000000, released = 0, locked = false, fetches = 0;
  const properties = new Map(), sheets = new Map(), responses = new Map();
  class Sheet {
    constructor() { this.rows = []; }
    getLastRow() { return this.rows.length; }
    setFrozenRows() {}
    appendRow(row) { this.rows.push([...row]); }
    getRange(row, column, height, width) {
      return {
        getValues: () => Array.from({length: height}, (_, i) => Array.from({length: width}, (_, j) => this.rows[row - 1 + i]?.[column - 1 + j] ?? '')),
        setValues: values => values.forEach((value, i) => {
          this.rows[row - 1 + i] ||= [];
          value.forEach((cell, j) => { this.rows[row - 1 + i][column - 1 + j] = cell; });
        })
      };
    }
  }
  const spreadsheet = {
    getId: () => 'test-sheet', getSheetByName: name => sheets.get(name),
    insertSheet: name => { const sheet = new Sheet(); sheets.set(name, sheet); return sheet; }
  };
  const context = vm.createContext({
    Date: class extends Date {
      constructor(...args) { super(...(args.length ? args : [clock])); }
      static now() { return clock; }
    },
    Utilities: {formatDate,
      DigestAlgorithm: {SHA_256: 'SHA_256'}, Charset: {UTF_8: 'UTF_8'}, getUuid: () => crypto.randomUUID(),
      computeDigest: (_, value) => [...crypto.createHash('sha256').update(value).digest()].map(byte => byte > 127 ? byte - 256 : byte)
    },
    PropertiesService: {getScriptProperties: () => ({getProperty: key => properties.get(key) ?? null, setProperty: (key, value) => properties.set(key, value)})},
    LockService: {getScriptLock: () => ({tryLock: () => !locked, releaseLock: () => released++})},
    SpreadsheetApp: {getActiveSpreadsheet: () => spreadsheet, openById: () => spreadsheet},
    UrlFetchApp: {fetch: url => {
      fetches++;
      const response = responses.get(url);
      if (!response) throw new Error('Unexpected fetch');
      clock += response.duration || 0;
      return {getResponseCode: () => response.code ?? 200, getContentText: () => response.body};
    }}
  });
  for (const filename of fs.readdirSync(path.join(root, 'src')).filter(name => name.endsWith('.gs')).sort()) {
    vm.runInContext(fs.readFileSync(path.join(root, 'src', filename), 'utf8'), context, {filename});
  }
  context.initializeAsri();
  return {context, sheets, responses, properties, releaseCount: () => released, fetchCount: () => fetches, lock: () => { locked = true; },
    source: (id, type = 'JSON', enabled = true) => {
      const url = 'https://example.test/' + id;
      sheets.get('Sources').appendRow([enabled, id, id, type, url]);
      return url;
    }
  };
}

test('initialization is repeatable and preserves configured sources and user data', () => {
  const h = harness();
  h.source('news');
  h.sheets.get('Settings').rows[2][1] = 9;
  h.context.initializeAsri();
  assert.equal(h.sheets.get('Sources').rows.length, 2);
  assert.equal(h.sheets.get('Settings').rows[2][1], 9);
  assert.equal(h.properties.get('ASRI_SPREADSHEET_ID'), 'test-sheet');
  assert.equal(h.fetchCount(), 0);
});

test('conflicting headers block initialization without rewriting data', () => {
  const h = harness(), records = h.sheets.get('Records');
  records.rows[0][0] = 'Custom ID';
  const before = JSON.stringify(records.rows);
  assert.throws(() => h.context.initializeAsri(), /Unexpected headers/);
  assert.equal(JSON.stringify(records.rows), before);
  assert.equal(h.releaseCount(), 2);
});

test('empty source sheet gives explicit No sources outcome without HTTP requests', () => {
  const h = harness(), result = h.context.runAsriScan();
  assert.equal(result.status, 'No sources');
  assert.equal(result.summary.scanned, 0);
  assert.equal(h.fetchCount(), 0);
});

test('repeat scans refresh records, preserve review fields, and detect content changes', () => {
  const h = harness(), url = h.source('news');
  const item = {id: 0, title: '=Formula', url: 'https://example.test/item?q=1#section', content: '+Text'};
  h.responses.set(url, {body: JSON.stringify({items: [item, item]})});
  assert.equal(h.context.runAsriScan().summary.added, 1);
  const rows = h.sheets.get('Records').rows, firstFound = rows[1][3], identity = rows[1][0];
  rows[1][10] = 'Reviewed'; rows[1][11] = "'@keep";
  assert.equal(rows[1][5], "'=Formula");
  assert.equal(h.context.runAsriScan().summary.unchanged, 1);
  h.responses.set(url, {body: JSON.stringify([Object.assign({}, item, {content: 'Changed'})])});
  assert.equal(h.context.runAsriScan().summary.updated, 1);
  assert.equal(rows.length, 2);
  assert.equal(rows[1][0], identity);
  assert.equal(rows[1][3], firstFound);
  assert.equal(rows[1][10], 'Reviewed');
  assert.equal(h.context.asriRowToRecord_(rows[1]).notes, '@keep');
});

test('formula markers and existing apostrophes round-trip as literal text', () => {
  const h = harness();
  for (const text of ['=IMPORTXML("x")', '+1', '-1', '@x', "'=Original", "''Original", 'ordinary']) {
    assert.equal(h.context.asriUnliteral_(h.context.asriLiteral_(text)), text);
  }
});

test('identity stays source-specific and preserves meaningful URL queries', () => {
  const h = harness(), raw = {title: 'Item', url: 'https://example.test/items?category=one#top'};
  const a = h.context.asriNormalize_(raw, {id: 'a'}, new Date());
  const b = h.context.asriNormalize_(raw, {id: 'b'}, new Date());
  const c = h.context.asriNormalize_({...raw, url: 'https://example.test/items?category=two'}, {id: 'a'}, new Date());
  assert.notEqual(a.recordId, b.recordId);
  assert.notEqual(a.recordId, c.recordId);
  assert.equal(a.url, 'https://example.test/items?category=one');
  assert.throws(() => h.context.asriNormalize_({title: 'Item'}, {id: 'a'}, new Date()), /ID or URL/);
  assert.throws(() => h.context.asriUrl_('javascript:alert(1)'), /HTTP/);
});

test('HTTP and malformed-record failures are isolated; valid later source still persists', () => {
  const h = harness();
  h.responses.set(h.source('broken-http'), {code: 503, body: ''});
  h.responses.set(h.source('broken-data'), {body: JSON.stringify([{id: 'ok', title: 'Item'}, {title: 'No identity'}])});
  h.responses.set(h.source('good'), {body: JSON.stringify([{id: 'one', title: 'Good'}])});
  const result = h.context.runAsriScan();
  assert.equal(result.status, 'Partial');
  assert.equal(result.summary.failed, 2);
  assert.equal(result.summary.added, 1);
  assert.equal(h.sheets.get('Records').rows.length, 2);
  assert.equal(h.releaseCount(), 2);
});

test('duplicate source IDs fail before any fetch and release lock', () => {
  const h = harness();
  h.source('same'); h.source('same');
  assert.throws(() => h.context.runAsriScan(), /Duplicate enabled Source ID/);
  assert.equal(h.fetchCount(), 0);
  assert.equal(h.releaseCount(), 2);
});

test('disabled and pending HTML sources make no HTTP requests', () => {
  const h = harness();
  h.source('disabled', 'JSON', false); h.source('pending', 'HTML');
  const result = h.context.runAsriScan();
  assert.equal(result.summary.scanned, 1);
  assert.equal(result.summary.failed, 1);
  assert.equal(h.fetchCount(), 0);
  assert.match(h.sheets.get('Logs').rows[1][8], /pending scrape target/);
});

test('runtime budget defers sources and next scan starts at saved cursor', () => {
  const h = harness(), a = h.source('a'), b = h.source('b');
  h.responses.set(a, {body: '[]', duration: 166000}); h.responses.set(b, {body: '[]'});
  const first = h.context.runAsriScan();
  assert.equal(first.summary.deferred, 1);
  assert.equal(h.properties.get('ASRI_SOURCE_CURSOR'), '1');
  h.context.runAsriScan();
  assert.equal(h.sheets.get('Logs').rows[3][2], 'b');
});

test('active lock prevents a scan without fetching or releasing someone else’s lock', () => {
  const h = harness(); h.lock();
  assert.throws(() => h.context.runAsriScan(), /Another Asri operation/);
  assert.equal(h.fetchCount(), 0);
  assert.equal(h.releaseCount(), 1);
});

test('storage failures propagate and release lock instead of reporting source success', () => {
  const h = harness(); h.responses.set(h.source('a'), {body: '[{"id":"a","title":"A"}]'});
  h.context.asriUpsert_ = () => { throw new Error('Storage unavailable'); };
  assert.throws(() => h.context.runAsriScan(), /Storage unavailable/);
  assert.equal(h.sheets.get('Logs').rows.length, 1);
  assert.equal(h.releaseCount(), 2);
});

test('JSON array contract rejects malformed envelopes and bounds acquisition', () => {
  const h = harness();
  assert.throws(() => h.context.asriParseJson_({data: {}}), /requires an array/);
  assert.throws(() => h.context.asriParseJson_([null]), /invalid item/);
  assert.equal(h.context.asriParseJson_(Array.from({length: 250}, (_, id) => ({id, title: 'Item'}))).length, 200);
});

test('RSS maps XML service elements into generic records and rejects Atom', () => {
  const h = harness();
  const item = {getChild: name => ({getText: () => ({guid: 'one', title: 'News', link: 'https://example.test/one', description: 'Text'})[name]})};
  h.context.XmlService = {parse: () => ({getRootElement: () => ({getName: () => 'rss', getChild: () => ({getChildren: () => [item]})})})};
  const record = h.context.asriParseRss_('<rss/>')[0];
  assert.equal(record.id, 'one'); assert.equal(record.title, 'News');
  h.context.XmlService.parse = () => ({getRootElement: () => ({getName: () => 'feed', getChild: () => null})});
  assert.throws(() => h.context.asriParseRss_('<feed/>'), /RSS 2.0/);
});

test('deployment manifest permits newsletter sending without inbox access or inherited bindings', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'appsscript.json'), 'utf8'));
  assert.equal(manifest.runtimeVersion, 'V8');
  assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/script.send_mail'));
  assert.ok(manifest.oauthScopes.includes('https://www.googleapis.com/auth/userinfo.email'));
  assert.equal(manifest.oauthScopes.some(scope => /gmail/.test(scope)), false);
  const bindingPath = path.join(root, '.clasp.json');
  if (fs.existsSync(bindingPath)) assert.equal(JSON.parse(fs.readFileSync(bindingPath, 'utf8')).scriptId, 'REPLACE_WITH_GOOGLE_RESOURCE_3_ID');
});

test('trigger replacement and removal preserve unrelated handlers', () => {
  const h = harness(), makeTrigger = (id, handler) => ({getUniqueId: () => id, getHandlerFunction: () => handler});
  let triggers = [makeTrigger('old', 'runAsriScan'), makeTrigger('other', 'unrelatedHandler')];
  const created = makeTrigger('new', 'runAsriScan');
  const builder = {
    timeBased() { return this; }, atHour(hour) { assert.equal(hour, 6); return this; }, everyDays(days) { assert.equal(days, 1); return this; },
    inTimezone(zone) { assert.equal(zone, 'Asia/Jerusalem'); return this; }, create() { triggers.push(created); return created; }
  };
  h.context.ScriptApp = {newTrigger: handler => { assert.equal(handler, 'runAsriScan'); return builder; },
    getProjectTriggers: () => triggers, deleteTrigger: trigger => { triggers = triggers.filter(item => item !== trigger); }};
  assert.equal(h.context.installAsriDailyTrigger(), 'new');
  assert.deepEqual(triggers.map(item => item.getUniqueId()), ['other', 'new']);
  assert.equal(h.context.removeAsriDailyTrigger(), 1);
  assert.deepEqual(triggers.map(item => item.getUniqueId()), ['other']);
});

test('invalid trigger settings leave existing schedule intact', () => {
  const h = harness(), triggers = [{getUniqueId: () => 'old', getHandlerFunction: () => 'runAsriScan'}];
  h.context.ScriptApp = {
    newTrigger: () => { throw new Error('Unexpected trigger creation'); }, getProjectTriggers: () => triggers,
    deleteTrigger: () => { throw new Error('Unexpected trigger deletion'); }
  };
  h.sheets.get('Settings').rows[2][1] = 25;
  assert.throws(() => h.context.installAsriDailyTrigger(), /Invalid daily trigger settings/);
  assert.equal(triggers.length, 1);
});
