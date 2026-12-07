/**
 * Chamtaburu availability sheets: a Google Apps Script (script.google.com),
 * not part of the website build. Setup steps are in README.md next to this file.
 *
 * Keeps one Google Sheet per property ("Chamtaburu Eco Village – availability",
 * "Chamtaburu Eco Resort – availability") filled with the live rate calendar:
 * for each of the next DAYS_AHEAD nights and each room type, whether it's free,
 * how many are left, the room price for that night and any minimum stay.
 * Meta Business Agent reads the sheet through its Google Drive connector, so
 * it can answer "is a room free on 24 Dec, and what does it cost?" on
 * WhatsApp, Messenger and Instagram.
 *
 * The numbers follow the website's /book page exactly: this is a third copy
 * of the calendar maths in src/lib/liveRates.ts (nightRate) and
 * agent/src/rates.ts. Keep them in step.
 *
 * Read-only on Firestore: the calendar (rates/village, rates/resort) is
 * public to read, so the script needs no key and no Firebase access.
 */

const PROJECT_ID = 'chamtaburu-webapp';
const DAYS_AHEAD = 180; // how many nights from today the sheet lists
const EVERY_MINUTES = 15; // 1, 5, 10, 15 or 30
// The Drive folder the Sheets go in (Meta Business Agent's Google Drive
// connector reads it): the folder's id, the last part of its address
// (drive.google.com/drive/folders/<id>). '' keeps them in My Drive.
const FOLDER_ID = '';

// The rate calendar's room types (public/package/rates.js `rooms`) and how
// guests know them on the website (src/content/village.ts, resort.ts).
const SITES = {
  village: {
    name: 'Chamtaburu Eco Village',
    domain: 'chamtaburu.in',
    priceNote: 'Prices are per room per night, room only (no meals), before GST: add 5% GST.',
    types: [
      { id: 'cottage', label: 'Cottage (non-AC)', sleeps: '2 adults + 1 child (up to 5 with extra mattresses)', rooms: 'Shal Shanti, Pahari Chaya, Jharna Neer, Adivasi Aangan' },
      { id: 'cottage-ac', label: 'AC Cottage', sleeps: '2 adults + 1 child (up to 5 with extra mattresses)', rooms: 'Karam Kunja, Mahua Ghar, Palash Kunja' },
      { id: 'floor-t1', label: 'First-floor Triple Room', sleeps: '3 adults + 1 child', rooms: '' },
      { id: 'floor-t2', label: 'First-floor Double Room', sleeps: '2 adults + 1 child', rooms: '' },
    ],
  },
  resort: {
    name: 'Chamtaburu Eco Resort',
    domain: 'resort.chamtaburu.in',
    priceNote: 'Prices are per room per night, room with breakfast. No GST.',
    types: [
      { id: 'bamboo-cottage', label: 'Bamboo Cottage', sleeps: '2 adults + 1 child', rooms: '' },
      { id: 'double-bedded', label: 'Double Bedded Room', sleeps: '2 adults + 1 child', rooms: '' },
      { id: 'triple-bedded', label: 'Triple Bedded Room', sleeps: '3 adults + 1 child', rooms: '' },
      { id: 'four-bedded', label: 'Four Bedded Room', sleeps: '4 adults', rooms: '' },
      { id: 'six-bedded', label: 'Six Bedded Room', sleeps: '6 adults + 1 child', rooms: '' },
    ],
  },
};

const HEADERS = ['Date', 'Day', 'Room type', 'Availability', 'Price per night (₹)', 'With AC per night (₹)', 'Minimum stay', 'Sleeps'];
const SHEET_KEY = (site) => 'sheet_' + site; // script property: the Sheet's id
const HASH_KEY = (site) => 'hash_' + site; // script property: what was last written
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Run once from the editor (choose "setup", then Run). Creates the two Sheets,
 * fills them, and starts the timer. Safe to run again: it keeps the Sheets.
 */
function setup() {
  ScriptApp.getProjectTriggers()
    .filter((t) => t.getHandlerFunction() === 'refresh')
    .forEach((t) => ScriptApp.deleteTrigger(t));
  ScriptApp.newTrigger('refresh').timeBased().everyMinutes(EVERY_MINUTES).create();
  refresh(true);
  const folder = targetFolder();
  Object.keys(SITES).forEach((site) => {
    const ss = spreadsheet(site);
    if (folder) DriveApp.getFileById(ss.getId()).moveTo(folder);
    Logger.log(`${SITES[site].name}: ${ss.getUrl()}`);
  });
  if (folder) Logger.log(`Both are in the Drive folder "${folder.getName()}".`);
  Logger.log(`Ready. The Sheets update every ${EVERY_MINUTES} minutes. Next: connect Google Drive in Meta Business Agent (README.md).`);
}

/** Run by the timer. Rewrites a Sheet only when what it would show changed. */
function refresh(force) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(1000)) return; // the previous run is still going
  try {
    const props = PropertiesService.getScriptProperties();
    const today = todayInIndia(new Date());
    Object.keys(SITES).forEach((site) => {
      const rows = buildRows(site, readCalendar(site), today, DAYS_AHEAD);
      const hash = Utilities.base64Encode(Utilities.computeDigest(Utilities.DigestAlgorithm.MD5, JSON.stringify(rows)));
      if (force !== true && props.getProperty(HASH_KEY(site)) === hash) return;
      write(site, rows);
      props.setProperty(HASH_KEY(site), hash);
    });
  } finally {
    lock.releaseLock();
  }
}

/* ---------- The calendar ---------- */

// rates/<site> as { base, days, minNights }, as agent/src/rates.ts parseCalendar.
function readCalendar(site) {
  const url = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/rates/${site}`;
  const res = UrlFetchApp.fetch(url, { muteHttpExceptions: true });
  if (res.getResponseCode() !== 200) {
    throw new Error(`Couldn't read the ${site} calendar (${res.getResponseCode()}): ${res.getContentText().slice(0, 300)}`);
  }
  const f = JSON.parse(res.getContentText()).fields || {};
  const rawDays = (f.days && f.days.mapValue && f.days.mapValue.fields) || {};
  const days = {};
  const minNights = {};
  Object.keys(rawDays).forEach((date) => {
    if (!DATE_RE.test(date)) return;
    const day = json(rawDays[date].stringValue);
    days[date] = day.rooms || {};
    if (Number.isInteger(day.minNights) && day.minNights > 1) minNights[date] = day.minNights;
  });
  return { base: json(f.base && f.base.stringValue).rooms || {}, days, minNights };
}

function json(s) {
  try {
    const v = JSON.parse(s || '{}');
    return v && typeof v === 'object' ? v : {};
  } catch (e) {
    return {};
  }
}

// One night of one room type: src/lib/liveRates.ts nightRate.
function nightRate(cal, type, date) {
  const base = cal.base[type] || {};
  const day = (cal.days[date] || {})[type] || {};
  const pick = (a, b) => (a !== undefined && a !== null ? a : b !== undefined ? b : null);
  return {
    rate: pick(day.rate, base.rate),
    ac: pick(day.ac, base.ac),
    soldOut: !!day.soldOut || day.left === 0,
    left: day.soldOut ? 0 : Number.isInteger(day.left) ? day.left : null,
  };
}

/** The table's rows (without the heading rows): one per night and room type. */
function buildRows(site, cal, today, daysAhead) {
  const rows = [];
  for (let i = 0; i < daysAhead; i++) {
    const date = addDays(today, i);
    const day = Utilities.formatDate(new Date(`${date}T12:00:00Z`), 'UTC', 'EEE d MMM');
    SITES[site].types.forEach((t) => {
      const n = nightRate(cal, t.id, date);
      const availability = n.soldOut
        ? 'Sold out'
        : n.left !== null
          ? `Available (${n.left} left)`
          : 'Available';
      const min = cal.minNights[date];
      rows.push([
        date,
        day,
        t.label + (t.rooms ? ` (${t.rooms})` : ''),
        availability,
        // No price on a sold-out night, so it can't be quoted.
        n.soldOut ? '' : n.rate !== null ? n.rate : 'Ask the team',
        n.soldOut || n.ac === null ? '' : n.ac,
        min ? `${min} nights (any stay including this night)` : '',
        t.sleeps,
      ]);
    });
  }
  return rows;
}

/* ---------- The Sheets ---------- */

function spreadsheet(site) {
  const props = PropertiesService.getScriptProperties();
  const id = props.getProperty(SHEET_KEY(site));
  if (id) {
    try {
      return SpreadsheetApp.openById(id);
    } catch (e) {
      // Deleted or no longer ours: make a new one.
    }
  }
  const ss = SpreadsheetApp.create(`${SITES[site].name} – availability`);
  props.setProperty(SHEET_KEY(site), ss.getId());
  const folder = targetFolder();
  if (folder) DriveApp.getFileById(ss.getId()).moveTo(folder);
  return ss;
}

/** FOLDER_ID's folder, or null when there's none. */
function targetFolder() {
  return FOLDER_ID ? DriveApp.getFolderById(FOLDER_ID) : null;
}

function write(site, rows) {
  const s = SITES[site];
  const sheet = spreadsheet(site).getSheets()[0];
  sheet.setName('Availability');
  const updated = Utilities.formatDate(new Date(), 'Asia/Kolkata', "d MMM yyyy, h:mm a 'IST'");
  const intro = [
    [`${s.name}: live room availability and prices`],
    [`Updated ${updated}, from the same live calendar as https://${s.domain}/book. Dates are check-in nights.`],
    [`How to read it: one row per night and room type. A room type is free for a stay only if EVERY night from the check-in date up to the night before check-out says Available, and the stay is at least as long as any Minimum stay on those nights. The price for a stay is the sum of each night's price, per room. ${s.priceNote}`],
    [`Room types marked "With AC" can be booked with AC for the AC price instead. Rooms are confirmed by a manager after the guest sends a request on https://${s.domain}/book or in this chat; a 50% advance confirms the booking.`],
    [''],
  ];
  const table = [HEADERS].concat(rows);
  sheet.clear();
  sheet.getRange(1, 1, intro.length, 1).setValues(intro);
  const range = sheet.getRange(intro.length + 1, 1, table.length, HEADERS.length);
  range.setNumberFormat('@'); // keep "2026-12-24" as text, not a date
  range.setValues(table.map((r) => r.map(String)));
  sheet.getRange(intro.length + 1, 1, 1, HEADERS.length).setFontWeight('bold');
  sheet.setFrozenRows(intro.length + 1);
}

/* ---------- Dates: plain "YYYY-MM-DD", in UTC so a night never shifts. ---------- */

function addDays(date, n) {
  return new Date(Date.parse(`${date}T00:00:00Z`) + n * 864e5).toISOString().slice(0, 10);
}

/** Today's date in India, where both properties are. */
function todayInIndia(now) {
  return new Date(now.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);
}
