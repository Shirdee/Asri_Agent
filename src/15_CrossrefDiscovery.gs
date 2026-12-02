// Crossref author searches are candidate discovery, not researcher identity records.
function pubCrossrefNames_(name) {
  const plain = asriText_(name).replace(/^(?:(?:distinguished|retired|assoc\.?|prof\.?|dr\.?|mr\.?|mrs\.?|ms\.?|emeritus|emerita)\s+)+/i, '');
  const parts = plain.split(/\s*\/\s*/), primary = parts[0].replace(/\s*\([^)]*\)\s*/g, ' ').replace(/\s+/g, ' ').trim();
  const names = [primary], nickname = parts[0].match(/\(([^)]+)\)/);
  if (nickname) names.push(nickname[1].trim() + ' ' + primary.split(' ').slice(1).join(' '));
  parts.slice(1).forEach(alias => names.push(alias.includes(' ') ? alias : primary.split(' ').slice(0,-1).join(' ') + ' ' + alias));
  return pubUnique_(names);
}
function pubCrossrefNameKey_(name) {
  // Ignore accents, punctuation and optional middle initials; never expand initials or guess nicknames.
  const tokens = String(name || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(/\s+/);
  return tokens.filter((token,i) => i === 0 || i === tokens.length-1 || token.length > 1).join(' ');
}
function pubCrossrefSearchUrl_(name) {
  return 'https://api.crossref.org/works?query.author=' + encodeURIComponent(pubCrossrefNames_(name).join(' '))
    + '&query.affiliation=Technion&rows=100&mailto=asri-recipient-1%40example.invalid';
}
function pubCrossrefPage_(source, cursor) {
  const offset = Number(cursor || 0);
  if (!Number.isInteger(offset) || offset < 0 || offset > 10000) throw new Error('Invalid Crossref search offset');
  // Offset survives Apps Script continuations; Crossref cursors expire after five minutes.
  const query = source.identityQuery ? source.url : pubCrossrefSearchUrl_(source.memberName);
  const yearFilter = ASRI_PUB.MIN_PUBLICATION_YEAR ? (query.includes('&filter=') || query.includes('?filter=') ? ',from-pub-date:' : '&filter=from-pub-date:') + ASRI_PUB.MIN_PUBLICATION_YEAR + '-01-01' : '';
  // An ORCID filter must remain one combined filter parameter.
  const filteredQuery = query.includes('filter=orcid:') && yearFilter ? query.replace(/(filter=orcid:[^&]+)/,'$1' + yearFilter) : query + yearFilter;
  const data = JSON.parse(pubHttp_(filteredQuery + '&offset=' + offset, 'Crossref')).message;
  if (!data || !Array.isArray(data.items) || !Number.isInteger(data['total-results']) || data['total-results'] < 0) throw new Error('Unexpected Crossref search response');
  const identity = pubMemberIdentity_(source.memberId);
  const names = pubCrossrefNames_(source.memberName).concat(identity.aliases || []).map(pubCrossrefNameKey_), items = [];
  for (const w of data.items) {
    // Affiliation must belong to the matching author, not another coauthor.
    const matched = (w.author || []).some(a => (identity.orcid && String(a.ORCID || '').replace(/^https?:\/\/orcid.org\//,'') === identity.orcid) || names.includes(pubCrossrefNameKey_([a.given,a.family].filter(Boolean).join(' ') || a.name))
      && (a.affiliation || []).some(affiliation => /\btechnion\b/i.test(affiliation.name || '')));
    const doi = pubDoi_(w.DOI), title = (w.title || [])[0];
    if (!matched || !doi || !title || !pubMemberPublicationAllowed_(source.memberId,{doi,id:doi})) continue;
    items.push({id:doi,doi,title,link:'https://doi.org/' + doi,
      date:pubCrossrefPublishedDate_(w),
      authors:(w.author || []).map(a => [a.given,a.family].filter(Boolean).join(' ') || a.name).filter(Boolean),
      venue:(w['container-title'] || [])[0],type:w.type,abstract:w.abstract});
  }
  const next = offset + data.items.length;
  const finished = data.items.length < 100 || next >= data['total-results'], capped = !finished && next > 10000;
  return {items,next:finished || capped ? '' : String(next),complete:false,partial:finished || capped,
    detail:'Crossref candidate search: ' + data.items.length + ' examined, ' + items.length + ' accepted; total ' + data['total-results']
      + '; exact verified ORCID or exact name with matching-author Technion affiliation required; missing identity evidence excluded; '
      + (capped ? '10,000-offset API limit reached; remaining candidates unavailable' : finished ? 'search exhausted; bibliography coverage remains partial' : 'more candidates pending')};
}
function addCrossrefSources() {
  return pubLoggedRun_('addCrossrefSources','Source setup',() => {
    const result = pubReconcileCrossrefSources_();
    if (result.added && !ScriptApp.getProjectTriggers().some(t => t.getHandlerFunction() === 'runPublicationPipeline')) pubScheduleContinuation_('Collection');
    return result;
  });
}
function pubReconcileCrossrefSources_() {
  const lock = pubOperationLock_(1000,'Source setup');
  try {
    const states = pubRows_('ScanStatus'), sources = pubCatalog_(), byId = new Map(states.map(row => [row[0],row]));
    if (byId.size !== states.length) throw new Error('Duplicate scan source ID');
    const phase = pubPipelineState_();
    if (phase && phase[1] === 'Error') throw new Error('Resolve pipeline Error before adding Crossref sources');
    if (states.some(row => !sources.some(s => s.id === row[0]))) throw new Error('Catalog changed; run initializePublications to reconcile');
    const added = [];
    sources.forEach(s => {
      const row = byId.get(s.id);
      if (row && (row[1] !== s.memberId || row[2] !== s.platform || row[3] !== s.url)) throw new Error('Catalog changed; run initializePublications to reconcile');
      if (!row) {
        // Generated identity sources may be appended; catalog profile rows still require initialization.
        if (!['Crossref','ORCID'].includes(s.platform)) throw new Error('Catalog changed; run initializePublications to reconcile');
        added.push([s.id,s.memberId,s.platform,s.url,'Pending','',0,0,'','']);
      }
    });
    if (added.length) {
      pubWrite_('ScanStatus',states.concat(added));
      pubState_('Version',ASRI_PUB.VERSION,'Crossref discovery for every member; source workbook remains read-only');
      pubState_('Crossref sources',sources.filter(s => s.platform === 'Crossref').length,'Exact verified ORCID or member-name and matching-author Technion affiliation checks; partial coverage');
      pubState_('ORCID sources',sources.filter(s => s.platform === 'ORCID').length,'Verified member ORCID public works lists; researcher-maintained coverage');
      pubState_('Pipeline phase','Collection',added.length + ' generated Crossref/ORCID sources added; existing publication data and scan progress retained');
      pubState_('Collection coverage','Partial','Crossref candidate searches pending; source affiliation/name metadata can limit coverage');
      pubDebug_('INFO','CrossrefSourcesAdded',null,{added:added.length,sources:states.length+added.length});
    }
    return {added:added.length,sources:states.length+added.length};
  } finally { lock.releaseLock(); }
}
