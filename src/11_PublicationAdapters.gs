function pubHttp_(url, provider) {
  pubCheckTaskStop_();
  const properties = PropertiesService.getScriptProperties();
  const headers = {'User-Agent':'AsriAgent/0.2 (publication metadata collection)'};
  const key = properties.getProperty(provider === 'OpenAlex' ? 'OPENALEX_API_KEY' : provider === 'Semantic Scholar' ? 'SEMANTIC_SCHOLAR_API_KEY' : 'SCOPUS_API_KEY');
  if (key && provider === 'OpenAlex') headers.Authorization = 'Bearer ' + key;
  if (key && provider === 'Semantic Scholar') headers['x-api-key'] = key;
  if (key && provider === 'Scopus') headers['X-ELS-APIKey'] = key;
  let response;
  try { response = UrlFetchApp.fetch(asriUrl_(url), {muteHttpExceptions:true, followRedirects:true, headers}); }
  catch (_) { const error = new Error(provider + ' request interrupted'); error.retryable = true; throw error; }
  const code = response.getResponseCode(), body = response.getContentText();
  if (code < 200 || code >= 300) {
    const error = new Error(provider + ' HTTP ' + code);
    error.retryable = code === 429 || code === 408 || code >= 500;
    if (code === 429 || code === 503) pubDeferProvider_(provider,Math.max(60000,pubResponseDelay_(response)));
    error.blocked = [401,403].includes(code);
    throw error;
  }
  if (/captcha|unusual traffic|verify you are human|cf-chl-|access denied|enable javascript and cookies to continue/i.test(body) && !/^\s*[\[{]/.test(body)) {
    const error = new Error(provider + ' access challenge'); error.blocked = true; throw error;
  }
  return body;
}
function pubAuthorId_(url, platform) {
  if (platform === 'OpenAlex') {
    const match = url.match(/(?:author\.id[:=]|\/authors\/|\/)(a\d+)\b/i);
    if (!match) throw new Error('OpenAlex author ID missing from catalog URL');
    return match[1].toUpperCase();
  }
  if (platform === 'Semantic Scholar') {
    const match = url.match(/\/author\/(?:[^/?#]+\/)?(\d+)(?:[/?#]|$)/i);
    if (!match) throw new Error('Semantic Scholar author ID missing'); return match[1];
  }
  if (platform === 'Google Scholar') {
    const match = url.match(/[?&]user=([^&#]+)/); if (!match) throw new Error('Scholar user ID missing'); return match[1];
  }
  if (platform === 'Scopus') {
    const match = url.match(/[?&]authorId=(\d+)/i); if (!match) throw new Error('Scopus author ID missing'); return match[1];
  }
  return '';
}
function pubOpenAlexPage_(source, cursor) {
  const id = pubAuthorId_(source.url, source.platform);
  // Catalog article-only filters are intentionally removed: collect every publication type.
  const url = 'https://api.openalex.org/works?filter=authorships.author.id:' + id + (ASRI_PUB.MIN_PUBLICATION_YEAR ? ',from_publication_date:' + ASRI_PUB.MIN_PUBLICATION_YEAR + '-01-01' : '') + '&per_page=100&cursor=' + encodeURIComponent(cursor || '*');
  const data = JSON.parse(pubHttp_(url, source.platform));
  if (!Array.isArray(data.results) || !data.meta) throw new Error('Unexpected OpenAlex response');
  const identity = pubMemberIdentity_(source.memberId); let excluded = 0;
  const accepted = data.results.filter(w => {
    const authorship = (w.authorships || []).find(a => a.author && a.author.id && a.author.id.toUpperCase().endsWith('/' + id));
    if (identity.openalexRequireEvidence) {
      // A known merged author profile needs publication-level evidence; its inferred ORCID is unsafe.
      const rawOrcid = authorship && String(authorship.raw_orcid || '').replace(/^https?:\/\/orcid.org\//,'');
      const affiliation = authorship && (authorship.institutions || []).some(i => /\btechnion\b/i.test(i.display_name || ''));
      if (!authorship || rawOrcid && rawOrcid !== identity.orcid || !rawOrcid && !affiliation) { excluded++; return false; }
    }
    if (!pubMemberPublicationAllowed_(source.memberId,w)) { excluded++; return false; }
    return true;
  });
  const items = accepted.map(w => ({id:w.id, title:w.title || w.display_name, doi:w.doi,
    link:w.primary_location && w.primary_location.landing_page_url || w.id, date:w.publication_date || w.publication_year,
    authors:(w.authorships || []).map(a => a.author && a.author.display_name || a.raw_author_name), authorsTruncated:w.is_authors_truncated,
    venue:w.primary_location && (w.primary_location.source && w.primary_location.source.display_name || w.primary_location.raw_source_name),
    type:w.type, venueType:w.primary_location && w.primary_location.source && w.primary_location.source.type, abstract:pubAbstract_(w.abstract_inverted_index)}));
  const next = data.results.length ? data.meta.next_cursor : null;
  if (next && next === cursor) throw new Error('OpenAlex repeated cursor');
  return {items, next: next || '', complete:!next && !excluded && !identity.openalexRequireEvidence,partial:!next && (!!excluded || !!identity.openalexRequireEvidence), detail:'OpenAlex author ' + id + '; provider total ' + data.meta.count + '; ' + excluded + ' records excluded for member identity evidence' + (identity.openalexRequireEvidence ? '; merged author profile requires publication-level proof; coverage partial' : '')};
}
function pubSemanticPage_(source, cursor) {
  const id = pubAuthorId_(source.url, source.platform), offset = Number(cursor || 0);
  const fields = 'title,abstract,authors,venue,year,publicationDate,publicationTypes,externalIds,url';
  const data = JSON.parse(pubHttp_('https://api.semanticscholar.org/graph/v1/author/' + id + '/papers?fields=' + fields + '&limit=100&offset=' + offset, source.platform));
  if (!Array.isArray(data.data)) throw new Error('Unexpected Semantic Scholar response');
  const next = data.next == null ? '' : String(data.next);
  if (next && Number(next) <= offset) throw new Error('Semantic Scholar repeated offset');
  return {items:data.data.map(w => ({id:w.paperId, title:w.title, doi:w.externalIds && w.externalIds.DOI,
    link:w.url, date:w.publicationDate || w.year, authors:(w.authors || []).map(a => a.name), venue:w.venue,
    type:(w.publicationTypes || []).join('; '), abstract:w.abstract})), next, complete:!next, detail:'Semantic Scholar author ' + id};
}
function pubScholarPage_(source, cursor) {
  if (PropertiesService.getScriptProperties().getProperty('SERPAPI_API_KEY')) return pubSerpScholarPage_(source,cursor);
  const start = Number(cursor || 0), user = pubAuthorId_(source.url, source.platform);
  const html = pubHttp_('https://scholar.google.com/citations?user=' + user + '&hl=en&cstart=' + start + '&pagesize=100&sortby=pubdate', source.platform);
  const blocks = html.match(/<tr\b[^>]*class=["'][^"']*gsc_a_tr[^"']*["'][\s\S]*?<\/tr>/gi) || [];
  const items = blocks.map(block => {
    const title = block.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*class=["']gsc_a_at["'][^>]*>([\s\S]*?)<\/a>/i)
      || block.match(/<a\b[^>]*class=["']gsc_a_at["'][^>]*href=["']([^"']+)["'][^>]*>([\s\S]*?)<\/a>/i);
    if (!title) throw new Error('Scholar title layout changed');
    const grays = [...block.matchAll(/<div class=["']gs_gray["'][^>]*>([\s\S]*?)<\/div>/gi)].map(m => pubPlain_(m[1]));
    const date = block.match(/<span\b[^>]*class=["'][^"']*gsc_a_h[^"']*["'][^>]*>(\d{4})<\/span>/i);
    const link = 'https://scholar.google.com' + pubPlain_(title[1]);
    return {id:link, title:pubPlain_(title[2]), link, date:date ? date[1] : '', authors:(grays[0] || '').split(/,\s*/).filter(Boolean),
      authorsTruncated:/\.\.\.|…/.test(grays[0] || ''), venue:grays[1] || '', type:'Unknown'};
  });
  if (!items.length && !/gsc_a_nn|gsc_a_b/.test(html)) throw new Error('Scholar publication list unavailable');
  const more = html.match(/<button\b[^>]*id=["']gsc_bpf_more["'][^>]*>/i);
  if (!more) throw new Error('Scholar pagination control missing; coverage unverified');
  const complete = /\bdisabled\b/i.test(more[0]);
  return {items, next:complete ? '' : String(start + 100), complete, detail:'Scholar listing; author names/venue may be abbreviated, no inferred DOI'};
}
function pubScopusPage_(source, cursor) {
  if (!PropertiesService.getScriptProperties().getProperty('SCOPUS_API_KEY')) {
    // Public redirect/login pages cannot establish API access or bibliography coverage.
    const e = new Error('Scopus requires an API key with author-search access; website coverage unverified'); e.blocked = true; throw e;
  }
  const offset = Number(cursor || 0), id = pubAuthorId_(source.url, source.platform);
  const data = JSON.parse(pubHttp_('https://api.elsevier.com/content/search/scopus?query=' + encodeURIComponent('AU-ID(' + id + ')' + (ASRI_PUB.MIN_PUBLICATION_YEAR ? ' AND PUBYEAR > ' + (Number(ASRI_PUB.MIN_PUBLICATION_YEAR)-1) : '')) + '&view=COMPLETE&count=25&start=' + offset + '&httpAccept=application/json', source.platform));
  const results = data['search-results']; if (!results || !Array.isArray(results.entry)) throw new Error('Unexpected Scopus response');
  if (results.entry.some(e => e.error)) throw new Error('Scopus response error');
  const items = results.entry.map(w => ({id:w['dc:identifier'], title:w['dc:title'], doi:w['prism:doi'], link:w['prism:url'],
    date:w['prism:coverDate'], authors:(w.author || []).map(a => a.authname), venue:w['prism:publicationName'], type:w.subtypeDescription || w['prism:aggregationType']}));
  const complete = offset + items.length >= Number(results['opensearch:totalResults']);
  if (!items.length && !complete) throw new Error('Scopus empty page before total reached');
  return {items, next:complete ? '' : String(offset + items.length), complete, detail:'Scopus author search'};
}
function pubPublicHtmlPage_(source, cursor) {
  const url = cursor || source.url, html = pubHttp_(url, source.platform), items = [];
  // Structured article records are accepted; a profile page alone is never a publication.
  const visit = value => {
    if (!value || typeof value !== 'object') return;
    if (Array.isArray(value)) { value.forEach(visit); return; }
    const types = [].concat(value['@type'] || []);
    if (types.some(t => /^(ScholarlyArticle|Article|CreativeWork|Chapter)$/.test(t)) && (value.headline || value.name)) {
      const authors = [].concat(value.author || []).map(a => typeof a === 'string' ? a : a.name);
      const identifiers = [].concat(value.identifier || []).map(i => typeof i === 'string' ? i : i.value || '');
      items.push({id:value['@id'] || value.url, title:value.headline || value.name, doi:identifiers.find(pubDoi_) || '', link:value.url || url,
        date:value.datePublished, authors, venue:value.isPartOf && value.isPartOf.name, type:types[0], abstract:value.abstract || value.description});
    }
    Object.keys(value).filter(k => k !== 'author').forEach(k => { if (typeof value[k] === 'object') visit(value[k]); });
  };
  for (const match of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try { visit(JSON.parse(match[1])); } catch (_) {}
  }
  // CRIS/Pure publication cards: keep DOI/title records even if detailed metadata is unavailable.
  if (source.platform === 'Technion CRIS') {
    const cards = html.match(/<li\b[^>]*class=["'][^"']*list-result-item[^"']*["'][\s\S]*?<\/li>/gi) || [];
    cards.forEach(card => {
      const title = card.match(/<a\b[^>]*href=["']([^"']*\/publications\/[^"']+)["'][^>]*>[\s\S]*?<span[^>]*>([\s\S]*?)<\/span>/i);
      if (!title) return;
      const doi = card.match(/https?:\/\/(?:dx\.)?doi\.org\/([^"'<\s]+)/i);
      const authors = [...card.matchAll(/<a\b[^>]*class=["'][^"']*person[^"']*["'][^>]*>([\s\S]*?)<\/a>/gi)].map(m => pubPlain_(m[1]));
      const date = pubPlain_(card).match(/\b(?:19|20)\d{2}\b/);
      items.push({id:pubPlain_(title[1]), title:pubPlain_(title[2]), doi:doi && pubPlain_(doi[1]), link:pubAbsolute_(url, pubPlain_(title[1])), authors,
        date:date && date[0], type:'Unknown'});
    });
  }
  // Only an explicit next link is safe to follow. No assumed pagination or exhaustive success.
  const next = html.match(/<a\b[^>]*href=["']([^"']+)["'][^>]*rel=["']next["'][^>]*>/i)
    || html.match(/<a\b[^>]*rel=["']next["'][^>]*href=["']([^"']+)["'][^>]*>/i);
  if (!items.length) { const e = new Error(source.platform + ' exposes no supported publication metadata; coverage unverified'); e.blocked = true; throw e; }
  return {items, next:next ? pubAbsolute_(url, pubPlain_(next[1])) : '', complete:false,
    partial:!next, detail:'Public structured metadata collected; exhaustive site coverage unverified'};
}
function pubAbsolute_(base, href) {
  if (/^https?:\/\//i.test(href)) {
    if (href.match(/^https?:\/\/[^/]+/i)[0] !== base.match(/^https?:\/\/[^/]+/i)[0]) throw new Error('Pagination changed host');
    return asriUrl_(href);
  }
  const origin = base.match(/^https?:\/\/[^/]+/i)[0];
  return asriUrl_(href[0] === '/' ? origin + href : base.replace(/[?#].*$/, '').replace(/[^/]*$/, '') + href);
}
function pubAcquirePage_(source, cursor) {
  if (source.platform === 'OpenAlex') return pubOpenAlexPage_(source, cursor);
  if (source.platform === 'Semantic Scholar') return pubSemanticPage_(source, cursor);
  if (source.platform === 'Google Scholar') return pubScholarPage_(source, cursor);
  if (source.platform === 'Scopus') return pubScopusPage_(source, cursor);
  if (source.platform === 'Crossref') return pubCrossrefPage_(source, cursor);
  return pubPublicHtmlPage_(source, cursor);
}
function pubCrossref_(p) {
  const w = JSON.parse(pubHttp_('https://api.crossref.org/works/' + encodeURIComponent(p.doi) + '?mailto=asri-recipient-1%40example.invalid', 'Crossref')).message;
  if (!w || pubDoi_(w.DOI) !== p.doi) throw new Error('Crossref DOI mismatch');
  const authors = (w.author || []).map(a => [a.given, a.family].filter(Boolean).join(' ') || a.name).filter(Boolean);
  if (authors.length >= p.authors.length && authors.length) p.authors = authors;
  if (w.abstract && pubPlain_(w.abstract).length > p.abstract.length) p.abstract = pubPlain_(w.abstract);
  if (w['container-title'] && w['container-title'][0]) p.venue = w['container-title'][0];
  // Crossref labels EGU meeting abstracts posted-content; keep the verified conference type.
  if (w.type && !(p.type === 'conference-abstract' && w.type === 'posted-content' && /^10\.5194\/egusphere-egu\d{2}-/.test(p.doi))) p.type = pubType_(w.type);
  const publishedDate = pubCrossrefPublishedDate_(w);
  if (w.type) {
    let origin = p.provenance.find(s => s.platform === 'Crossref metadata' && s.id === p.doi && s.publicationType === w.type);
    if (!origin) {
      origin = {platform:'Crossref metadata',id:p.doi,publicationType:w.type,venueType:w.type === 'journal-article' ? 'journal' : ''};
      p.provenance.push(origin);
    }
    if (w.type === 'journal-article' && publishedDate) origin.publicationDate = publishedDate;
  }
  if (publishedDate) p.date = publishedDate;
  if (authors.length && !/\.\.\.|…/.test(authors.join(' '))) p.note = p.note.replace('Provider reports truncated authors; enrichment needed','').replace(/^;\s*/, '');
  p.enriched = true;
  return p;
}
