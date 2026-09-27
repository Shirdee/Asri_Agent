// Conservative, auditable title/abstract rules. Venue, author affiliation and topics are never inputs.
const PUB_SPACE_RULES = [
  ['space science', /\b(?:space science|astronom(?:y|ical)|astrophysic\w*|cosmolog\w*|exoplanet\w*|supernov\w*|galax(?:y|ies|ies')|galactic|intergalactic|interstellar|quasar\w*|pulsar\w*|neutron stars?|black holes?|gamma[- ]ray bursts?|dark matter|dark energy|cosmic microwave background|stars|stellar objects?|stellar (?:evolution|population\w*|mass|atmosphere\w*|wind\w*|formation)|star formation|planetary (?:science|surface\w*|atmosphere\w*|exploration)|solar system|solar (?:corona|wind|flare\w*|magnetic)|heliosph\w*)\b/i],
  ['space system', /\b(?:satellites?|spacecraft|space vehicles?|launch vehicles?|space debris|orbital debris|space missions?|mission design|space telescopes?|space stations?|cubesats?|nanosatellites?|gnss|global navigation satellite|on[- ]orbit|low[- ]earth orbit|orbital (?:dynamics|mechanics|rendezvous|maneuvers?|manoeuvres?|control|transfer\w*|motion)|attitude (?:and orbit |or orbit )?control|atmospheric re[- ]entry|space re[- ]entry|re[- ]entry (?:vehicles?|trajectory|flight|guidance|heating)|earth[- ]observation[- ]from[- ]space)\b/i],
  ['space environment', /\b(?:microgravity|weightlessness|space radiation|space environment\w*|lunar (?:surface|environment\w*|regolith|mission\w*|exploration|soil|gravity)|martian (?:surface|environment\w*|atmosphere|regolith|soil)|mars (?:surface|environment|exploration|mission)|planetary environments?)\b/i]
];
function pubSpaceDecision_(publication) {
  const title = pubPlain_(publication.title), abstract = pubPlain_(publication.abstract);
  // Ambiguous uses of physical analogies, vector spaces and unrelated 'satellite' terminology default to No.
  const analogy = /\b(?:analog(?:ue)?|metaphor|simulat(?:ed|ing) black hole|acoustic black holes?|optical black holes?|satellite (?:cells?|dna)|satellite[- ]free)\b/i;
  const excluded = /\b(?:not (?:for|related to|about)|unrelated to|non[- ]space|without (?:a |any )?space|outside (?:of )?space|terrestrial[- ]only)\b/i;
  const find = text => {
    if (excluded.test(text)) return null;
    if (/\b(?:movie stars|film stars|celebrity|star ratings|five stars)\b/i.test(text)) return null;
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
  if (titleHit) return {value:'Yes', evidence:'Title explicitly identifies ' + titleHit.category + ': ' + titleHit.term, version:'space-rules-1'};
  const sentences = abstract.match(/[^.!?]+[.!?]?/g) || [];
  // Abstract background mentions are insufficient. Require the paper's stated purpose/application/result.
  for (const sentence of sentences) {
    if (/\b(?:future work|could be applied|may be applied|potential application|for example|such as)\b/i.test(sentence)
      && !/\b(?:we (?:test|validate|evaluate)|validated|evaluated|tested|demonstrat)\b/i.test(sentence)) continue;
    const central = /\b(?:we (?:study|investigate|present|propose|develop|analy[sz]e|measure|observe|test|validate|evaluate|demonstrate)|(?:this|the) (?:paper|study|work|research|method|model|approach) (?:focuses|studies|investigates|presents|proposes|addresses|applies|is applied|is validated|is evaluated|analy[sz]es|demonstrates)|(?:designed|developed|validated|evaluated|tested|applied|used) (?:for|on|in|to|using)|observations? of|measurements? of)\b/i.test(sentence);
    const hit = central && find(sentence);
    if (hit) return {value:'Yes', evidence:'Main purpose/application in abstract: ' + sentence.trim(), version:'space-rules-1'};
  }
  return {value:'No', evidence:abstract ? 'No explicit space subject/main application established in title/abstract; ambiguity defaults to No'
    : 'Title has no explicit space subject; abstract unavailable; ambiguity defaults to No', version:'space-rules-1'};
}
