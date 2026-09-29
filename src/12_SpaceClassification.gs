// Conservative, auditable title/abstract rules. Venue, author affiliation and topics are never inputs.
const PUB_SPACE_RULES = [
  ['astronomical subject or observatory', /\b(?:stellar (?:binar\w*|models?)|nebulae?|r[- ]process nucleosynthesis|cosmic web|active galactic nuc(?:leus|lei)|seyfert|NGC\s*\d{3,5}|Mrk\s*\d+|M87|RS Oph(?:iuchi)?|GX\s*\d+\s*\+\s*\d+|Perseus cluster|NuSTAR|XMM[- ]Newton|XRISM|Mars[-– ]Deimos)\b/i],
  ['active galactic nucleus', /\bAGN(?:s)?\b/],
  ['orbital dynamics', /\b(?:eccentric orbits?|orbit propagation|orbital (?:perturbations?|elements?|differential games?|linear[- ]quadratic))\b/i],
  ['space science', /\b(?:space science|astronom(?:y|ical)|astrophysic\w*|cosmolog\w*|exoplanet\w*|supernov\w*|galax(?:y|ies|ies')|galactic|intergalactic|interstellar|quasar\w*|pulsar\w*|neutron stars?|black holes?|gamma[- ]ray bursts?|GRBs?|IMBHs?|asteroids?|dark matter|dark energy|cosmic microwave background|stars|stellar objects?|stellar (?:evolution|population\w*|mass|atmosphere\w*|wind\w*|formation)|star formation|planetary (?:science|surface\w*|atmosphere\w*|exploration)|solar system|solar (?:corona|wind|flare\w*|magnetic)|heliosph\w*)\b/i],
  ['space system', /\b(?:C3IEL|satellites?|spacecraft|space vehicles?|launch vehicles?|space debris|orbital debris|space missions?|mission design|space telescopes?|space stations?|cubesats?|nanosatellites?|gnss|global navigation satellite|on[- ]orbit|low[- ]earth orbit|orbital (?:dynamics|mechanics|rendezvous|maneuvers?|manoeuvres?|control|transfer\w*|motion)|attitude (?:and orbit |or orbit )?control|atmospheric re[- ]entry|space re[- ]entry|re[- ]entry (?:vehicles?|trajectory|flight|guidance|heating)|earth[- ]observation[- ]from[- ]space)\b/i],
  ['space environment', /\b(?:microgravity|weightlessness|space radiation|space environment\w*|lunar (?:surface|environment\w*|regolith|mission\w*|exploration|soil|gravity)|martian (?:surface|environment\w*|atmosphere|regolith|soil)|mars (?:surface|environment|exploration|mission)|planetary environments?)\b/i]
];
function pubSpaceDecision_(publication, reviewNote) {
  const reviewed = pubManualSpaceValue_(reviewNote);
  if (reviewed) return {value:reviewed, evidence:'Manual review: ' + reviewNote, version:'manual-review-1'};
  const title = pubPlain_(publication.title), abstract = pubPlain_(publication.abstract);
  // Ambiguous uses of physical analogies, vector spaces and unrelated 'satellite' terminology default to No.
  const analogy = /\b(?:analog(?:ue)?|metaphor|simulat(?:ed|ing) black hole|acoustic black holes?|optical black holes?|satellite (?:cells?|dna)|satellite[- ]free)\b/i;
  const excluded = /\b(?:not (?:for|related to|about)|unrelated to|non[- ]space|without (?:a |any )?space|outside (?:of )?space|terrestrial[- ]only)\b/i;
  const find = text => {
    if (excluded.test(text)) return null;
    if (/\b(?:movie stars|film stars|celebrity|star ratings|five stars|atomic orbitals?|electron orbitals?)\b/i.test(text)) return null;
    for (const [category, pattern] of PUB_SPACE_RULES) {
      const hit = text.match(pattern);
      if (!hit) continue;
      if (analogy.test(text) && /black hole|satellite/.test(hit[0].toLowerCase())) continue;
      // 'Attitude control' needs a stated space system; the generic engineering phrase alone is insufficient.
      if (/^attitude/i.test(hit[0]) && !/\b(?:spacecraft|satellite|cubesat|space vehicle|on[- ]orbit)\b/i.test(text)) continue;
      return {category, term:hit[0]};
    }
    return null;
  };
  const titleHit = find(title);
  if (titleHit) return {value:'Yes', evidence:'Title explicitly identifies ' + titleHit.category + ': ' + titleHit.term, version:'space-rules-2'};
  const sentences = abstract.match(/[^.!?]+[.!?]?/g) || [];
  // Abstract background mentions are insufficient. Require the paper's stated purpose/application/result.
  for (const sentence of sentences) {
    if (/\b(?:future work|could be applied|may be applied|potential application|for example|such as)\b/i.test(sentence)
      && !/\b(?:we (?:test|validate|evaluate)|validated|evaluated|tested|demonstrat)\b/i.test(sentence)) continue;
    const central = /\b(?:(?:we|I) (?:study|investigate|present|propose|develop|model(?:ed)?|analy[sz]e|measure|observe|test|validate|evaluate|demonstrate|compare)|(?:this|the) (?:paper|study|work|research|method|model|approach) (?:focuses|studies|investigates|presents|proposes|addresses|considers|applies|is applied|is validated|is evaluated|analy[sz]es|demonstrates)|(?:designed|developed|validated|evaluated|tested|applied|used) (?:for|on|in|to|using)|observations? of|measurements? of)\b/i.test(sentence);
    const hit = central && find(sentence);
    if (hit) return {value:'Yes', evidence:'Main purpose/application in abstract: ' + sentence.trim(), version:'space-rules-2'};
  }
  return {value:'No', evidence:abstract ? 'No explicit space subject/main application established in title/abstract; ambiguity defaults to No'
    : 'Title has no explicit space subject; abstract unavailable; ambiguity defaults to No', version:'space-rules-2'};
}

// Only explicit whole-line classification instructions override the rules. Other notes stay literal.
function pubManualSpaceValue_(note) {
  const values = pubUnique_(String(note || '').split(/\r?\n/).map(line => {
    const hit = line.trim().match(/^(yes|no) space$/i); return hit ? hit[1].toLowerCase() === 'yes' ? 'Yes' : 'No' : '';
  }));
  if (values.length > 1) throw new Error('Conflicting manual space reviews; resolve before classification');
  return values[0] || '';
}
function pubManualReviews_(publications) {
  const sheet = pubSheet_('Publications');
  if (asriText_(sheet.getRange(1,10,1,1).getValues()[0][0]).toLowerCase() !== 'manual review') return {enabled:false,notes:publications.map(() => '')};
  const notes = publications.map(() => []), identities = new Map(), titles = new Map();
  const add = (map,id,index) => {if (!id) return;const values=map.get(id) || [];values.push(index);map.set(id,values);};
  publications.forEach((p,index) => {
    pubPublicationAliases_(p).forEach(id => add(identities,id,index));
    [p.title].concat(p.provenance.filter(s => s.platform === 'ASRI deduplication').map(s => s.title)).forEach(title => add(titles,pubTitleIdentity_(title),index));
  });
  const rows = sheet.getLastRow() > 1 ? sheet.getRange(2,1,sheet.getLastRow()-1,10).getValues() : [];
  rows.forEach((row,index) => {
    const note=asriUnliteral_(row[9]);if (!note) return;
    const doi=pubDoi_(asriUnliteral_(row[6]));
    const targets=identities.get('doi:' + doi) || titles.get(pubTitleIdentity_(asriUnliteral_(row[1]))) || [];
    if (!targets.length) throw new Error('Manual review at Publications!J' + (index+2) + ' has no matching publication; refusing to detach it');
    targets.forEach(target => notes[target].push(note));
  });
  const merged=notes.map(values => pubUnique_(values).join('\n'));
  merged.forEach(note => {pubManualSpaceValue_(note);if (note.length > 49000) throw new Error('Manual review exceeds sheet cell limit');});
  return {enabled:true,notes:merged};
}
