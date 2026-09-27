function asriMenuEscape_(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}

function asriMenuProcesses_(scriptId) {
  const processes = [];
  const seenPages = new Set();
  let pageToken = '';
  do {
    const query = 'scriptId=' + encodeURIComponent(scriptId) + '&pageSize=50' +
      ['RUNNING', 'PAUSED', 'DELAYED'].map(status => '&scriptProcessFilter.statuses=' + status).join('') +
      (pageToken ? '&pageToken=' + encodeURIComponent(pageToken) : '');
    const response = UrlFetchApp.fetch('https://script.googleapis.com/v1/processes:listScriptProcesses?' + query, {
      headers: {Authorization: 'Bearer ' + ScriptApp.getOAuthToken()}, muteHttpExceptions: true
    });
    if (response.getResponseCode() !== 200) {
      let reason = '';
      try {
        const details = JSON.parse(response.getContentText()).error.details || [];
        reason = details.map(detail => detail.reason).filter(Boolean).join(', ');
      } catch (_) { /* The HTTP status remains sufficient when no structured error is supplied. */ }
      const explanation = reason === 'SERVICE_DISABLED' ? ' Apps Script API is disabled for the menu project.'
        : reason === 'ACCESS_TOKEN_SCOPE_INSUFFICIENT' ? ' Authorize execution-status access, then retry.' : '';
      throw new Error('Live execution status unavailable (HTTP ' + response.getResponseCode() + ').' + explanation + ' Open the execution dashboard below.');
    }
    const data = JSON.parse(response.getContentText());
    if (data.processes != null && !Array.isArray(data.processes)) throw new Error('Unexpected execution-status response.');
    processes.push(...(data.processes || []));
    pageToken = data.nextPageToken || '';
    if (pageToken && seenPages.has(pageToken)) throw new Error('Repeated execution-status page. Open the execution dashboard below.');
    if (pageToken) seenPages.add(pageToken);
    if (processes.length >= 500 && pageToken) throw new Error('Too many active executions to list. Open the execution dashboard below.');
  } while (pageToken);
  return processes.filter(p => ['RUNNING', 'PAUSED', 'DELAYED'].includes(p.processStatus) && p.functionName !== 'asriMenuRunning');
}

function asriMenuRunningHtml_() {
  const projects = [
    {name: 'Publication scraper', id: ASRI_MENU_RUNTIME_ID},
    {name: 'Workbook manual tasks', id: ScriptApp.getScriptId()}
  ];
  const checked = new Date();
  let html = '<!doctype html><html><head><base target="_blank"><style>body{font:14px Arial,sans-serif;line-height:1.5;margin:20px;color:#202124}h2{font-size:17px}li{margin-bottom:12px}.note{color:#5f6368}a{color:#174ea6}</style></head><body>' +
    '<p class="note">Checked ' + asriMenuEscape_(AsriRuntime.formatAsriTimestamp(checked.getTime())) + ' (Asia/Jerusalem). Reopen this option to refresh. Google may take a moment to update execution status.</p>';
  for (const project of projects) {
    html += '<h2>' + asriMenuEscape_(project.name) + '</h2>';
    try {
      const processes = asriMenuProcesses_(project.id);
      html += processes.length ? '<ul>' + processes.map(p => {
        const started = new Date(p.startTime), elapsed = Math.max(0, Math.floor((checked - started) / 1000));
        return '<li><strong>' + asriMenuEscape_(p.functionName || 'Unnamed function') + '</strong> — ' + asriMenuEscape_(p.processStatus) +
          '<br>Started: ' + asriMenuEscape_(Number.isFinite(started.getTime()) ? AsriRuntime.formatAsriTimestamp(started.getTime()) : 'Unknown') +
          '<br>Elapsed: ' + (Number.isFinite(elapsed) ? elapsed + ' seconds' : 'Unknown') +
          ' · Type: ' + asriMenuEscape_(p.processType || 'Unknown') + '</li>';
      }).join('') + '</ul>' : '<p>No running, paused, or delayed scripts reported.</p>';
    } catch (error) { html += '<p>' + asriMenuEscape_(error.message || 'Live status unavailable.') + '</p>'; }
    html += '<p><a href="https://script.google.com/home/projects/' + encodeURIComponent(project.id) + '/executions?authuser=asri-recipient-1%40example.invalid">Open ' + asriMenuEscape_(project.name) + ' executions</a></p>';
  }
  return html + '<p class="note">The status checker itself is excluded. Future scheduled triggers are not running executions.</p></body></html>';
}

function asriMenuRunning() {
  asriMenuBook_();
  SpreadsheetApp.getUi().showModalDialog(HtmlService.createHtmlOutput(asriMenuRunningHtml_()).setWidth(620).setHeight(520), 'ASRI running scripts');
}
