const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

function menuHarness(id = 'REPLACE_WITH_ASRI_OUTPUT_ID') {
  const entries = [], calls = [], alerts = [], toasts = [], requests = [], dialogs = [];
  const ui = {
    ButtonSet: {OK: 'OK'},
    alert: (...args) => alerts.push(args),
    showModalDialog: (content, title) => dialogs.push({html: content.html, title}),
    createMenu: title => {
      const menu = {
        addItem: (label, handler) => { entries.push({title, label, handler}); return menu; },
        addSeparator: () => menu, addSubMenu: () => menu, addToUi: () => calls.push('menu')
      };
      return menu;
    }
  };
  const book = {getId: () => id, toast: (...args) => toasts.push(args), getSheetByName: () => null};
  const runtime = {formatAsriTimestamp: value => require('./date-mock').formatDate(new Date(value),'Asia/Jerusalem','dd/MM/yy HH:mm')};
  for (const method of ['startPublicationPipeline', 'runPublicationPipeline', 'startEnrichmentAndClassification', 'classifyAvailablePublications',
    'classifyAndPublishPublications', 'retryIncompleteSources', 'initializePublications', 'cleanPublicationNames', 'verifyPublicationLogging', 'runEnrichmentAndClassification', 'retryPendingPublicationNewsletter']) {
    runtime[method] = () => { calls.push(method); return {pending: 2}; };
  }
  const responses = [];
  const context = vm.createContext({SpreadsheetApp: {getActiveSpreadsheet: () => book, getUi: () => ui}, AsriRuntime: runtime,
    ASRI_MENU_RUNTIME_ID: 'runtime-script', ScriptApp: {getScriptId: () => 'menu-script', getOAuthToken: () => 'test-only-token'},
    UrlFetchApp: {fetch: (url, options) => { requests.push({url, options}); const response = responses.shift();
      if (!response) throw new Error('Unexpected status request');
      return {getResponseCode: () => response.code || 200, getContentText: () => JSON.stringify(response.body)};
    }},
    HtmlService: {createHtmlOutput: html => { const output = {html, setWidth: () => output, setHeight: () => output}; return output; }}
  });
  for (const file of ['Menu.gs', 'Running.gs']) vm.runInContext(fs.readFileSync(path.join(__dirname, '../menu', file), 'utf8'), context);
  return {context, entries, calls, alerts, toasts, book, runtime, requests, responses, dialogs};
}

test('opening menu offers callable tasks without starting work or scheduling triggers', () => {
  const h = menuHarness();
  h.context.onOpen();
  assert.equal(h.entries.length, 10);
  for (const entry of h.entries) assert.equal(typeof h.context[entry.handler], 'function');
  assert.deepEqual(h.calls, ['menu']);
  assert.equal(h.toasts.length, 0);
});

test('manual tasks delegate once to shared runtime and report results', () => {
  const h = menuHarness();
  const tasks = {
    asriMenuCollect: 'startPublicationPipeline', asriMenuEnrich: 'startEnrichmentAndClassification',
    asriMenuSnapshot: 'classifyAvailablePublications', asriMenuPublish: 'classifyAndPublishPublications',
    asriMenuRetry: 'retryIncompleteSources', asriMenuInitialize: 'initializePublications',
    asriMenuCleanNames: 'cleanPublicationNames', asriMenuVerifyLogs: 'verifyPublicationLogging'
  };
  for (const handler of Object.keys(tasks)) h.context[handler]();
  assert.deepEqual(h.calls, Object.values(tasks));
  assert.equal(h.toasts.length, 8);
  assert.equal(h.alerts.length, 8);
  assert.ok(h.alerts.every(alert => alert[1] === 'pending: 2'));
});

test('wrong workbook blocks menu and every callback before accessing runtime', () => {
  const h = menuHarness('sources-workbook');
  for (const handler of ['onOpen', 'asriMenuStatus', 'asriMenuRunning', 'asriMenuCollect', 'asriMenuEnrich', 'asriMenuSnapshot',
    'asriMenuPublish', 'asriMenuRetry', 'asriMenuInitialize', 'asriMenuCleanNames', 'asriMenuVerifyLogs']) {
    assert.throws(() => h.context[handler](), /only in Asri Publications/);
  }
  assert.deepEqual(h.calls, []);
  assert.equal(h.toasts.length, 0);
});

test('queued manual job dialog reports acceptance and progress rather than completion', () => {
  const h = menuHarness();
  h.runtime.startEnrichmentAndClassification = () => ({status:'Queued',message:'Check RunStatus.'});
  h.context.asriMenuEnrich();
  assert.equal(h.alerts[0][0],'Enrichment and classification queued');
  assert.match(h.alerts[0][1],/Check RunStatus/);
});

test('collection menu reports automatic enrichment continuation without claiming the flow finished',()=>{
 const h=menuHarness();h.runtime.startPublicationPipeline=()=>({phase:'Enrichment',result:{pending:2}});
 h.context.asriMenuCollect();assert.equal(h.alerts[0][0],'Publication pipeline continuing automatically');
 assert.match(h.alerts[0][1],/Enrichment/);assert.match(h.alerts[0][1],/"pending":2/);
});
test('collection menu never reports completion when a saved-data job blocks scraping',()=>{
 const h=menuHarness();h.runtime.startPublicationPipeline=()=>({manualJob:true});h.context.asriMenuCollect();
 assert.equal(h.alerts[0][0],'Publication pipeline waiting for saved-data job');
 h.runtime.startPublicationPipeline=()=>({status:'Queued',manualJob:true,message:'No sources were scanned in this invocation.'});
 h.context.asriMenuCollect();assert.equal(h.alerts[1][0],'Publication pipeline queued');
 assert.match(h.alerts[1][1],/No sources were scanned/);
});

test('running viewer paginates both ASRI projects, excludes itself and escapes provider text', () => {
  const h = menuHarness();
  h.responses.push(
    {body: {processes: [{functionName: '<img onerror=x>', processStatus: 'RUNNING', processType: 'TIME_DRIVEN', startTime: '2026-09-27T12:00:00.123Z'}], nextPageToken: 'next&1'}},
    {body: {processes: [{functionName: 'waiting', processStatus: 'DELAYED'}, {functionName: 'finished', processStatus: 'COMPLETED'}]}},
    {body: {processes: [{functionName: 'asriMenuRunning', processStatus: 'RUNNING'}]}}
  );
  h.context.asriMenuRunning();
  assert.equal(h.requests.length, 3);
  assert.match(h.requests[0].url, /scriptId=runtime-script/);
  assert.match(h.requests[0].url, /scriptProcessFilter.statuses=RUNNING/);
  assert.match(h.requests[1].url, /pageToken=next%261/);
  assert.match(h.requests[2].url, /scriptId=menu-script/);
  assert.equal(h.requests[0].options.headers.Authorization, 'Bearer test-only-token');
  const html = h.dialogs[0].html;
  assert.match(html, /&lt;img onerror=x&gt;/);
  assert.doesNotMatch(html, /<img|finished|test-only-token|<strong>asriMenuRunning/);
  assert.match(html, /waiting/);
  assert.match(html, /Started: 27\/09\/26 15:00/);
  assert.match(html, /Asia\/Jerusalem/);
  assert.doesNotMatch(html, /2026-09-27T12:00:00.123Z/);
  assert.match(html, /Started: Unknown/);
  assert.match(html, /No running, paused, or delayed scripts reported/);
  assert.deepEqual(h.calls, []);
});

test('unavailable execution API is unknown, not idle, and preserves working project results', () => {
  const h = menuHarness();
  h.responses.push({code: 403, body: {error: {message: 'private error detail'}}},
    {body: {processes: [{functionName: 'asriMenuCollect', processStatus: 'RUNNING'}]}});
  h.context.asriMenuRunning();
  const html = h.dialogs[0].html;
  assert.match(html, /HTTP 403/);
  assert.match(html, /asriMenuCollect/);
  assert.match(html, /runtime-script\/executions/);
  assert.doesNotMatch(html, /No running|private error detail/);
});

test('empty execution response means idle and repeated pagination stops', () => {
  const h = menuHarness();
  h.responses.push({body: {}}, {body: {}});
  h.context.asriMenuRunning();
  assert.equal(h.dialogs[0].html.match(/No running, paused, or delayed scripts reported/g).length, 2);
  h.responses.push({body: {nextPageToken: 'same'}}, {body: {nextPageToken: 'same'}});
  assert.throws(() => h.context.asriMenuProcesses_('runtime-script'), /Repeated execution-status page/);
});

test('busy or failed task explains error and preserves failed execution outcome', () => {
  const h = menuHarness();
  h.runtime.startPublicationPipeline = () => { throw new Error('Asri publication operation active; retry after this invocation'); };
  assert.throws(() => h.context.asriMenuCollect(), /operation active/);
  assert.match(h.alerts[0][0], /failed/);
  assert.match(h.alerts[0][1], /retry after this invocation/);
  assert.equal(h.alerts.length, 1);
});

test('run status displays read-only progress and missing status guidance', () => {
  const h = menuHarness();
  h.context.asriMenuStatus();
  assert.match(h.alerts[0][1], /No run status yet/);
  h.book.getSheetByName = name => {
    assert.equal(name, 'RunStatus');
    return {getLastRow: () => 2, getRange: (...args) => {
      assert.deepEqual(args, [2, 1, 1, 3]);
      return {getDisplayValues: () => [['Phase', 'Collection', '3 unfinished sources']]};
    }};
  };
  h.context.asriMenuStatus();
  assert.equal(h.alerts[1][1], 'Phase: Collection\n3 unfinished sources');
  assert.deepEqual(h.calls, []);
});

test('bound cleanup trigger forwards to shared runtime without opening a dialog or starting collection', () => {
  const h = menuHarness();
  h.runtime.refreshPublicationActivity = () => { h.calls.push('refreshPublicationActivity'); return {active:false}; };
  assert.equal(h.context.refreshPublicationActivity().active, false);
  assert.deepEqual(h.calls, ['refreshPublicationActivity']);
  assert.equal(h.alerts.length, 0); assert.equal(h.toasts.length, 0);
});

test('manual continuation forwards to shared runtime without a dialog',()=>{
 const h=menuHarness();h.context.runEnrichmentAndClassification();
 assert.deepEqual(h.calls,['runEnrichmentAndClassification']);assert.equal(h.alerts.length,0);
 h.context.retryPendingPublicationNewsletter();assert.equal(h.calls.at(-1),'retryPendingPublicationNewsletter');
 assert.equal(h.alerts.length,0);
 h.context.runPublicationPipeline();assert.equal(h.calls.at(-1),'runPublicationPipeline');
 assert.equal(h.alerts.length,0);
});
