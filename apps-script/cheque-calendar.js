/**
 * Cheque diary: puts every cheque that is not cashed yet into a Google calendar of its own, and sends a morning email.
 * Runs in Google Apps Script, not in the website. How to set it up: docs/09-google-calendar.md
 *
 * There is no password and no list of people here. The diary sends the signed-in person's own pass, and the
 * script reads the cheques with it, so firestore.rules decides who may use this, exactly as in the diary.
 */
const PROJECT = 'cheque-diary-c25eb1';
const DIARY = 'https://cheque-diary-c25eb1.web.app/';
const CALENDAR_NAME = 'Cheque diary';
const ZONE = 'Asia/Colombo';
/** Marks the script's own events. Nothing without this mark is ever changed. */
const MARK = 'chequeDiary';
const DATABASE = 'https://firestore.googleapis.com/v1/projects/' + PROJECT + '/databases/(default)/documents';
/** Google stops a script after six minutes. What is left over is done next time. */
const MOST_CHANGES = 250;
/** Minutes before 8 AM on the cheque's date: that morning, 9 AM the day before, 2 days before, a week before. Google allows five. */
const RINGS = [0, 1380, 2880, 10080];
/** What the morning email lists: days until the cheque's date, its heading, and its words in the subject. */
const PARTS = [[0, 'Today', 'today'], [1, 'Tomorrow', 'tomorrow'], [2, 'In 2 days', 'in 2 days'], [7, 'In a week', 'in a week']];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** Run this once by hand. It asks for permission and adds one made-up reminder for tomorrow. */
function tryIt() {
  const tomorrow = Utilities.formatDate(new Date(Date.now() + 86400000), ZONE, 'yyyy-MM-dd');
  const id = findCalendar();
  put(id, reminder({ no: '000000', dealer: 'Test dealer', cents: 100000, date: tomorrow }));
  console.log('It works. Look for "Cheque: Test dealer" tomorrow in the calendar "' + CALENDAR_NAME + '".');
}

function doGet() { return ContentService.createTextOutput('The cheque calendar is ready.'); }

function doPost(e) {
  let answer;
  const lock = LockService.getScriptLock();
  try {
    const token = JSON.parse(e.postData.contents).token;
    const person = whoIs(token);
    // Both phones may call at once. One waits for the other, so nothing is added twice.
    if (!lock.tryLock(25000)) throw new Error('busy');
    const cheques = readCheques(token); // refused by the database unless this person is approved
    const id = findCalendar();
    shareWith(id, person.email);
    answer = Object.assign({ ok: true }, match(id, cheques));
    rememberEmail(token, person);
  } catch (err) {
    console.error(String(err));
    answer = { ok: false };
  } finally {
    lock.releaseLock();
  }
  return ContentService.createTextOutput(JSON.stringify(answer)).setMimeType(ContentService.MimeType.JSON);
}

/** Turns away obvious rubbish cheaply. The real check is the database's, in readCheques. */
function whoIs(token) {
  if (typeof token !== 'string' || token.length > 4096 || token.split('.').length !== 3) throw new Error('no pass');
  const part = token.split('.')[1];
  const claims = JSON.parse(Utilities.newBlob(Utilities.base64DecodeWebSafe(part + '==='.slice((part.length + 3) % 4))).getDataAsString());
  if (claims.aud !== PROJECT || claims.exp * 1000 < Date.now() || !claims.email) throw new Error('old or wrong pass');
  return { email: claims.email, uid: claims.sub };
}

function ask(token, path, body) {
  const options = { headers: { Authorization: 'Bearer ' + token }, muteHttpExceptions: true };
  if (body) Object.assign(options, { method: 'post', contentType: 'application/json', payload: JSON.stringify(body) });
  const r = UrlFetchApp.fetch(DATABASE + path, options);
  if (r.getResponseCode() !== 200) throw new Error('database said ' + r.getResponseCode());
  return JSON.parse(r.getContentText());
}

function readCheques(token) {
  const rows = ask(token, ':runQuery', { structuredQuery: {
    from: [{ collectionId: 'cheques' }],
    where: { fieldFilter: { field: { fieldPath: 'status' }, op: 'EQUAL', value: { stringValue: 'given' } } },
  } });
  // An answer in a shape we do not know must never look like "no cheques" and empty the calendar.
  if (!Array.isArray(rows) || rows.some((r) => r.error || !(r.document || r.readTime))) throw new Error('unknown answer');
  const names = {};
  let page = '';
  do {
    const got = ask(token, '/dealers?pageSize=300' + (page ? '&pageToken=' + encodeURIComponent(page) : ''));
    (got.documents || []).forEach((d) => { names[d.name.split('/').pop()] = d.fields.name.stringValue; });
    page = got.nextPageToken || '';
  } while (page);
  return rows.filter((r) => r.document).map((r) => {
    const f = r.document.fields;
    return {
      no: f.chequeNo.stringValue, dealer: names[f.dealerId.stringValue] || f.dealerName.stringValue,
      cents: Number(f.amountCents.integerValue), date: f.chequeDate.stringValue,
    };
  });
}

function rupees(cents) {
  const whole = String(Math.floor(cents / 100)).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return 'Rs ' + whole + (cents % 100 ? '.' + String(cents % 100).padStart(2, '0') : '');
}

/** 8 AM on the cheque's date. */
function reminder(c) {
  const title = 'Cheque: ' + c.dealer + ', ' + rupees(c.cents);
  return {
    // A cheque number is used once, so the same number always means the same reminder.
    // Google allows only a to v and digits here, and at least five characters.
    id: 'cheque' + c.no,
    status: 'confirmed',
    summary: title,
    description: 'Cheque ' + c.no + ', ' + rupees(c.cents) + ' to ' + c.dealer + '.\nMark it paid in the diary and this reminder goes away.\n' + DIARY,
    start: { dateTime: c.date + 'T08:00:00', timeZone: ZONE },
    end: { dateTime: c.date + 'T08:30:00', timeZone: ZONE },
    transparency: 'transparent',
    reminders: { useDefault: false, overrides: RINGS.map((minutes) => ({ method: 'popup', minutes: minutes })) },
    extendedProperties: { private: { app: MARK, version: [c.date, title, RINGS.join()].join('|') } },
  };
}

function codeOf(err) {
  if (err && err.details && err.details.code) return err.details.code;
  return /already exists/i.test(String(err)) ? 409 : /not found/i.test(String(err)) ? 404 : /has been deleted/i.test(String(err)) ? 410 : 0;
}

/** Its own calendar, made the first time. */
function findCalendar() {
  const kept = PropertiesService.getScriptProperties();
  const id = kept.getProperty('calendar');
  if (id) {
    // Only a clear "not there" makes a new one. Any other trouble stops here and is tried again later.
    try { return Calendar.Calendars.get(id).id; } catch (err) { if (codeOf(err) !== 404) throw err; }
  }
  const made = Calendar.Calendars.insert({ summary: CALENDAR_NAME, timeZone: ZONE });
  kept.setProperty('calendar', made.id);
  return made.id;
}

/** The other approved person may look at the calendar, not change it. */
function shareWith(id, email) {
  const kept = PropertiesService.getScriptProperties();
  const key = 'shared:' + id + ':' + email;
  if (kept.getProperty(key)) return;
  const has = (Calendar.Acl.list(id).items || []).some((r) => r.scope.type === 'user' && r.scope.value.toLowerCase() === email.toLowerCase() && r.role !== 'none');
  if (!has) Calendar.Acl.insert({ role: 'reader', scope: { type: 'user', value: email } }, id);
  kept.setProperty(key, 'yes');
}

function put(id, event) {
  try { Calendar.Events.insert(event, id); } catch (err) {
    // The number was here before and was removed, for example paid and then changed back.
    if (codeOf(err) !== 409) throw err;
    Calendar.Events.update(event, id, event.id);
  }
}

/** Notes whether this person wants the morning email. The timer has no pass of its own, so it cannot look this up. */
function rememberEmail(token, person) {
  let wants = true; // until they switch it off
  try {
    const f = ask(token, '/people/' + encodeURIComponent(person.uid)).fields || {};
    if (f.emails) wants = f.emails.booleanValue;
  } catch (err) {
    // 404 means nothing was chosen yet. Anything else tells us nothing, so the last choice stays.
    if (!/ 404$/.test(String(err))) return;
  }
  PropertiesService.getScriptProperties().setProperty('email:' + person.email.toLowerCase(), wants ? 'on' : 'off');
}

/** Run this once by hand. It asks for permission, starts the morning email, and sends one made-up email to the owner. */
function startEmails() {
  ScriptApp.getProjectTriggers().filter((x) => x.getHandlerFunction() === 'morning').forEach((x) => ScriptApp.deleteTrigger(x));
  ScriptApp.newTrigger('morning').timeBased().atHour(7).everyDays(1).inTimezone(ZONE).create();
  const owner = Calendar.Acl.list(findCalendar()).items.filter((r) => r.role === 'owner' && r.scope.type === 'user')[0].scope.value;
  const today = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd');
  const sample = letter([{ no: '000000', words: 'Test dealer, Rs 1,000', date: today }], today);
  MailApp.sendEmail({ to: owner, name: CALENDAR_NAME, subject: 'Test: ' + sample.subject, body: 'This is only a test with a made-up cheque.\n\n' + sample.body });
  console.log('It works. Look for the test email.');
}

/** The timer runs this between 7 and 8 AM. The calendar already holds every cheque that is not cashed. */
function morning() {
  const today = Utilities.formatDate(new Date(), ZONE, 'yyyy-MM-dd');
  const kept = PropertiesService.getScriptProperties();
  const events = Object.values(ownEvents(findCalendar()));
  const mail = letter(events.map((x) => ({ no: x.id.slice(6), words: x.summary.replace('Cheque: ', ''), date: x.start.dateTime.slice(0, 10) })), today);
  if (!mail) return;
  let failed = 0;
  Object.entries(kept.getProperties()).forEach(([key, value]) => {
    if (key.indexOf('email:') !== 0 || value !== 'on') return;
    const to = key.slice(6);
    if (kept.getProperty('sent:' + to) === today) return;
    try {
      MailApp.sendEmail({ to: to, name: CALENDAR_NAME, subject: mail.subject, body: mail.body });
      kept.setProperty('sent:' + to, today);
    } catch (err) { console.error(String(err)); failed++; }
  });
  // Google then tells the owner that the timer had trouble.
  if (failed) throw new Error(failed + ' email could not be sent');
}

/** Null when there is nothing to say. */
function letter(cheques, today) {
  const days = (d) => Math.round((Date.parse(d + 'T00:00:00Z') - Date.parse(today + 'T00:00:00Z')) / 86400000);
  const nice = (d) => Number(d.slice(8)) + ' ' + MONTHS[Number(d.slice(5, 7)) - 1] + ' ' + d.slice(0, 4);
  const lines = [];
  const add = (title, some) => {
    if (some.length) lines.push(title, ...some.map((c) => '- ' + c.words + '. Cheque ' + c.no + ', dated ' + nice(c.date)), '');
    return some.length;
  };
  const sorted = cheques.slice().sort((a, b) => (a.date + a.no < b.date + b.no ? -1 : 1));
  const late = add('Past the date and not marked paid', sorted.filter((c) => days(c.date) < 0));
  const counts = PARTS.map(([n, title, words]) => [add(title, sorted.filter((c) => days(c.date) === n)), words]);
  if (!lines.length) return null;
  return {
    subject: 'Cheques: ' + counts.concat([[late, 'waiting']]).filter(([n]) => n).map(([n, words]) => n + ' ' + words).join(', '),
    body: lines.concat('Open the diary to mark a cheque paid: ' + DIARY, 'To stop these emails: Settings, Morning email.').join('\n'),
  };
}

function ownEvents(id) {
  const there = {};
  let page;
  do {
    const got = Calendar.Events.list(id, { privateExtendedProperty: 'app=' + MARK, maxResults: 2500, pageToken: page });
    (got.items || []).forEach((x) => { there[x.id] = x; });
    page = got.nextPageToken;
  } while (page);
  return there;
}

/** Makes the calendar the same as the open cheques. */
function match(id, cheques) {
  const there = ownEvents(id);
  const count = { added: 0, changed: 0, removed: 0, more: false };
  const full = () => (count.more = count.more || count.added + count.changed + count.removed >= MOST_CHANGES);
  const wanted = {};
  // Nearest dates first, so they are in even if there are too many for one go.
  cheques.slice().sort((a, b) => (a.date < b.date ? -1 : 1)).map(reminder).forEach((event) => {
    wanted[event.id] = true;
    const old = there[event.id];
    if (old && old.extendedProperties.private.version === event.extendedProperties.private.version) return;
    if (full()) return;
    if (old) { Calendar.Events.update(event, id, event.id); count.changed++; } else { put(id, event); count.added++; }
  });
  Object.keys(there).forEach((x) => {
    if (wanted[x] || full()) return;
    try { Calendar.Events.remove(id, x); } catch (err) { if ([404, 410].indexOf(codeOf(err)) < 0) throw err; }
    count.removed++;
  });
  return count;
}
