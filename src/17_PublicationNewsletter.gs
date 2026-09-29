const ASRI_NEWSLETTER = Object.freeze({
  RECIPIENT:'asri-recipient-1@example.invalid', CLIENTS:['asri-recipient-2@example.invalid','asri-recipient-3@example.invalid'], HANDLER:'retryPendingPublicationNewsletter',
  MAX_ARTICLES:20, MAX_BYTES:75000, QUOTA_DELAY_MS:86400000
});

function pubNewsletterActiveMembers_() {
  const sheet = SpreadsheetApp.openById(ASRI_PUB.SOURCE_ID).getSheetByName('Members');
  if (!sheet || sheet.getRange(1,1,1,5).getValues()[0].join('|') !== 'Member ID|Name|Department|Is ASRI worker|Is Post-relevant') {
    throw new Error('Newsletter requires the verified Members headers and active-member flags');
  }
  const rows = sheet.getLastRow() < 2 ? [] : sheet.getRange(2,1,sheet.getLastRow()-1,5).getValues();
  const flagged = value => value === true || String(value).trim() === '1';
  return new Set(rows.filter(row => flagged(row[3]) || flagged(row[4])).map(row => asriText_(asriUnliteral_(row[1]))));
}
function pubNewsletterMemberCompare_(a, b) {
  // Academic titles do not determine the alphabetical owner; retain workbook names for display.
  return pubCrossrefNames_(a)[0].localeCompare(pubCrossrefNames_(b)[0],'en',{sensitivity:'base'}) || a.localeCompare(b,'en');
}
function pubNewsletterArticleType_(type) {
  // Use the shared provider-type normalization; never infer an article from its title or venue.
  return pubType_(type) === 'article';
}
function pubNewsletterSelection_(publications, decisions, activeMembers) {
  const selected = pubUpsert_([],publications.filter((p,i) => decisions[i].value === 'Yes' && pubNewsletterArticleType_(p.type) && pubInScope_(p) && pubHasVerifiedAssociation_(p)));
  return selected.map(publication => {
    const active=publication.members.filter(name => activeMembers.has(name));
    return {publication,owner:(active.length ? active : publication.members).slice().sort(pubNewsletterMemberCompare_)[0] || 'ASRI member not supplied'};
  })
    .sort((a,b) => pubNewsletterMemberCompare_(a.owner,b.owner) || a.publication.title.localeCompare(b.publication.title,'en')
      || a.publication.key.localeCompare(b.publication.key,'en'));
}
function pubNewsletterShortAuthor_(value) {
  let name = asriText_(value).replace(/^(?:(?:prof\.?|dr\.?)\s+)+/i,'');
  if (!name || /\bet\s+al\b|\.\.\.|…/i.test(name)) throw new Error('A full author name is required; abbreviated author lists cannot be expanded');
  // Preserve a single-name author; no given/family boundary can be established safely.
  if (!/[\s,]/.test(name)) {
    const attached = name.match(/^((?:\p{L}\.)+)(\p{L}.+)$/u);
    if (!attached) return name;
    name = attached[1] + ' ' + attached[2];
  }
  const suffixMatch=name.match(/,\s*(jr\.?|sr\.?|ii|iii|iv)$/i), commaSuffix=suffixMatch ? suffixMatch[1] : '';
  if (suffixMatch) name=name.slice(0,suffixMatch.index).trim();
  let given, family;
  const comma = name.indexOf(',');
  if (comma >= 0) { family=name.slice(0,comma).trim(); given=name.slice(comma+1).trim(); }
  else {
    const parts = name.split(/\s+/), trailingInitials = parts.slice(1).every(part => /^(?:\p{L}\.)+$/u.test(part));
    if (trailingInitials) { family=parts[0]; given=parts.slice(1).join(' '); }
    else {
      let end=parts.length-1;
      const suffix = /^(?:jr\.?|sr\.?|ii|iii|iv)$/i.test(parts[end]) ? parts.pop() : '';
      end=parts.length-1;
      while (end > 1 && /^(?:de|del|della|da|das|do|dos|du|van|von|den|der|ter|ten|la|le|el|al|bin|ibn|bint|st\.?)$/i.test(parts[end-1])) end--;
      family=parts.slice(end).join(' ') + (suffix ? ' ' + suffix : ''); given=parts.slice(0,end).join(' ');
    }
  }
  if (!given || !family) return name;
  const initials = given.split(/\s+/).map(part => part.split(/[-‐‑]/).map(piece => {
    const letters = piece.match(/\p{L}/gu) || [];
    const existing = /^(?:\p{L}\.)+$/u.test(piece) || /^[\p{Lu}]{2,3}$/u.test(piece);
    return (existing ? letters : letters.slice(0,1)).map(letter => letter.toUpperCase() + '.').join(' ');
  }).join('-')).filter(Boolean).join(' ');
  return (initials ? initials + ' ' + family : name) + (commaSuffix ? ' ' + commaSuffix : '');
}
function pubNewsletterCompleteAuthors_(authors, note) {
  return Array.isArray(authors) && authors.length > 0 && !/truncated authors/i.test(note || '')
    && authors.every(name => asriText_(name) && !/\bet\s+al\b|\.\.\.|…/i.test(name));
}
function pubNewsletterAuthors_(detail) {
  const fullAuthors = pubNewsletterDetailAuthors_(detail);
  const authors=pubNewsletterDisplayAuthors_(detail,fullAuthors).map(name => asriText_(name)
    .replace(/\bet\s+al\b\.?|\.\.\.|…/gi,'').replace(/[,;]\s*$/,'').trim()).filter(Boolean);
  const names=authors.map(pubNewsletterShortAuthor_).join(', ');
  return (names || 'Author names not supplied') + (detail.authorsComplete === false || !pubNewsletterCompleteAuthors_(fullAuthors) ? ' (full author list not supplied)' : '');
}
function pubNewsletterDetailAuthors_(detail) {
  return detail.authorsOverflow ? pubAuthorsFromCell_(detail.authorsOverflow.key,'[ASRI AuthorsOverflow ' + JSON.stringify(detail.authorsOverflow) + ']\n') : Array.isArray(detail.authors) ? detail.authors : [];
}
function pubNewsletterDisplayAuthors_(detail, authors) {
  const owner = asriText_(detail.owner);
  if (!owner || owner === 'ASRI member not supplied') return authors;
  const memberNames = pubCrossrefNames_(owner), member = memberNames[0], keys = new Set(memberNames.map(pubCrossrefNameKey_));
  let index = authors.findIndex(name => keys.has(pubCrossrefNameKey_(name)));
  if (index < 0) {
    const short = pubNewsletterShortAuthor_(member), matches = authors.map((name,i) => {
      try { return pubNewsletterShortAuthor_(name) === short ? i : -1; } catch (_) { return -1; }
    }).filter(i => i >= 0);
    if (matches.length === 1) index = matches[0];
  }
  return [index < 0 ? member : authors[index],...authors.filter((_,i) => i !== index)];
}
function pubNewsletterRowCompare_(a,b) {
  const left=JSON.parse(a[10]), right=JSON.parse(b[10]);
  return pubNewsletterMemberCompare_(left.owner || a[6],right.owner || b[6]) || a[5].localeCompare(b[5],'en') || a[0].localeCompare(b[0],'en');
}

function pubNewsletterRows_() {
  const name = 'NewsletterDelivery', book = pubStorageBook_(name);
  const sheet = book.getSheetByName(name) || book.insertSheet(name);
  // A Sheets timeout may interrupt creation after the tab exists but before headers are saved.
  if (!sheet.getLastRow()) {
    sheet.getRange(1,1,1,ASRI_PUB.HEADERS[name].length).setValues([ASRI_PUB.HEADERS[name]]);
    sheet.setFrozenRows(1);
  }
  return pubRows_(name).map(row => row.map(asriUnliteral_));
}
function pubNewsletterAliases_(publication) {
  return pubUnique_(pubPublicationAliases_(publication).concat(publication.provenance.filter(p => p.id && p.platform !== 'ASRI deduplication')
    .map(p => 'provider:' + JSON.stringify([p.platform,p.id]))));
}
function pubQueueNewsletter_(publications, decisions, context) {
  const selected = pubNewsletterSelection_(publications,decisions,pubNewsletterActiveMembers_());
  const eligible = new Set(selected.flatMap(item => pubNewsletterAliases_(item.publication)));
  const rows = pubNewsletterRows_().filter(row => row[2] !== 'Pending' || JSON.parse(row[1]).some(alias => eligible.has(alias))), seen = new Map(), superseded = new Set();
  rows.forEach(row => JSON.parse(row[1]).forEach(alias => seen.set(alias,row)));
  selected.forEach(({publication,owner}) => {
    const detail = {...context,year:pubScopeLabel_(),owner,authors:publication.authors,
      authorsComplete:pubNewsletterCompleteAuthors_(publication.authors,publication.note),publicationType:publication.type};
    if (JSON.stringify(detail).length > 49000) {
      detail.authorsOverflow = pubOverflowReference_(pubAuthorsCell_(publication,true));delete detail.authors;
    }
    const aliases = pubNewsletterAliases_(publication), matches = pubUnique_(aliases.map(alias => seen.get(alias)));
    const previous = matches.find(row => row[2] === 'Sent') || matches.find(row => row[2] === 'Sending') || matches[0];
    matches.forEach(row => {if (row !== previous && row[2] === 'Pending') superseded.add(row);});
    if (previous) {
      // Keep provider aliases as DOI-less records acquire DOIs or additional member sources.
      previous[1] = JSON.stringify(pubUnique_(JSON.parse(previous[1]).concat(aliases)));
      if (previous[2] === 'Pending') {
        previous[0]=publication.key; previous[5]=publication.title; previous[6]=publication.members.join('; ');
        previous[7]=publication.date; previous[8]=publication.venue; previous[9]=publication.link;
        previous[10]=JSON.stringify(detail);
      }
      aliases.forEach(alias => seen.set(alias,previous));
      return;
    }
    const row = [publication.key,JSON.stringify(aliases),'Pending','',formatAsriTimestamp(),publication.title,
      publication.members.join('; '),publication.date,publication.venue,publication.link,
      JSON.stringify(detail)];
    rows.push(row); aliases.forEach(alias => seen.set(alias,row));
  });
  pubWrite_('NewsletterDelivery',rows.filter(row => !superseded.has(row)));
  SpreadsheetApp.flush();
}
function pubClearNewsletterTriggers_() {
  ScriptApp.getProjectTriggers().filter(t => t.getHandlerFunction() === ASRI_NEWSLETTER.HANDLER)
    .forEach(t => ScriptApp.deleteTrigger(t));
}
function pubScheduleNewsletter_(delayMs) {
  pubClearNewsletterTriggers_();
  if (pubStopRequested_()) return;
  ScriptApp.newTrigger(ASRI_NEWSLETTER.HANDLER).timeBased().after(delayMs).create();
  if (pubStopRequested_()) pubClearNewsletterTriggers_();
}
function pubNewsletterStatus_(status, detail, extra = {}) {
  pubState_('Newsletter',status,detail);
  pubDebug_(status === 'Sent' || status === 'No new articles' ? 'INFO' : 'WARN','NewsletterDelivery',null,{status,detail,...extra});
  return {status,...extra};
}
function retryPendingPublicationNewsletter() {
  return pubLoggedRun_('retryPendingPublicationNewsletter','Newsletter',() => {
    let lock;
    try { lock = pubOperationLock_(1000,'Newsletter'); return pubDeliverNewsletter_(); }
    catch (error) {
      if (error.publicationBusy) pubScheduleNewsletter_(60000);
      throw error;
    } finally { if (lock) lock.releaseLock(); }
  });
}
function pubDeliverNewsletter_() {
  if (pubStopRequested_()) return pubStoppedResult_();
  pubClearNewsletterTriggers_();
  const rows = pubNewsletterRows_();
  const uncertain = rows.filter(row => row[2] === 'Sending');
  if (uncertain.length) return pubNewsletterStatus_('Needs review',uncertain.length + ' articles have uncertain delivery; inspect Asri inbox and batch IDs before retrying');
  // Recheck type on retries too: older queues may contain entries allowed by the superseded all-types policy.
  const pending = rows.filter(row => row[2] === 'Pending' && pubNewsletterArticleType_(JSON.parse(row[10]).publicationType)).sort(pubNewsletterRowCompare_);
  if (!pending.length) return pubNewsletterStatus_('No new articles','No unsent in-scope articles classified Yes; non-article or unknown-type entries are not sent');
  const ready=pending, needsMetadata=pending.filter(row => {
    const detail=JSON.parse(row[10]);return detail.authorsComplete === false || !pubNewsletterCompleteAuthors_(pubNewsletterDetailAuthors_(detail));
  }).length;
  let quota;
  try {
    if (Session.getEffectiveUser().getEmail().toLowerCase() !== ASRI_NEWSLETTER.RECIPIENT) {
      return pubNewsletterStatus_('Needs authorization','Run as ' + ASRI_NEWSLETTER.RECIPIENT + '; queued articles retained');
    }
    quota = MailApp.getRemainingDailyQuota();
  } catch (error) {
    return pubNewsletterStatus_('Needs authorization',pubLogText_(error.message) + '; queued articles retained');
  }
  if (quota < 1 + ASRI_NEWSLETTER.CLIENTS.length) {
    pubScheduleNewsletter_(ASRI_NEWSLETTER.QUOTA_DELAY_MS);
    return pubNewsletterStatus_('Deferred','Free mail quota exhausted; retry in 24 hours',{pending:pending.length});
  }
  const batchId = Utilities.getUuid(), selected = [];
  let message;
  for (const row of ready.slice(0,ASRI_NEWSLETTER.MAX_ARTICLES)) {
    const candidate = pubNewsletterMessage_(selected.concat([row]),batchId,ready.length);
    const bytes = Utilities.newBlob(candidate.htmlBody + candidate.body).getBytes().length;
    if (bytes > ASRI_NEWSLETTER.MAX_BYTES) break;
    selected.push(row); message = candidate;
  }
  if (!selected.length) return pubNewsletterStatus_('Needs review','An article exceeds the newsletter size limit; queued data retained without truncation');
  pubCheckTaskStop_();
  // A persisted Sending checkpoint prevents automatic duplicates after ambiguous exceptions/timeouts.
  selected.forEach(row => { row[2]='Sending'; row[3]=batchId; row[4]=formatAsriTimestamp(); });
  pubWrite_('NewsletterDelivery',rows);
  SpreadsheetApp.flush();
  pubScheduleNewsletter_(60000); // Also detects an interrupted send on the next invocation.
  pubProgress_('Newsletter','NewsletterDelivery',selected.length + ' new relevant articles; batch ' + batchId,true);
  try { MailApp.sendEmail(message); }
  catch (error) { return pubNewsletterStatus_('Needs review','Send result uncertain: ' + pubLogText_(error.message),{batchId,articles:selected.length}); }
  selected.forEach(row => { row[2]='Sent'; row[4]=formatAsriTimestamp(); });
  pubWrite_('NewsletterDelivery',rows);
  SpreadsheetApp.flush();
  const remaining = pending.length-selected.length;
  pubClearNewsletterTriggers_();
  if (ready.length > selected.length) pubScheduleNewsletter_(60000);
  pubState_('Last newsletter',formatAsriTimestamp(),selected.length + ' articles; batch ' + batchId);
  return pubNewsletterStatus_('Sent',selected.length + ' articles sent to ' + ASRI_NEWSLETTER.RECIPIENT + ' and ' + ASRI_NEWSLETTER.CLIENTS.length + ' clients'
    + (needsMetadata ? '; ' + needsMetadata + ' items have incomplete author metadata' : ''),{batchId,articles:selected.length,pending:remaining,needsMetadata});
}
function pubNewsletterEscape_(value) {
  return String(value == null ? '' : value).replace(/[&<>"']/g,c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
}
function pubNewsletterLink_(value) {
  try { return asriUrl_(value); } catch (_) { return ''; }
}
function pubNewsletterMessage_(rows, batchId, total) {
  rows=rows.slice().sort(pubNewsletterRowCompare_);
  const escape = pubNewsletterEscape_, now = formatAsriTimestamp(), output = 'https://docs.google.com/spreadsheets/d/' + ASRI_PUB.OUTPUT_ID + '/edit';
  const contexts = rows.map(row => JSON.parse(row[10])), snapshot = contexts.some(c => c.snapshot);
  const incomplete = Math.max(...contexts.map(c => Number(c.incomplete) || 0));
  const year = pubUnique_(contexts.map(c => c.year)).join(', ');
  const stage = snapshot ? 'SNAPSHOT UPDATE' : 'CYCLE COMPLETE';
  const note = snapshot ? 'These findings come from a manual classification snapshot. Collection or enrichment may still be in progress.' : 'Collection attempts and classification are complete.';
  const enrichment = contexts.every(c => !c.enrichment) ? 'Metadata enrichment is currently disabled.' : 'Classification uses the metadata available at this update.';
  const coverage = incomplete ? incomplete + ' sources have incomplete coverage. This newsletter is not an exhaustive bibliography.' : 'All catalog source attempts report complete coverage.';
  const intro = rows.length + ' new space-related ' + (rows.length === 1 ? 'article' : 'articles');
  let previousOwner = '';
  const articles = rows.map((row,index) => {
    const detail=contexts[index], link=pubNewsletterLink_(row[9]), title=escape(row[5]);
    const authors=pubNewsletterAuthors_(detail), owner=detail.owner || row[6] || 'ASRI member not supplied';
    const group=owner !== previousOwner ? `<tr><td class="article" style="padding:28px 36px 12px;background:#f2f3ec;">
      <h2 style="margin:0;font:700 17px/1.4 Arial,sans-serif;color:#17685e;">${escape(owner)}</h2></td></tr>` : '';
    previousOwner=owner;
    return group + `<tr><td class="article" style="padding:24px 36px;background:#ffffff;border-bottom:2px solid #c6d3ce;overflow-wrap:anywhere;word-break:break-word;">
      <p style="margin:0 0 10px;font:700 12px/1.5 Arial,sans-serif;letter-spacing:1px;color:#17685e;">ARTICLE ${index + 1} OF ${rows.length}</p>
      <h3 style="margin:0 0 12px;font:700 20px/1.4 Arial,sans-serif;color:#182e3b;">&quot;${link ? `<a href="${escape(link)}" style="font-family:Arial,sans-serif;color:#182e3b;text-decoration:underline;">${title}</a>` : title}&quot;</h3>
      <p style="margin:0 0 8px;font:15px/1.7 Arial,sans-serif;color:#253d49;">${escape(authors)}<br><em>${escape(row[8] || 'Journal / conference not supplied')}</em></p>
      <p style="margin:0;font:13px/1.6 Arial,sans-serif;color:#4d5f68;">Date: ${escape(row[7] || 'Not supplied')}${!link ? ' &middot; Publication link unavailable' : ''}</p>
    </td></tr><tr><td height="12" style="height:12px;background:#efede6;font-size:0;line-height:0;">&nbsp;</td></tr>`;
  }).join('');
  const htmlBody = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>ASRI Research Dispatch</title>
    <style>@media(max-width:600px){.shell{width:100%!important}.masthead,.article,.summary,.footer{padding-left:22px!important;padding-right:22px!important}.headline{font-size:36px!important}}a:focus{outline:2px solid #17685e;outline-offset:4px}</style></head>
    <body style="margin:0;padding:0;background:#efede6;color:#182e3b;font-family:Arial,sans-serif;">
    <div style="display:none;max-height:0;overflow:hidden;mso-hide:all;">${escape(intro)} from ASRI members. ${escape(note)}</div>
    <table role="presentation" width="100%" cellspacing="0" cellpadding="0" border="0" style="background:#efede6;"><tr><td align="center" style="padding:28px 0;">
    <table role="presentation" class="shell" width="640" cellspacing="0" cellpadding="0" border="0" style="width:100%;max-width:640px;background:#faf9f4;border:1px solid #dedbd2;table-layout:fixed;">
    <tr><td class="masthead" style="padding:34px 36px 32px;background:#182e3b;color:#faf9f4;border-top:5px solid #80bcaa;">
    <p style="margin:0 0 28px;font:700 13px Arial,sans-serif;letter-spacing:4px;color:#b4d7ca;">ASRI &nbsp; / &nbsp; RESEARCH DISPATCH</p>
    <h1 class="headline" style="margin:0 0 16px;font:700 36px/1.2 Arial,sans-serif;">New research.<br>Space in focus.</h1>
    <p style="margin:0;font:13px/1.6 Arial,sans-serif;color:#d1dedf;">${escape(now)} &nbsp; &middot; &nbsp; ${escape(year)} PUBLICATIONS</p></td></tr>
    <tr><td class="summary" style="padding:24px 36px;background:#e8eee8;border-bottom:1px solid #dedbd2;">
    <p style="margin:0 0 9px;font:700 11px Arial,sans-serif;letter-spacing:2px;color:#17685e;">${stage}</p>
    <p style="margin:0 0 10px;font:700 22px/1.4 Arial,sans-serif;color:#182e3b;">${escape(intro)}</p>
    <p style="margin:0;font:14px/1.6 Arial,sans-serif;color:#435a5e;">${escape(note)} ${total > rows.length ? escape((total-rows.length) + ' more queued articles will follow in another issue.') : ''}</p></td></tr>
    ${articles}
    <tr><td class="footer" style="padding:28px 36px;overflow-wrap:anywhere;">
    <a href="${escape(output)}" style="display:inline-block;padding:13px 18px;background:#182e3b;color:#ffffff;font:700 14px/1.5 Arial,sans-serif;text-decoration:none;">Open publication collection &rarr;</a>
    <p style="margin:22px 0 10px;font:12px/1.7 Arial,sans-serif;color:#4d5f68;">${escape(enrichment)} ${escape(coverage)} Relevance is based on explicit space evidence in the available title or abstract.</p>
    <p style="margin:0;font:11px/1.7 Arial,sans-serif;color:#4d5f68;">ASRI Agent &middot; Sent to its own account<br>Issue ${escape(batchId)}</p>
    </td></tr></table></td></tr></table></body></html>`;
  previousOwner='';
  const body = ['ASRI RESEARCH DISPATCH',stage,now,intro,note,enrichment,coverage,'',...rows.map((row,index) => {
    const detail=contexts[index], owner=detail.owner || row[6] || 'ASRI member not supplied', heading=owner !== previousOwner ? owner+'\n' : '';
    previousOwner=owner;
    return `${heading}${index + 1}. "${row[5]}"\n${pubNewsletterAuthors_(detail)}\n${row[8] || 'Journal / conference not supplied'}\nDate: ${row[7] || 'Not supplied'}\nLink: ${pubNewsletterLink_(row[9]) || 'Unavailable'}\n`;
  }),
    total > rows.length ? (total-rows.length) + ' more queued articles will follow.' : '', 'Full collection: ' + output,'Issue: ' + batchId].filter(Boolean).join('\n');
  return {to:ASRI_NEWSLETTER.RECIPIENT,bcc:ASRI_NEWSLETTER.CLIENTS.join(','),name:'ASRI Research Dispatch',
    subject:'ASRI | ' + intro + ' | ' + now + (snapshot ? ' | Snapshot' : ''),body,htmlBody};
}
