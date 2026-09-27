// Public Europe PMC metadata needs no account, payment method or paid quota.
function pubExactMetadataTitle_(title) {
  return pubPlain_(title).toLowerCase().replace(/\.$/,'').trim();
}
function pubExactMetadataAuthor_(name) {
  return pubCrossrefNameKey_(name).replace(/^the /,'');
}
function pubEuropePmcAbstract_(publication) {
  const wait = pubProviderDeadline_('Europe PMC')-Date.now();
  if (wait > 0) { const error = new Error('Europe PMC cooldown deferred'); error.retryable = true; error.deferred = true; throw error; }
  const url = 'https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=' + encodeURIComponent('DOI:' + publication.doi) + '&format=json&resultType=core&pageSize=5';
  const data = JSON.parse(pubHttp_(url,'Europe PMC'));
  if (!Number.isFinite(Number(data.hitCount)) || !data.resultList || !Array.isArray(data.resultList.result)) throw new Error('Unexpected Europe PMC response');
  if (Number(data.hitCount) > 5) throw new Error('Europe PMC exact DOI metadata ambiguous');
  const knownAuthors = publication.authors.map(pubExactMetadataAuthor_);
  const candidates = data.resultList.result.filter(record => record.id && record.source && pubDoi_(record.doi) === publication.doi
    && pubExactMetadataTitle_(record.title) === pubExactMetadataTitle_(publication.title)
    && (record.authorList && record.authorList.author || []).some(author => {
      const name = author.collectiveName || [author.firstName,author.lastName].filter(Boolean).join(' ') || author.fullName;
      return name && knownAuthors.includes(pubExactMetadataAuthor_(name));
    }));
  const record = candidates.filter(r=>r.abstractText).sort((a,b)=>b.abstractText.length-a.abstractText.length)[0];
  if (!record) {
    publication.note = pubUnique_([publication.note,'Europe PMC exact DOI checked; no author-verified abstract available']).join('; ');
    return false;
  }
  const abstract = pubPlain_(record.abstractText);
  if (!abstract) throw new Error('Europe PMC abstract empty after parsing');
  if (abstract.length > 49000) throw new Error('Europe PMC abstract exceeds the existing cell contract');
  publication.abstract = abstract;
  const id = record.source + ':' + record.id;
  if (!publication.provenance.some(origin=>origin.platform==='Europe PMC' && origin.id===id)) {
    publication.provenance.push({sourceId:'europepmc-metadata-' + publication.doi,platform:'Europe PMC',id,url});
  }
  publication.note = pubUnique_([publication.note,'Europe PMC exact DOI checked; title and author verified abstract recovered']).join('; ');
  return true;
}
function recoverMissingPublicationAbstracts() {
  return pubLoggedRun_('recoverMissingPublicationAbstracts','Metadata recovery',() => {
    const lock = pubOperationLock_(1000,'Metadata recovery'), started = Date.now();
    let publications,attempted=0,recovered=0,deferred=false;
    try {
      publications = pubRows_('PublicationData').map(pubFromRow_);
      for (let i=0;i<publications.length;i++) {
        const p=publications[i];
        if (!pubInScope_(p) || !pubHasVerifiedAssociation_(p) || !p.doi || p.abstract || /Europe PMC exact DOI checked/.test(p.note)) continue;
        pubCheckTaskStop_();
        if (Date.now()-started >= ASRI_PUB.BUDGET_MS-15000) break;
        pubProgress_('Metadata recovery','PublicationData!' + (i+2),p.doi,true);
        attempted++;
        try { if (pubEuropePmcAbstract_(p)) recovered++; }
        catch (error) {
          if (error.publicationStopped) throw error;
          pubDebug_('WARN','ExactAbstractRecoveryFailed',{doi:p.doi,platform:'Europe PMC'},{message:error.message,retryable:!!error.retryable});
          if (error.retryable) { deferred=true; break; }
          p.note=pubUnique_([p.note,'Europe PMC exact DOI checked; ' + error.message]).join('; ');
        }
        Utilities.sleep(300);
      }
      const pending=publications.filter(p=>pubInScope_(p) && pubHasVerifiedAssociation_(p) && p.doi && !p.abstract && !/Europe PMC exact DOI checked/.test(p.note)).length;
      return {attempted,recovered,pending,deferred,nextDelayMs:deferred ? Math.max(60000,pubProviderDeadline_('Europe PMC')-Date.now()) : 0};
    } finally {
      try { if (publications && attempted) pubWrite_('PublicationData',publications.map(pubToRow_)); }
      finally { lock.releaseLock(); }
    }
  });
}
function recoverSavedRepositoryMetadata() {
  return pubLoggedRun_('recoverSavedRepositoryMetadata','Repository recovery',() => {
    const lock=pubOperationLock_(1000,'Repository recovery'),started=Date.now();
    let publications,attempted=0,recovered=0,deferred=false;
    try {
      publications=pubRows_('PublicationData').map(pubFromRow_);
      for (const p of publications) {
        if (!pubInScope_(p) || !pubHasVerifiedAssociation_(p) || p.abstract || /Exact repository recovery checked v2/.test(p.note)) continue;
        const origin=p.provenance.find(s=>s.platform==='Google Scholar' && /^\d{4}\.\d{4,5}$/.test(s.arxivId || ''));
        if (!origin) continue;
        pubCheckTaskStop_();
        if (Date.now()-started >= ASRI_PUB.BUDGET_MS-15000) break;
        attempted++;
        try {
          if (pubArxivMetadata_(p,'https://arxiv.org/abs/' + origin.arxivId)) recovered++;
          p.note=pubUnique_([p.note,'Exact repository recovery checked v2; exact ID and author verified']).join('; ');
        } catch (error) {
          if (error.publicationStopped) throw error;
          pubDebug_('WARN','RepositoryRenderingRecoveryFailed',{doi:p.key,platform:'arXiv'},{message:error.message,retryable:!!error.retryable});
          if (error.retryable) {deferred=true;break;}
          p.note=pubUnique_([p.note,'Exact repository recovery checked v2; ' + error.message]).join('; ');
        }
      }
      const pending=publications.filter(p=>pubInScope_(p) && pubHasVerifiedAssociation_(p) && !p.abstract && !/Exact repository recovery checked v2/.test(p.note)
        && p.provenance.some(s=>s.platform==='Google Scholar' && /^\d{4}\.\d{4,5}$/.test(s.arxivId || ''))).length;
      return {attempted,recovered,pending,deferred};
    } finally {
      try {if (publications && attempted) pubWrite_('PublicationData',publications.map(pubToRow_));}
      finally {lock.releaseLock();}
    }
  });
}
