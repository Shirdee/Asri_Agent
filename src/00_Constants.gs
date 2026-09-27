const ASRI = Object.freeze({
  VERSION: '0.1.0',
  TIME_ZONE: 'Asia/Jerusalem',
  HEADERS: {
    Settings: ['Key', 'Value', 'Notes'],
    Sources: ['Enabled', 'Source ID', 'Name', 'Type', 'URL'],
    Records: ['Record ID', 'Source ID', 'External ID', 'First Found', 'Last Seen', 'Title', 'URL', 'Content', 'Content Hash', 'Change', 'Status', 'Notes'],
    Logs: ['Timestamp', 'Run ID', 'Source ID', 'Status', 'Found', 'Added', 'Updated', 'Unchanged', 'Error']
  },
  MAX_ITEMS_PER_SOURCE: 200,
  SCAN_BUDGET_MS: 180000,
  SOURCE_RESERVE_MS: 15000,
  CURSOR_PROPERTY: 'ASRI_SOURCE_CURSOR',
  SPREADSHEET_PROPERTY: 'ASRI_SPREADSHEET_ID'
});

const ASRI_DEFAULT_SETTINGS = [
  ['Time zone', 'Asia/Jerusalem', 'IANA time zone for the optional daily trigger'],
  ['Daily trigger hour', '6', 'Approximate local hour, 0–23; no trigger is installed automatically']
];
