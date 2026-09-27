// Emulate Apps Script date formatting with Node's IANA timezone data.
function formatDate(date, timeZone, pattern) {
  if (pattern !== 'dd/MM/yy HH:mm' && pattern !== "yyyy-MM-dd'T'HH:mm:ss.SSSZ") throw new Error('Unexpected date pattern: ' + pattern);
  const parts = Object.fromEntries(new Intl.DateTimeFormat('en-GB', {
    timeZone, year:'numeric', month:'2-digit', day:'2-digit', hour:'2-digit', minute:'2-digit', second:'2-digit',
    hourCycle:'h23', timeZoneName:'longOffset'
  }).formatToParts(date).map(p => [p.type,p.value]));
  if (pattern === 'dd/MM/yy HH:mm') return `${parts.day}/${parts.month}/${parts.year.slice(-2)} ${parts.hour}:${parts.minute}`;
  const offset = parts.timeZoneName === 'GMT' ? '+0000' : parts.timeZoneName.slice(3).replace(':','');
  return `${parts.year}-${parts.month}-${parts.day}T${parts.hour}:${parts.minute}:${parts.second}.${String(date.getUTCMilliseconds()).padStart(3,'0')}${offset}`;
}
module.exports = {formatDate};
