// Publication runtime uses a separate output workbook. The catalog is read-only.
const ASRI_PUB = Object.freeze({
  VERSION: '0.6.4',
  MIN_PUBLICATION_YEAR: '2026',
  ENRICHMENT_ENABLED: true,
  SOURCE_ID: 'REPLACE_WITH_ASRI_SOURCE_ID',
  OUTPUT_ID: 'REPLACE_WITH_ASRI_OUTPUT_ID',
  BUDGET_MS: 180000,
  HEADERS: {
    Publications: ['ASRI member name', 'Article title', 'Link', 'Date of publication', 'Full author list', 'Journal/Conference/Venue', 'DOI', 'Publication Type', 'Is space related'],
    PublicationData: ['Publication key', 'Member IDs', 'Member names', 'Article title', 'Link', 'Date of publication', 'Authors', 'Venue', 'DOI', 'Publication Type', 'Abstract', 'Provenance', 'Enriched', 'Metadata note'],
    Classification: ['Publication key', 'Is space related', 'Evidence', 'Rule version', 'Classified at'],
    ScanStatus: ['Source ID', 'Member ID', 'Platform', 'URL', 'Status', 'Next cursor', 'Publications collected', 'Attempts', 'Last attempt', 'Detail'],
    RunStatus: ['Key', 'Value', 'Notes'],
    ScanStatusHistory: ['Previous date scope','Archived at','Source ID','Saved ScanStatus row'],
    NewsletterDelivery: ['Publication key', 'Identity aliases', 'Delivery status', 'Batch ID', 'Updated at', 'Article title', 'ASRI members', 'Publication date', 'Journal / venue', 'Link', 'Detail']
  }
});
function pubDoi_(value) {
  let doi = asriText_(value).replace(/^(?:doi\s*:\s*|https?:\/\/(?:dx\.)?doi\.org\/)/i, '');
  try { doi = decodeURIComponent(doi); } catch (_) {}
  doi = doi.trim().toLowerCase();
  return /^10\.\d{4,9}\/\S+$/.test(doi) ? doi : '';
}
function pubPlain_(html) {
  return String(html || '').replace(/<script\b[\s\S]*?<\/script>/gi, '').replace(/<style\b[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]*>/g, ' ').replace(/&#(x[\da-f]+|\d+);/gi, (_, n) => String.fromCodePoint(n[0].toLowerCase() === 'x' ? parseInt(n.slice(1), 16) : Number(n)))
    .replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'").replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();
}
function pubAbstract_(index) {
  const words = [];
  Object.keys(index || {}).forEach(word => index[word].forEach(position => words[position] = word));
  return words.join(' ');
}
function pubNormalize_(raw, source) {
  const doi = pubDoi_(raw.doi), title = pubPlain_(raw.title), authors = (raw.authors || []).map(asriText_).filter(Boolean);
  if (!title) throw new Error('Publication has no title');
  const date = asriText_(raw.date), id = asriText_(raw.id);
  const key = doi ? 'doi:' + doi : 'no-doi:' + asriHash_(JSON.stringify(id ? [source.platform, id] : [source.platform, title.toLowerCase(), date, authors, raw.link || source.url]));
  return {key, memberIds: [source.memberId], members: [source.memberName], title,
    link: doi ? 'https://doi.org/' + doi : asriUrl_(raw.link || source.url), date, authors,
    venue: pubPlain_(raw.venue), doi, type: asriText_(raw.type) || 'Unknown', abstract: pubPlain_(raw.abstract),
    provenance: [{sourceId: source.id, platform: source.platform, id, url: source.url}], enriched: false,
    note: raw.authorsTruncated ? 'Provider reports truncated authors; enrichment needed' : !authors.length ? 'Author list unavailable from provider' : ''};
}
function pubUnique_(values) { return [...new Set(values.filter(Boolean))]; }
function pubMerge_(old, incoming) {
  const merged = Object.assign({}, old);
  merged.memberIds = pubUnique_(old.memberIds.concat(incoming.memberIds));
  merged.members = pubUnique_(old.members.concat(incoming.members));
  merged.provenance = [...old.provenance];
  incoming.provenance.forEach(p => { if (!merged.provenance.some(x => x.sourceId === p.sourceId && x.id === p.id)) merged.provenance.push(p); });
  ['title', 'link', 'date', 'venue', 'type'].forEach(k => { if (!merged[k] || merged[k] === 'Unknown') merged[k] = incoming[k]; });
  if (incoming.date.length > merged.date.length) merged.date = incoming.date;
  if (incoming.abstract.length > merged.abstract.length) merged.abstract = incoming.abstract;
  if (incoming.authors.length > merged.authors.length) merged.authors = incoming.authors;
  merged.note = pubUnique_([old.note, incoming.note]).join('; ');
  return merged;
}
function pubToRow_(p) {
  return [p.key, JSON.stringify(p.memberIds), pubNameCell_(p.members), p.title, p.link, p.date, pubNameCell_(p.authors), p.venue,
    p.doi, p.type, p.abstract, JSON.stringify(p.provenance), p.enriched, p.note];
}
function pubNameCell_(names) {
  // One name per line keeps punctuation intact without JSON list wrappers.
  if (names.some(name => /[\r\n]/.test(name))) throw new Error('Name list contains embedded line breaks; refusing a lossy conversion');
  return names.join('\n');
}
function pubNamesFromCell_(value) {
  const text = String(value == null ? '' : value);
  if (!text) return [];
  // Existing rows remain readable while the live import switches formats.
  if (/^\s*\[\s*(?:"|\])/.test(text)) {
    const names = JSON.parse(text);
    if (!Array.isArray(names) || names.some(name => typeof name !== 'string')) throw new Error('Invalid stored name list');
    return names;
  }
  return text.split('\n');
}
function pubFromRow_(row) {
  const r = row.map(asriUnliteral_);
  return {key:r[0], memberIds:JSON.parse(r[1]), members:pubNamesFromCell_(r[2]), title:r[3], link:r[4], date:r[5], authors:pubNamesFromCell_(r[6]),
    venue:r[7], doi:pubDoi_(r[8]), type:r[9], abstract:r[10], provenance:JSON.parse(r[11]), enriched:asriBool_(r[12]), note:r[13]};
}
function pubUpsert_(existing, incoming) {
  const byKey = new Map(existing.map(p => [p.key, p]));
  incoming.forEach(p => {
    // Promote a DOI-less record when the same provider ID later supplies its DOI.
    if (p.doi) {
      for (const [key, old] of byKey) {
        if (!old.doi && old.provenance.some(a => p.provenance.some(b => a.platform === b.platform && a.id && a.id === b.id))) {
          p = pubMerge_(p, old); byKey.delete(key);
        }
      }
    }
    if (!p.doi) {
      const known = [...byKey.values()].find(old => old.doi && old.provenance.some(a => p.provenance.some(b => a.platform === b.platform && a.id && a.id === b.id)));
      if (known) { byKey.set(known.key, pubMerge_(known, p)); return; }
    }
    byKey.set(p.key, byKey.has(p.key) ? pubMerge_(byKey.get(p.key), p) : p);
  });
  return [...byKey.values()];
}

// Founder scope remains fixed until explicitly changed; unknown dates are deferred too.
function pubInScope_(publication) {
  const date = asriText_(publication.date);
  return !ASRI_PUB.MIN_PUBLICATION_YEAR || /^\d{4}(?:-\d{2}(?:-\d{2})?)?$/.test(date) && Number(date.slice(0,4)) >= Number(ASRI_PUB.MIN_PUBLICATION_YEAR);
}
function pubPendingEnrichment_(publications, manual = false) {
  return ASRI_PUB.ENRICHMENT_ENABLED || manual ? publications.filter(p => pubInScope_(p) && !p.enriched).length : 0;
}
function pubAfterCollectionPhase_() { return ASRI_PUB.ENRICHMENT_ENABLED ? 'Enrichment' : 'Ready to classify'; }
function pubScopeLabel_() { return ASRI_PUB.MIN_PUBLICATION_YEAR ? ASRI_PUB.MIN_PUBLICATION_YEAR + '+' : 'All'; }
function pubRecordScope_() {
  pubState_('Publication year',pubScopeLabel_(),'Publications from the minimum year onward are processed; older and unknown dates are deferred, stored history retained');
  pubState_('Enrichment',ASRI_PUB.ENRICHMENT_ENABLED ? 'Enabled' : 'Disabled','Enrich in-scope metadata automatically after scraping and before final classification; saved completion markers retained');
}
