// Optional identity evidence is keyed by stable member ID; the source catalog stays read-only.
let pubMemberIdentitiesCache_ = null;
function pubResetRecoveryCache_() { pubMemberIdentitiesCache_ = null; pubOverflowCache_ = null; pubOverflowPending_ = new Map(); }
function pubMemberIdentity_(memberId) {
  if (!pubLogContext_ || !pubMemberIdentitiesCache_) {
    const raw = PropertiesService.getScriptProperties().getProperty('ASRI_MEMBER_IDENTITIES');
    pubMemberIdentitiesCache_ = raw ? JSON.parse(raw) : {};
    if (!pubMemberIdentitiesCache_ || typeof pubMemberIdentitiesCache_ !== 'object' || Array.isArray(pubMemberIdentitiesCache_)) throw new Error('Invalid member identity mapping');
  }
  const identity = pubMemberIdentitiesCache_[memberId] || {};
  if (typeof identity !== 'object' || Array.isArray(identity)) throw new Error('Invalid member identity entry');
  if (identity.aliases && (!Array.isArray(identity.aliases) || identity.aliases.some(n => typeof n !== 'string' || !n.trim()))) throw new Error('Invalid member identity aliases');
  if ((identity.aliases || identity.orcid || identity.scholarNames || identity.excludedPublicationIds || identity.openalexRequireEvidence) && (typeof identity.evidence !== 'string' || !identity.evidence.trim())) throw new Error('Member identity requires evidence');
  if (identity.excludedPublicationIds && (!Array.isArray(identity.excludedPublicationIds) || identity.excludedPublicationIds.some(id => typeof id !== 'string' || !id.trim()))) throw new Error('Invalid excluded publication identities');
  if (identity.orcid && !/^\d{4}-\d{4}-\d{4}-\d{3}[\dX]$/.test(identity.orcid)) throw new Error('Invalid verified ORCID');
  if (identity.scholarNames && (!/^[\w-]+$/.test(identity.scholarId || '') || !Array.isArray(identity.scholarNames) || identity.scholarNames.some(n => typeof n !== 'string' || !n.trim()))) throw new Error('Scholar name evidence requires pinned profile ID');
  return identity;
}
function pubMemberPublicationAllowed_(memberId,p) {
  const excluded = (pubMemberIdentity_(memberId).excludedPublicationIds || []).map(id => id.toLowerCase());
  const ids = [pubDoi_(p.doi),p.id].concat((p.provenance || []).map(origin => origin.id)).filter(Boolean).map(id => id.toLowerCase());
  return !ids.some(id => excluded.includes(id));
}
function pubHasVerifiedAssociation_(p) {
  return (p.memberIds || []).some(id => pubMemberPublicationAllowed_(id,p));
}
function pubProviderDeadline_(provider) {
  return Number(PropertiesService.getScriptProperties().getProperty('ASRI_PROVIDER_WAIT_' + provider) || 0);
}
function pubDeferProvider_(provider, delayMs) {
  const properties = PropertiesService.getScriptProperties(), key = 'ASRI_PROVIDER_WAIT_' + provider;
  properties.setProperty(key,String(Math.max(pubProviderDeadline_(provider),Date.now() + Math.max(60000,delayMs))));
}
function pubResponseDelay_(response) {
  const headers = typeof response.getAllHeaders === 'function' ? response.getAllHeaders() : {};
  const read = key => Object.keys(headers).find(k => k.toLowerCase() === key);
  const retry = headers[read('retry-after')], reset = Number(headers[read('x-ratelimit-reset')]);
  let delay = /^\d+(?:\.\d+)?$/.test(String(retry)) ? Number(retry)*1000 : Math.max(0,Date.parse(retry)-Date.now()) || 0;
  if (Number(headers[read('x-ratelimit-remaining')]) === 0 && reset > 0) delay = Math.max(delay,reset > 1000000000 ? Math.max(0,reset*1000-Date.now()) : reset*1000);
  return Math.min(31*86400000,delay);
}
function pubSerpAccount_() {
  const key = PropertiesService.getScriptProperties().getProperty('SERPAPI_API_KEY');
  if (!key) { const e = new Error('SerpAPI credential unavailable'); e.blocked = true; throw e; }
  const data = pubSerpFetch_('https://serpapi.com/account.json?api_key=' + encodeURIComponent(key));
  // Fail closed on paid, inactive, unknown, or another account's entitlement.
  if (data.account_email !== 'asri-recipient-1@example.invalid' || data.account_status !== 'Active' || data.plan_id !== 'free'
    || typeof data.plan_monthly_price !== 'number' || data.plan_monthly_price !== 0 || Number(data.extra_credits) !== 0
    || !Number.isFinite(Number(data.plan_searches_left)) || !Number.isFinite(Number(data.account_rate_limit_per_hour))) {
    const e = new Error('SerpAPI verified free entitlement unavailable'); e.blocked = true; throw e;
  }
  return data;
}
function pubSerpFetch_(url) {
  pubCheckTaskStop_();
  let response;
  try { response = UrlFetchApp.fetch(url,{muteHttpExceptions:true,followRedirects:false}); }
  catch (_) { const e = new Error('SerpAPI request interrupted'); e.retryable = true; throw e; }
  const code = response.getResponseCode();
  if (code !== 200) {
    const e = new Error('SerpAPI HTTP ' + code); e.retryable = code === 429 || code >= 500; e.blocked = [401,403].includes(code);
    if (code === 429) pubDeferProvider_('Google Scholar',Math.max(3600000,pubResponseDelay_(response)));
    throw e;
  }
  let data;
  try { data = JSON.parse(response.getContentText()); } catch (_) { throw new Error('Unexpected SerpAPI JSON'); }
  // Provider messages can echo URLs/credentials; only expose a fixed error.
  if (data.error) { const e = new Error('SerpAPI search unavailable'); e.retryable = true; throw e; }
  return data;
}
function pubSerpRequest_(parameters) {
  const account = pubSerpAccount_();
  const hourly = Math.min(50,Number(account.account_rate_limit_per_hour));
  if (Number(account.plan_searches_left) <= 0 || Math.max(Number(account.this_hour_searches),Number(account.last_hour_searches || 0)) >= hourly) {
    const monthly = Number(account.plan_searches_left) <= 0;
    const renewal = Date.parse(account.plan_renewal_date + 'T00:00:00Z');
    pubDeferProvider_('Google Scholar',monthly ? (renewal > Date.now() ? renewal-Date.now() : 86400000) : 3600000);
    const e = new Error('SerpAPI free quota deferred'); e.deferred = true; e.retryable = true; throw e;
  }
  const key = PropertiesService.getScriptProperties().getProperty('SERPAPI_API_KEY');
  return pubSerpFetch_('https://serpapi.com/search.json?' + Object.keys(parameters).map(k => encodeURIComponent(k) + '=' + encodeURIComponent(parameters[k])).join('&') + '&api_key=' + encodeURIComponent(key));
}
function pubSerpScholarPage_(source,cursor) {
  const start = Number(cursor || 0), user = pubAuthorId_(source.url,'Google Scholar');
  if (!Number.isInteger(start) || start < 0) throw new Error('Invalid Scholar offset');
  const data = pubSerpRequest_({engine:'google_scholar_author',author_id:user,hl:'en',sort:'pubdate',num:100,start});
  const identity = pubMemberIdentity_(source.memberId);
  const names = pubCrossrefNames_(source.memberName).concat(identity.aliases || [],identity.scholarId === user ? identity.scholarNames || [] : []).map(pubCrossrefNameKey_);
  const profileNames = data.author ? pubCrossrefNames_(data.author.name).map(pubCrossrefNameKey_) : [];
  if (!data.author || !names.some(name => profileNames.includes(name))
    || !/\btechnion\b/i.test((data.author.affiliations || '') + ' ' + (data.author.email || ''))
    || data.search_parameters && data.search_parameters.author_id !== user) {
    const e = new Error('Scholar profile identity unverified; explicit alias/affiliation evidence required'); e.blocked = true; throw e;
  }
  if (!Array.isArray(data.articles)) throw new Error('Scholar articles unavailable; coverage unverified');
  const items = data.articles.map(w => {
    if (!w.citation_id || !w.citation_id.startsWith(user + ':') || !w.title) throw new Error('Scholar citation identity missing');
    const link = 'https://scholar.google.com/citations?view_op=view_citation&user=' + user + '&citation_for_view=' + encodeURIComponent(w.citation_id);
    // Use the existing Scholar URL identity to retain DOI-less records across acquisition routes.
    const arxiv = String(w.publication || '').match(/\barxiv(?:\s+preprint)?\s+(?:arxiv:)?(\d{4}\.\d{4,5})\b/i);
    return {id:link,link,title:w.title,date:w.year || '',arxivId:arxiv ? arxiv[1] : '',authors:String(w.authors || '').split(/,\s*/).filter(Boolean),
      authorsTruncated:/\.\.\.|…/.test(w.authors || ''),venue:w.publication || '',type:'Unknown'};
  });
  let next = '';
  if (data.serpapi_pagination && data.serpapi_pagination.next) {
    const match = data.serpapi_pagination.next.match(/[?&](?:start|cstart)=(\d+)/);
    if (!match || Number(match[1]) <= start || !items.length) throw new Error('Scholar pagination did not advance');
    next = match[1];
  }
  // Preserve the frontier cursor. Scholar dates can be incomplete; never claim exhaustive coverage.
  const old = ASRI_PUB.MIN_PUBLICATION_YEAR && items.some(w => /^\d{4}$/.test(w.date) && Number(w.date) < Number(ASRI_PUB.MIN_PUBLICATION_YEAR));
  return {items,next,complete:false,partial:!next || !!old,detail:'SerpAPI Scholar profile ' + user + '; identity checked; '
    + (old ? '2026+ date frontier reached; older/undated listings excluded' : next ? 'more listings pending' : 'listing exhausted') + '; bibliography and abbreviated metadata remain partial'};
}
function recoverPublicationSources() {
  return pubLoggedRun_('recoverPublicationSources','Recovery',() => {
    const account = PropertiesService.getScriptProperties().getProperty('SERPAPI_API_KEY') ? pubSerpAccount_() : null;
    const lock = pubOperationLock_(30000,'Recovery');
    try {
      const rows = pubRows_('ScanStatus'), recoveryStarted = Date.now(); let requeued = 0, crisRequeued = 0, accessRequired = 0, identityQuarantined = 0, repositoryRecovered = 0, scholarMetadataRecovered = 0, metadataAttempts = 0;
      const publications = pubRows_('PublicationData').map(pubFromRow_);
      publications.forEach(p => {
        const eligible = pubInScope_(p) && pubHasVerifiedAssociation_(p) && metadataAttempts < 5 && Date.now()-recoveryStarted < ASRI_PUB.BUDGET_MS-30000;
        if (eligible && pubStopRequested_()) return;
        if (eligible && /^10\.48550\/arxiv\.\d{4}\.\d{4,5}$/i.test(p.doi) && !p.abstract && /Crossref HTTP 404/.test(p.note)) {
          metadataAttempts++;
          try { if (pubArxivMetadata_(p)) repositoryRecovered++; }
          catch (error) { pubDebug_('WARN','RepositoryRecoveryFailed',{doi:p.doi,platform:'arXiv'},{message:error.message,retryable:!!error.retryable}); }
        }
        if (eligible && !p.enriched && !p.doi && p.provenance.some(origin => origin.platform === 'Google Scholar')) {
          const repository = p.provenance.find(origin => /^\d{4}\.\d{4,5}$/.test(origin.arxivId || ''));
          if (pubProviderDeadline_(repository ? 'arXiv' : 'Google Scholar') <= Date.now()) {
            metadataAttempts++;
            try {
              const recovered = repository ? pubArxivMetadata_(p,'https://arxiv.org/abs/' + repository.arxivId) : account && pubSerpScholarMetadata_(p);
              if (recovered) { p.enriched = true; scholarMetadataRecovered++; }
            } catch (error) { pubDebug_('WARN','ScholarRecoveryFailed',{doi:p.key,platform:'Google Scholar'},{message:error.message,retryable:!!error.retryable}); }
          }
        }
        if (!pubHasVerifiedAssociation_(p)) {
          p.note = pubUnique_([p.note,'Identity contradicted by verified researcher evidence; stored history retained, excluded from active results']).join('; ');
          identityQuarantined++;
        }
      });
      if (identityQuarantined || repositoryRecovered || scholarMetadataRecovered) pubWrite_('PublicationData',publications.map(pubToRow_));
      rows.forEach(row => {
        if (account && row[2] === 'Google Scholar' && ['Blocked','Error'].includes(row[4]) && /access challenge|HTTP (?:403|429)|pagination control|publication list unavailable/.test(row[9])) {
          row[4] = 'Pending'; requeued++;
        }
        // Earlier HTML attempts were blocked; the OAI-PMH adapter restarts from its own first cursor.
        if (row[2] === 'Technion CRIS' && row[4] === 'Blocked' && /HTTP 40[13]|access challenge|no supported publication metadata/.test(row[9])) {
          row[4] = 'Pending'; row[5] = ''; row[7] = 0; crisRequeued++;
        }
        if (row[2] === 'Scopus' && row[4] === 'Error' && /HTTP 30[1278]/.test(row[9])) {
          row[4] = 'Blocked'; row[9] = 'Scopus API entitlement required; website redirects are not publication data'; accessRequired++;
        }
      });
      if (requeued || crisRequeued || accessRequired) pubWrite_('ScanStatus',rows);
      if (crisRequeued) pubState_('Pipeline phase','Collection',crisRequeued + ' Technion CRIS sources requeued for OAI-PMH collection; saved data and counts retained');
      if (requeued) pubState_('Pipeline phase','Collection',requeued + ' Scholar sources recovered through verified free SerpAPI; saved data/cursors retained');
      const result = {requeued,crisRequeued,accessRequired,identityQuarantined,repositoryRecovered,scholarMetadataRecovered,serpApiSearchesLeft:account && account.plan_searches_left};
      pubDebug_('INFO','CollectionRecovery',null,result); return result;
    } finally { lock.releaseLock(); }
  });
}
function pubSerpScholarMetadata_(p) {
  const origin = p.provenance.find(s => s.platform === 'Google Scholar' && /[?&]citation_for_view=/.test(s.id));
  if (!origin) return false;
  const match = origin.id.match(/[?&]citation_for_view=([^&#]+)/), citationId = decodeURIComponent(match[1]), user = citationId.split(':')[0];
  if (!/^[\w-]+:[\w-]+$/.test(citationId)) throw new Error('Invalid stored Scholar citation identity');
  const data = pubSerpRequest_({engine:'google_scholar_author',author_id:user,view_op:'view_citation',citation_id:citationId,hl:'en'});
  const citation = data.citation;
  if (!citation || pubPlain_(citation.title).toLowerCase() !== p.title.toLowerCase()
    || !data.search_parameters || data.search_parameters.citation_id !== citationId || data.search_parameters.author_id !== user) {
    throw new Error('Scholar citation metadata identity mismatch');
  }
  const authors = String(citation.authors || '').split(/,\s*/).filter(Boolean);
  if (authors.length >= p.authors.length && authors.length && !/\.\.\.|…/.test(citation.authors)) {
    p.authors = authors;
    p.note = p.note.replace('Provider reports truncated authors; enrichment needed','').replace(/^;\s*/, '');
  }
  const date = String(citation.publication_date || '').split('/');
  if (/^\d{4}$/.test(date[0]) && date.length <= 3 && date.slice(1).every(v => /^\d{1,2}$/.test(v))) {
    const precise = date.map((v,i) => i ? v.padStart(2,'0') : v).join('-');
    if (precise.length >= p.date.length && pubInScope_({date:precise})) p.date = precise;
  }
  if (citation.journal || citation.conference || citation.book) p.venue = pubPlain_(citation.journal || citation.conference || citation.book);
  if (p.type === 'Unknown') p.type = citation.journal ? 'article' : citation.conference ? 'Conference' : citation.book ? 'Book' : p.type;
  if (citation.description && pubPlain_(citation.description).length > p.abstract.length) {
    p.abstract = pubPlain_(citation.description);
    if (/\.\.\.|…/.test(p.abstract)) p.note = pubUnique_([p.note,'Scholar description may be truncated']).join('; ');
  }
  const arxiv = (citation.resources || []).map(resource => resource.link || '').find(url => /^https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\//i.test(url));
  if (arxiv) pubArxivMetadata_(p,arxiv);
  // Link and DOI identities stay intact; no title-based DOI guesses.
  p.note = pubUnique_([p.note,'SerpAPI exact Scholar citation metadata; no DOI inferred']).join('; ');
  return true;
}
function pubArxivMetadata_(p,reference) {
  const match = String(reference || p.doi || '').match(/^(?:10\.48550\/arxiv\.|https?:\/\/(?:www\.)?arxiv\.org\/(?:abs|pdf)\/)(\d{4}\.\d{4,5})(?:v\d+)?(?:\.pdf)?$/i);
  if (!match) return false;
  const id = match[1], wait = pubProviderDeadline_('arXiv')-Date.now();
  if (wait > 0) { const error = new Error('arXiv provider cooldown deferred'); error.deferred = true; error.retryable = true; throw error; }
  const xml = pubHttp_('https://export.arxiv.org/api/query?id_list=' + id,'arXiv');
  Utilities.sleep(3000); // Public arXiv API requests must be spaced by at least three seconds.
  const atom = XmlService.getNamespace('http://www.w3.org/2005/Atom'), root = XmlService.parse(xml).getRootElement();
  const entries = root.getChildren('entry',atom), entry = entries[0];
  if (entries.length !== 1 || !entry || !new RegExp('/abs/' + id.replace('.','\\.') + '(?:v\\d+)?$').test(entry.getChildText('id',atom) || '')
    || !pubRepositoryTitleMatches_(p.title,entry.getChildText('title',atom),id)) throw new Error('arXiv exact publication identity mismatch');
  const authors = entry.getChildren('author',atom).map(author => pubPlain_(author.getChildText('name',atom))).filter(Boolean);
  const knownNames = p.authors.concat(...p.members.map(pubCrossrefNames_),...p.memberIds.map(memberId => pubMemberIdentity_(memberId).aliases || [])).map(pubCrossrefNameKey_);
  if (!authors.some(name => knownNames.includes(pubCrossrefNameKey_(name)))) throw new Error('arXiv publication author identity mismatch');
  const abstract = pubPlain_(entry.getChildText('summary',atom));
  if (abstract.length > p.abstract.length) { p.abstract = abstract; p.note = p.note.replace(/(?:; )?Scholar description may be truncated/,''); }
  if (authors.length >= p.authors.length) { p.authors = authors; p.note = p.note.replace(/(?:; )?Provider reports truncated authors; enrichment needed/,''); }
  const date = String(entry.getChildText('published',atom) || '').slice(0,10);
  if (date.length > p.date.length && pubInScope_({date})) p.date = date;
  if (!p.venue) p.venue = 'arXiv';
  if (p.type === 'Unknown') p.type = 'Preprint';
  const url = 'https://arxiv.org/abs/' + id;
  if (!p.provenance.some(origin => origin.platform === 'arXiv' && origin.id === url)) p.provenance.push({sourceId:'arxiv-metadata-' + id,platform:'arXiv',id:url,url});
  p.note = pubUnique_([p.note,'arXiv exact repository metadata; DOI identity retained']).join('; ');
  return true;
}
function pubRepositoryTitleKey_(title) {
  // Observed arXiv v3 removed the opening "A". Exact repository ID and author proof remain mandatory.
  return pubPlain_(title).toLowerCase().replace(/^(?:a|an)\s+/,'');
}
function pubRepositoryTitleMatches_(saved, repository, id) {
  if (pubRepositoryTitleKey_(saved) === pubRepositoryTitleKey_(repository)) return true;
  // Observed Scholar rendering losses, verified against exact public repository IDs.
  // No fuzzy title matching or general deletion of mathematical content.
  const pairs = {
    '2602.03600':['Evidence for Many-Body States in NiPS Revealed by Angle-Resolved Photoelectron Spectroscopy','Evidence for Many-Body States in NiPS$_3$ Revealed by Angle-Resolved Photoelectron Spectroscopy'],
    '2609.08731':['Stratified Wind Geometries of GRS 1915+ 105: Density Profiles and Radii','Stratified Wind Geometries of GRS 1915+105: Density Profiles and Radii'],
    '2608.30698':['Constraining Baryonic Feedback at with the H Luminosity Function','Constraining Baryonic Feedback at $z\\sim 1$ with the H$α$ Luminosity Function'],
    '2607.05246':['The emergence of X-ray emission lines during relativistic radio-jet formation in the changing-look active galactic nucleus 1ES 1927+ 654','The emergence of X-ray emission lines during relativistic radio-jet formation in the changing-look active galactic nucleus 1ES 1927+654'],
    '2604.10595':['Low-ionization Metal Absorption at Confronting Cosmological Simulations with Observations','Low-ionization Metal Absorption at $0.7 \\lesssim z \\lesssim 2$ Confronting Cosmological Simulations with Observations'],
    '2607.24931':['S301 and friends: Measuring the spin of Sgr A','S301 and friends: Measuring the spin of Sgr A*'],
    '2607.12664':['Discovery of a star sensitive to the spin of Sgr A','Discovery of a star sensitive to the spin of Sgr A*'],
    '2602.09670':['Talking with the Latents--how to convert your LLM into an astronomer','Talking with the Latents -- how to convert your LLM into an astronomer'],
    '2606.17594':['Low-Thrust Orbital Differential Games with Speed Constraint Enforcement Using CostWeighting','Low-Thrust Orbital Differential Games with Speed Constraint Enforcement Using Cost Weighting'],
    '2608.24801':['Supernova 1987A was a" failed supernova" twenty thousand years before its jet-driven explosion','Supernova 1987A was a "failed supernova" twenty thousand years before its jet-driven explosion'],
    '2602.09993':['The supernova remnant J0450. 4-7050 possesses a jets-shaped point-symmetric morphology','The supernova remnant J0450.4-7050 possesses a jets-shaped point-symmetric morphology']
  };
  const pair = pairs[id];
  return !!pair && pubRepositoryTitleKey_(saved) === pubRepositoryTitleKey_(pair[0])
    && pubRepositoryTitleKey_(repository) === pubRepositoryTitleKey_(pair[1]);
}
