// Exact titles and normalized DOI identities implement the founder's duplicate policy.
function pubTitleIdentity_(title) {
  // Review notes expose equivalent catalog-number spacing and literal math rendering.
  return pubPlain_(title).normalize('NFKC').toLowerCase().replace(/\$(?:\\alpha|α)\$/g,'α')
    .replace(/\bk\s+α/g,'kα').replace(/(\d)\s*\+\s*(?=\d)/g,'$1+').replace(/\s+/g,' ').trim();
}
function pubPublicationAliases_(p) {
  const doi = pubDoi_(p.doi);
  return pubUnique_([p.key,doi ? 'doi:' + doi : '']
    .concat(p.provenance.filter(s => s.platform === 'ASRI deduplication').map(s => s.id)));
}
function pubJournalRank_(p) {
  const venue = asriText_(p.venue), doi = pubDoi_(p.doi);
  const origins = p.provenance.filter(s => s.platform !== 'ASRI deduplication');
  // A journal record can be discovered through a university database; rank its venue, not acquisition platform.
  if (/^10\.(?:48550|5281|1101|21203|20944)\//.test(doi)
    || /\b(?:arxiv|biorxiv|medrxiv|zenodo|figshare|dataverse|repository|repositories|preprint|ssrn|research square)\b/i.test(venue)
    || origins.some(s => s.venueType === 'repository')) return 0;
  if (origins.some(s => s.venueType === 'journal' || /^(?:journal[-_ ]?article|JournalArticle)$/i.test(s.publicationType || ''))
    || /\b(?:journal|transactions)\b/i.test(venue)
    || /^(?:nature(?:\s|$)|science(?: advances)?$|cell(?:\s|$)|physica(?:\s|$))/i.test(venue)) return 3;
  if (/\buniversity\b(?!\s+press)/i.test(venue)) return 0;
  if (/\b(?:conference|proceedings|symposium|meeting|workshop|lecture notes)\b/i.test(venue)
    || /conference|proceedings|book|preprint/i.test(p.type || '')) return 1;
  return pubType_(p.type) === 'article' && venue ? 2 : 1;
}
function pubPreferredPublication_(a,b) {
  const doiA = pubDoi_(a.doi), doiB = pubDoi_(b.doi);
  if (!!doiA !== !!doiB) return doiA ? a : b;
  if (doiA) {
    const rankA = pubJournalRank_(a), rankB = pubJournalRank_(b);
    if (rankA !== rankB) return rankA > rankB ? a : b;
  }
  // Equal evidence keeps a stable identity, independent of discovery order.
  return a.key.localeCompare(b.key,'en') <= 0 ? a : b;
}
function pubDistinctAnnualEguAbstracts_(a,b) {
  const first=pubDoi_(a.doi).match(/^10\.5194\/egusphere-egu(\d{2})-\d+$/);
  const second=pubDoi_(b.doi).match(/^10\.5194\/egusphere-egu(\d{2})-\d+$/);
  return !!(first && second && first[1] !== second[1]);
}
function pubDedupMerge_(winner,other) {
  const merged = pubMerge_(winner,other), sameDoi = !!pubDoi_(winner.doi) && pubDoi_(winner.doi) === pubDoi_(other.doi);
  if (!sameDoi) {
    // Preserve the preferred version's bibliographic fields; fill genuine gaps only.
    for (const field of ['title','link','date','venue','type']) if (winner[field] && winner[field] !== 'Unknown') merged[field] = winner[field];
    if (winner.key !== other.key && !merged.provenance.some(s => s.platform === 'ASRI deduplication' && s.id === other.key)) {
      merged.provenance.push({platform:'ASRI deduplication',id:other.key,doi:pubDoi_(other.doi),title:other.title,venue:other.venue,
        url:other.link,date:other.date,publicationType:other.type});
    }
  }
  merged.doi = pubDoi_(winner.doi);
  merged.key = merged.doi ? 'doi:' + merged.doi : winner.key;
  merged.type = pubType_(merged.type);
  merged.enriched = sameDoi ? winner.enriched || other.enriched : winner.enriched;
  return merged;
}
function pubDeduplicate_(publications) {
  const records = publications.map(p => {
    const doi=pubDoi_(p.doi),key=doi ? 'doi:' + doi : p.key;
    return {...p,doi,key,provenance:p.provenance.concat(p.key !== key ? [{platform:'ASRI deduplication',id:p.key,doi}] : [])};
  });
  const parent = records.map((_,i) => i), root = i => {while (parent[i] !== i) {parent[i] = parent[parent[i]];i = parent[i];}return i;};
  const join = (a,b) => {a=root(a);b=root(b);if (a !== b) parent[b]=a;};
  const aliases = new Map(), providers = new Map(), titles = new Map();
  records.forEach((p,i) => {
    pubPublicationAliases_(p).forEach(alias => {if (aliases.has(alias)) join(i,aliases.get(alias));else aliases.set(alias,i);});
    p.provenance.filter(s => s.id && s.platform !== 'ASRI deduplication').forEach(s => {
      const id = JSON.stringify([s.platform,s.id]);
      let group = providers.get(id);
      if (!group) {group = {withoutDoi:undefined,byDoi:new Map()};providers.set(id,group);}
      // A DOI-less version can bridge DOI variants; otherwise only equal DOIs share identity.
      if (!p.doi) {
        if (group.withoutDoi !== undefined) join(i,group.withoutDoi);
        else {group.withoutDoi = i;group.byDoi.forEach(j => join(i,j));}
      } else {
        if (group.byDoi.has(p.doi)) join(i,group.byDoi.get(p.doi));
        else group.byDoi.set(p.doi,i);
        if (group.withoutDoi !== undefined) join(i,group.withoutDoi);
      }
    });
    const title = pubTitleIdentity_(p.title);
    if (title) {const group=titles.get(title) || [];group.push(i);titles.set(title,group);}
  });
  titles.forEach(group => {if (group.some(i => records[i].doi)) group.slice(1).forEach(i => {
    if (!pubDistinctAnnualEguAbstracts_(records[group[0]],records[i])) join(group[0],i);
  });});
  const groups = new Map();records.forEach((_,i) => {const id=root(i),group=groups.get(id) || [];group.push(i);groups.set(id,group);});
  const result=[], replacements=[];
  groups.forEach(indices => {
    const winner = indices.map(i => records[i]).reduce(pubPreferredPublication_);
    let merged = winner;
    indices.forEach(i => {if (records[i] !== winner) merged=pubDedupMerge_(merged,records[i]);});
    result.push(merged);
    indices.forEach(i => {if (publications[i].key !== merged.key) replacements.push({from:publications[i].key,to:merged.key});});
  });
  return {publications:result,removed:records.length-result.length,replacements};
}

// Dry-run only: deploying this helper never modifies current workbook data.
function previewPublicationDeduplication() {
  const stored=pubRows_('PublicationData').map(pubFromRow_),plan=pubDeduplicate_(stored);
  return {before:stored.length,after:plan.publications.length,removed:plan.removed,replacements:plan.replacements};
}
