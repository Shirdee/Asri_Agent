// Technion CRIS (Elsevier Pure) and ORCID public-record adapters.
// CRIS HTML profiles return HTTP 403 and robots.txt disallows the RSS feeds, so CRIS uses the
// public OAI-PMH endpoint built for harvesting. ORCID uses the free unauthenticated public API.
const ASRI_CRIS = Object.freeze({
  ORIGIN: 'https://cris.technion.ac.il',
  OAI: 'https://cris.technion.ac.il/ws/oai',
  PERSONS_PROPERTY: 'ASRI_CRIS_PERSONS',
  CRAWL_DELAY_MS: 5000,
  CACHE_SECONDS: 21600,
  CACHE_CHUNK: 30000
});
let pubCrisPageMemo_ = new Map(), pubCrisRejected_ = new Set(), pubCrisLastFetch_ = 0;

function pubXmlText_(value) {
  return String(value || '').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n)))
    .replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&');
}
function pubXmlFirst_(xml, pattern) { const match = xml.match(pattern); return match ? pubXmlText_(match[1]).trim() : ''; }
function pubNameTokens_(name) {
  return asriText_(name).normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().split(/[^a-z֐-׿]+/).filter(t => t.length > 1);
}

// Catalog CRIS URLs use the portal slug (/en/persons/<slug>/); a UUID URL is also accepted.
function pubCrisSlug_(url) {
  const match = asriText_(url).match(/\/persons\/([^/?#]+)/i);
  if (!match) throw new Error('CRIS person slug missing from catalog URL');
  return decodeURIComponent(match[1]).toLowerCase();
}
function pubCrisPersons_() {
  const raw = PropertiesService.getScriptProperties().getProperty(ASRI_CRIS.PERSONS_PROPERTY);
  const persons = raw ? JSON.parse(raw) : {};
  if (!persons || typeof persons !== 'object' || Array.isArray(persons)) throw new Error('Invalid CRIS person mapping');
  return persons;
}
// A Pure person UUID redirects to its portal slug. Only an exact slug match binds the UUID to a member.
function pubCrisVerifyPerson_(uuid, slug) {
  const persons = pubCrisPersons_();
  if (persons[uuid]) return persons[uuid] === slug;
  const cache = typeof CacheService !== 'undefined' ? CacheService.getScriptCache() : null, rejectKey = 'cris-person-' + uuid;
  if (pubCrisRejected_.has(uuid) || cache && cache.get(rejectKey)) return false;
  pubCrisPause_();
  let response;
  try { response = UrlFetchApp.fetch(ASRI_CRIS.ORIGIN + '/en/persons/' + uuid + '/', {muteHttpExceptions:true, followRedirects:false, headers:{'User-Agent':'AsriAgent/0.2 (publication metadata collection)'}}); }
  catch (_) { const error = new Error('Technion CRIS request interrupted'); error.retryable = true; throw error; }
  const headers = response.getAllHeaders ? response.getAllHeaders() : {}, location = headers.Location || headers.location || '';
  const target = [301,302,303,307,308].includes(response.getResponseCode()) && String(location).match(/\/persons\/([^/?#]+)\/?$/);
  const resolved = target ? decodeURIComponent(target[1]).toLowerCase() : '';
  if (resolved === slug) {
    persons[uuid] = slug;
    PropertiesService.getScriptProperties().setProperty(ASRI_CRIS.PERSONS_PROPERTY, JSON.stringify(persons));
    return true;
  }
  pubCrisRejected_.add(uuid);
  if (cache) cache.put(rejectKey, '1', ASRI_CRIS.CACHE_SECONDS);
  return false;
}
function pubCrisPause_() {
  // robots.txt asks for a five-second crawl delay; cached pages make later members cheap.
  const wait = pubCrisLastFetch_ + ASRI_CRIS.CRAWL_DELAY_MS - Date.now();
  if (pubCrisLastFetch_ && wait > 0) Utilities.sleep(wait);
  pubCrisLastFetch_ = Date.now();
}

function pubCrisType_(genre) {
  const parts = asriText_(genre).replace(/\?/g, '').split('.').filter(Boolean), family = parts[parts.length-2] || '', leaf = parts[parts.length-1] || '';
  if (family === 'contributiontojournal' && leaf === 'article') return 'journal-article';
  if (family === 'contributiontoconference') return 'conference-' + leaf;
  return leaf || 'Unknown';
}
// Parse only bibliographic fields. Pure also exports staff email roles, which are never retained.
function pubCrisRecord_(xml) {
  if (/<header\b[^>]*status=["']deleted["']/.test(xml)) return null;
  const host = (xml.match(/<mods:relatedItem\b[^>]*type=["']host["'][^>]*>[\s\S]*?<\/mods:relatedItem>/g) || []);
  const own = xml.replace(/<mods:relatedItem\b[\s\S]*?<\/mods:relatedItem>/g, '');
  const uuid = pubXmlFirst_(own, /<mods:identifier type="pure\/uuid">([^<]+)</);
  const title = pubXmlFirst_(own, /<mods:titleInfo\b[^>]*>\s*<mods:title>([\s\S]*?)<\/mods:title>/);
  if (!uuid || !title) return null;
  const names = (own.match(/<mods:name type="personal"[\s\S]*?<\/mods:name>/g) || []).map(name => ({
    given:pubXmlFirst_(name, /<mods:namePart type="given">([^<]*)</), family:pubXmlFirst_(name, /<mods:namePart type="family">([^<]*)</),
    uuid:pubXmlFirst_(name, /<mods:nameIdentifier type="pure\/uuid">([^<]+)</), orcid:pubXmlFirst_(name, /<mods:nameIdentifier type="orcid"[^>]*>([^<]+)</),
    author:/authority="pure\/role">author</.test(name)
  }));
  const authors = (names.some(n => n.author) ? names.filter(n => n.author) : names);
  const venue = host.map(h => pubXmlFirst_(h, /<mods:titleInfo\b[^>]*>\s*<mods:title>([\s\S]*?)<\/mods:title>/)).find(Boolean) || '';
  const genre = pubXmlFirst_(own, /<mods:genre type="publicationType"[^>]*>([^<]*)</);
  return {uuid, title, doi:pubXmlFirst_(own, /<mods:identifier type="doi"[^>]*>([^<]+)</),
    date:pubXmlFirst_(own, /<mods:dateIssued\b[^>]*>([^<]+)</), venue, type:pubCrisType_(genre),
    venueType:/contributiontojournal/.test(genre) ? 'journal' : '', abstract:pubXmlFirst_(own, /<mods:abstract\b[^>]*>([\s\S]*?)<\/mods:abstract>/),
    authors:authors.map(n => [n.given, n.family].filter(Boolean).join(' ')).filter(Boolean),
    people:authors.filter(n => n.uuid).map(n => ({uuid:n.uuid, family:n.family, given:n.given, orcid:n.orcid}))};
}
function pubCrisCacheGet_(key) {
  if (pubCrisPageMemo_.has(key)) return pubCrisPageMemo_.get(key);
  if (typeof CacheService === 'undefined') return null;
  const cache = CacheService.getScriptCache(), count = Number(cache.get(key + ':n') || 0);
  if (!count) return null;
  const parts = cache.getAll(Array.from({length:count}, (_, i) => key + ':' + i));
  const text = Array.from({length:count}, (_, i) => parts[key + ':' + i]);
  if (text.some(part => part == null)) return null;
  const page = JSON.parse(text.join(''));
  pubCrisPageMemo_.set(key, page);
  return page;
}
function pubCrisCachePut_(key, page) {
  pubCrisPageMemo_.set(key, page);
  if (typeof CacheService === 'undefined') return;
  const text = JSON.stringify(page), values = {};
  for (let i = 0; i * ASRI_CRIS.CACHE_CHUNK < text.length; i++) values[key + ':' + i] = text.slice(i * ASRI_CRIS.CACHE_CHUNK, (i+1) * ASRI_CRIS.CACHE_CHUNK);
  values[key + ':n'] = String(Object.keys(values).length);
  try { CacheService.getScriptCache().putAll(values, ASRI_CRIS.CACHE_SECONDS); } catch (_) { /* Cache is an optimization only. */ }
}
// One OAI page is shared by every CRIS member source; only records naming a Technion person are kept.
function pubCrisOaiPage_(set, token) {
  const key = 'cris-oai-' + asriHash_(set + '|' + token).slice(0, 40), cached = pubCrisCacheGet_(key);
  if (cached) return cached;
  pubCrisPause_();
  const url = ASRI_CRIS.OAI + '?verb=ListRecords&' + (token ? 'resumptionToken=' + encodeURIComponent(token) : 'metadataPrefix=mods&set=' + encodeURIComponent(set));
  const xml = pubHttp_(url, 'Technion CRIS'), error = xml.match(/<error\b[^>]*code=["']([^"']+)["']/);
  if (error && error[1] === 'noRecordsMatch') return {records:[], next:'', total:0};
  if (error && error[1] === 'badResumptionToken') return {records:[], next:'', expired:true};
  if (error) throw new Error('Technion CRIS OAI error ' + error[1]);
  if (!/<ListRecords>/.test(xml)) throw new Error('Unexpected Technion CRIS OAI response');
  const records = (xml.match(/<record>[\s\S]*?<\/record>/g) || []).map(pubCrisRecord_).filter(r => r && r.people.length);
  const next = pubXmlFirst_(xml, /<resumptionToken\b[^>]*>([^<]+)<\/resumptionToken>/), total = Number(pubXmlFirst_(xml, /completeListSize="(\d+)"/) || 0);
  if (next && next === token) throw new Error('Technion CRIS repeated resumption token');
  const page = {records, next, total};
  pubCrisCachePut_(key, page);
  return page;
}
function pubCrisSets_() {
  if (!ASRI_PUB.MIN_PUBLICATION_YEAR) return ['publications:all'];
  const sets = [];
  // Pure files in-press output under the following year, so include one year ahead.
  for (let year = Number(ASRI_PUB.MIN_PUBLICATION_YEAR); year <= Math.max(Number(ASRI_PUB.MIN_PUBLICATION_YEAR), new Date().getFullYear() + 1); year++) sets.push('publications:year' + year);
  return sets;
}
// Cursor: "<set>|<resumption token>". An empty token starts that set.
function pubCrisPage_(source, cursor) {
  const slug = pubCrisSlug_(source.url), sets = pubCrisSets_();
  let [set, token] = (cursor || sets[0] + '|').split('|');
  if (!sets.includes(set)) { set = sets[0]; token = ''; }
  const identity = pubMemberIdentity_(source.memberId);
  const tokens = new Set(pubNameTokens_(source.memberName).concat(...(identity.aliases || []).map(pubNameTokens_)));
  const page = pubCrisOaiPage_(set, token || '');
  if (page.expired) return {items:[], next:set + '|', complete:false, detail:'Technion CRIS OAI resumption token expired; restarting ' + set};
  const direct = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/.test(slug);
  const owned = record => record.people.some(person => {
    if (direct) return person.uuid === slug;
    // A verified ORCID is exact proof; the redirect check only records the UUID for coverage status.
    if (identity.orcid && person.orcid === identity.orcid) { pubCrisVerifyPerson_(person.uuid, slug); return true; }
    const family = pubNameTokens_(person.family);
    return family.length && family.every(t => tokens.has(t)) && pubCrisVerifyPerson_(person.uuid, slug);
  });
  const items = page.records.filter(owned).map(r => ({id:'cris:' + r.uuid, title:r.title, doi:r.doi, link:ASRI_CRIS.ORIGIN + '/en/publications/' + r.uuid,
    date:r.date, authors:r.authors, venue:r.venue, type:r.type, venueType:r.venueType, abstract:r.abstract}));
  const nextSet = sets[sets.indexOf(set) + 1], next = page.next ? set + '|' + page.next : nextSet ? nextSet + '|' : '';
  const persons = pubCrisPersons_(), resolved = direct || Object.keys(persons).some(uuid => persons[uuid] === slug);
  return {items, next, complete:!next && resolved, partial:!next && !resolved,
    detail:'Technion CRIS OAI-PMH ' + set + '; ' + page.records.length + ' Technion records on page' + (page.total ? ' of ' + page.total : '') + '; member identity by Pure person UUID redirecting to /persons/' + slug + '/'
      + (!next && !resolved ? '; member UUID not observed in harvested sets, coverage unverified' : '')};
}

function pubOrcidUrl_(orcid) { return 'https://pub.orcid.org/v3.0/' + orcid + '/works'; }
// ORCID work summaries carry title, DOI, date, type and venue; authors come later from DOI enrichment.
function pubOrcidPage_(source) {
  const orcid = (source.url.match(/(\d{4}-\d{4}-\d{4}-\d{3}[\dX])/) || [])[1];
  if (!orcid || orcid !== pubMemberIdentity_(source.memberId).orcid) throw new Error('ORCID source does not match verified member identity');
  const data = JSON.parse(pubHttp_(pubOrcidUrl_(orcid), 'ORCID'));
  if (!Array.isArray(data.group)) throw new Error('Unexpected ORCID response');
  const value = field => field && field.value != null ? String(field.value) : '';
  const items = data.group.map(group => {
    const summaries = group['work-summary'] || [];
    const doiOf = s => ((s['external-ids'] || {})['external-id'] || []).find(id => String(id['external-id-type']).toLowerCase() === 'doi' && id['external-id-relationship'] !== 'part-of');
    const w = summaries.find(doiOf) || summaries[0];
    if (!w) return null;
    const doi = doiOf(w), date = w['publication-date'] || {};
    return {id:'orcid:' + orcid + ':' + w['put-code'], title:value(w.title && w.title.title), doi:doi ? doi['external-id-value'] : '',
      link:value(w.url) || 'https://orcid.org/' + orcid, date:[value(date.year), value(date.month), value(date.day)].filter(Boolean).join('-'),
      authors:[], venue:value(w['journal-title']), type:asriText_(w.type).replace(/_/g, '-').toLowerCase(),
      venueType:/journal/i.test(w.type || '') ? 'journal' : ''};
  }).filter(item => item && item.title);
  return {items, next:'', complete:true, detail:'ORCID public record ' + orcid + '; ' + data.group.length + ' works; researcher-maintained list, authors via DOI enrichment'};
}
