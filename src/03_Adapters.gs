// Source dispatch and RSS parsing derive from JobHunter; domain filters are removed.
function asriFetchText_(url) {
  const response = UrlFetchApp.fetch(asriUrl_(url), {
    muteHttpExceptions: true, followRedirects: true, headers: {'User-Agent': 'AsriAgent/0.1'}
  });
  const code = response.getResponseCode();
  if (code < 200 || code >= 300) throw new Error('HTTP ' + code);
  return response.getContentText();
}
function asriParseJson_(data) {
  const rows = Array.isArray(data) ? data : data && (data.items || data.results || data.data);
  if (!Array.isArray(rows)) throw new Error('JSON feed requires an array or items/results/data array');
  return rows.slice(0, ASRI.MAX_ITEMS_PER_SOURCE).map(item => {
    if (!item || typeof item !== 'object' || Array.isArray(item)) throw new Error('JSON feed contains an invalid item');
    return {id: item.id, title: item.title || item.name, url: item.url || item.link, content: item.content || item.description || ''};
  });
}
function asriParseRss_(xml) {
  const root = XmlService.parse(xml).getRootElement(), channel = root.getChild('channel');
  if (root.getName() !== 'rss' || !channel) throw new Error('Expected RSS 2.0 feed; Atom needs a dedicated adapter');
  return channel.getChildren('item').slice(0, ASRI.MAX_ITEMS_PER_SOURCE).map(item => {
    const value = name => { const child = item.getChild(name); return child ? child.getText() : ''; };
    return {id: value('guid'), title: value('title'), url: value('link'), content: value('description')};
  });
}
function asriParseHtml_(html, source) {
  throw new Error('HTML adapter pending scrape target: ' + source.id);
}
function asriAcquire_(source) {
  // Do not fetch a website until its extraction contract exists.
  if (source.type === 'HTML') return asriParseHtml_('', source);
  const text = asriFetchText_(source.url);
  if (source.type === 'JSON') return asriParseJson_(JSON.parse(text));
  if (source.type === 'RSS') return asriParseRss_(text);
  throw new Error('Unsupported source type: ' + source.type);
}
