// Adapted from JobHunter's literal-safe storage and SHA-256 helpers.
function asriText_(value) { return String(value == null ? '' : value).trim(); }
function asriBool_(value) { return /^(true|yes|1|enabled)$/i.test(asriText_(value)); }
function asriLiteral_(value) {
  const text = String(value == null ? '' : value);
  return /^['=+\-@]/.test(text) ? "'" + text : text;
}
function asriUnliteral_(value) {
  const text = String(value == null ? '' : value);
  return /^'['=+\-@]/.test(text) ? text.slice(1) : text;
}
function asriHash_(value) {
  const bytes = Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, String(value), Utilities.Charset.UTF_8);
  return bytes.map(byte => ((byte + 256) % 256).toString(16).padStart(2, '0')).join('');
}
function asriUrl_(value) {
  const url = asriText_(value);
  if (!url) return '';
  if (!/^https?:\/\/[^\s/?#@]+(?:[/?#][^\s]*)?$/i.test(url)) throw new Error('Expected an absolute HTTP(S) URL without credentials');
  // Keep query parameters: their meaning depends on the future scrape target.
  return url.split('#')[0];
}
function asriNormalize_(raw, source, now) {
  const externalId = asriText_(raw.id), url = asriUrl_(raw.url), title = asriText_(raw.title);
  if (!title || (!externalId && !url)) throw new Error('Record requires a title and an ID or URL');
  const content = String(raw.content == null ? '' : raw.content);
  if ([externalId, title, url, content].some(value => value.length > 30000)) throw new Error('Record field exceeds 30000 characters');
  return {
    recordId: asriHash_(JSON.stringify([source.id, externalId || url])), sourceId: source.id, externalId,
    firstFound: now, lastSeen: now, title, url, content,
    contentHash: asriHash_(JSON.stringify([title, url, content])), change: 'New', status: 'New', notes: ''
  };
}

// Display operating times in Jerusalem at the founder's requested minute precision.
function asriTimestampDate_(value) {
  const date = value === undefined ? new Date() : new Date(value);
  if (!Number.isFinite(date.getTime())) throw new Error('Invalid Asri timestamp');
  return date;
}
function formatAsriTimestamp(value) {
  if (typeof value === 'string' && /^\d{2}\/\d{2}\/\d{2} \d{2}:\d{2}$/.test(value)) {
    const [day,month,year,hour,minute] = value.match(/\d+/g).map(Number);
    const check = new Date(Date.UTC(2000+year,month-1,day,hour,minute));
    if (check.getUTCFullYear() !== 2000+year || check.getUTCMonth() !== month-1 || check.getUTCDate() !== day || hour > 23 || minute > 59) throw new Error('Invalid Asri timestamp');
    return value;
  }
  return Utilities.formatDate(asriTimestampDate_(value), ASRI.TIME_ZONE, 'dd/MM/yy HH:mm');
}
// Legacy record timestamps are read back during upsert and must remain parseable.
function asriRecordTimestamp_(value) {
  return Utilities.formatDate(asriTimestampDate_(value), ASRI.TIME_ZONE, "yyyy-MM-dd'T'HH:mm:ss.SSSZ")
    .replace(/([+-]\d{2})(\d{2})$/, '$1:$2');
}
function asriLocalTimestampText_(value) {
  // Convert complete timestamp values in status/JSON text without changing URL parameters.
  return String(value).replace(/(^|[\s"'\[,(])(\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2}))(?=$|[\s"'\],);])/g,
    (_, prefix, timestamp) => prefix + (Number.isFinite(Date.parse(timestamp)) ? formatAsriTimestamp(timestamp) : timestamp));
}
