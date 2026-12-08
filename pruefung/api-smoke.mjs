// Durchläuft die wichtigsten API-Abläufe gegen einen laufenden Server mit LEERER Datenbank.
//
// Terminal 1:  npm run lokal -- --persist-to .wrangler/pruef-db   (vorher den Ordner .wrangler/pruef-db löschen)
// Terminal 2:  npm run pruefen
//
// Optional: BASE=http://localhost:8788 SETUP_CODE=… (Standard: Wert aus .dev.vars.example)
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:8788';
const SETUP_CODE = process.env.SETUP_CODE ?? 'TESTCODE2468';

/** Ein "Gerät": merkt sich sein Cookie wie ein Browser */
function device(extraHeaders = {}) {
  const jar = new Map();
  const cookieHeader = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const store = res => {
    for (const sc of res.headers.getSetCookie()) {
      const pair = sc.split(';')[0];
      const i = pair.indexOf('=');
      const name = pair.slice(0, i).trim();
      const value = pair.slice(i + 1).trim();
      if (!value || /max-age=0|expires=thu, 01 jan 1970/i.test(sc)) jar.delete(name);
      else jar.set(name, value);
    }
  };
  const call = async (method, path, body) => {
    const cookie = cookieHeader();
    const res = await fetch(BASE + '/api' + path, {
      method,
      headers: { 'content-type': 'application/json', ...extraHeaders, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    store(res);
    const data = await res.json().catch(() => null);
    return { status: res.status, data, setCookie: res.headers.getSetCookie().join(', ') };
  };
  call.forget = () => { jar.clear(); };
  call.jar = jar;
  /** Rohdaten senden/empfangen (z. B. PDF hochladen) */
  call.raw = async (method, path, body, headers = {}) => {
    const cookie = cookieHeader();
    const res = await fetch(BASE + '/api' + path, { method, headers: { ...headers, ...(cookie ? { cookie } : {}) }, body });
    store(res);
    return { status: res.status, type: res.headers.get('content-type') ?? '', bytes: new Uint8Array(await res.arrayBuffer()) };
  };
  return call;
}

const step = (name, fn) => fn().then(() => console.log('✔', name));

const admin = device();
const anon = device();
let adminId, maxId, annaId;
const MAX = { firstName: 'Max', lastName: 'Muster', passNumber: '100234' };
const ANNA = { firstName: 'Anna-Lena', lastName: 'Größer', passNumber: 'K-55 12' };

await step('Status meldet Ersteinrichtung', async () => {
  assert.equal((await anon('GET', '/status')).data.setupRequired, true);
});

await step('Setup: falscher Code abgelehnt, richtiger Code legt Admin mit Passnummer an und registriert das Gerät', async () => {
  assert.equal((await anon('POST', '/setup', { code: 'falsch', firstName: 'Test', lastName: 'Admin', passNumber: '999001' })).status, 403);
  assert.equal((await device()('POST', '/setup', { code: SETUP_CODE, firstName: 'Test', lastName: 'Admin' })).status, 400, 'ohne Passnummer');
  const r = await admin('POST', '/setup', {
    code: SETUP_CODE.toLowerCase(), firstName: 'Test', lastName: 'Admin', passNumber: '999001', deviceLabel: 'Test-iPhone',
  });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.role, 'admin');
  assert.equal(r.data.name, 'Test Admin');
  assert.match(r.setCookie, /HttpOnly/i);
  assert.match(r.setCookie, /SameSite=Strict/i);
  adminId = r.data.id;
  assert.equal((await device()('POST', '/setup', { code: SETUP_CODE, firstName: 'Zweiter', lastName: 'X', passNumber: '999002' })).status, 409);
});

await step('Geräte-Cookie heißt __Host-ffs_device; altes ffs_device wird beim nächsten Aufruf umgezogen', async () => {
  assert.ok(admin.jar.has('__Host-ffs_device'), 'neuer Cookie-Name');
  const token = admin.jar.get('__Host-ffs_device');
  const old = device();
  old.jar.set('ffs_device', token); // so wie ein Gerät vor der Umstellung
  const r = await old('GET', '/me');
  assert.equal(r.status, 200, 'alter Name gilt weiter');
  assert.ok(old.jar.has('__Host-ffs_device') && !old.jar.has('ffs_device'), 'umgezogen');
  assert.equal((await old('GET', '/me')).status, 200);
});

await step('Ohne registriertes Gerät kein Zugriff', async () => {
  for (const p of ['/me', '/quiz/categories', '/events', '/settings', '/members']) {
    assert.equal((await anon('GET', p)).status, 401, p);
  }
});

await step('Startdaten: Quiz vorhanden, kein Einsatz-Info-Code im Quelltext (trägt ein Admin ein)', async () => {
  assert.equal((await admin('GET', '/quiz/categories')).data.length, 12);
  const s = (await admin('GET', '/settings')).data;
  assert.equal(s.liveUrl, '');
  assert.equal(s.liveCode, '');
});

await step('Admin legt Mitglieder mit Vorname, Nachname, Passnummer an; Passnummer eindeutig', async () => {
  assert.equal((await admin('POST', '/members', { firstName: 'Ohne', lastName: 'Pass' })).status, 400);
  assert.equal((await admin('POST', '/members', { firstName: 'Kurz', lastName: 'Pass', passNumber: '1' })).status, 400);
  maxId = (await admin('POST', '/members', { ...MAX, rank: 'Maschinist' })).data.id;
  annaId = (await admin('POST', '/members', { ...ANNA, rank: 'Atemschutzträger' })).data.id;
  const dup = await admin('POST', '/members', { firstName: 'Andere', lastName: 'Person', passNumber: '100-234' });
  assert.equal(dup.status, 409);
  assert.match(dup.data.error, /Max Muster/);
  assert.equal((await admin('PATCH', '/members/' + annaId, { passNumber: '100234' })).status, 409);
  const anna = (await admin('GET', '/members')).data.find(m => m.id === annaId);
  assert.equal(anna.name, 'Anna-Lena Größer');
  assert.equal(anna.passNumber, 'K5512', 'Passnummer wird vereinheitlicht');
});

await step('Mitglieder aus Liste anlegen: Fehler und doppelte Passnummern werden übersprungen', async () => {
  const r = await admin('POST', '/members/import', { rows: [
    { firstName: 'Lisa', lastName: 'Liste', passNumber: '300001' },
    { firstName: 'Paul', lastName: 'Liste', passNumber: '300002', rank: 'Gruppenkommandant' },
    { firstName: 'Doppelt', lastName: 'Liste', passNumber: '300001' },
    { firstName: 'Schon', lastName: 'Da', passNumber: '100234' },
    { firstName: '', lastName: 'Leer', passNumber: '300003' },
  ] });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.created, 2);
  assert.deepEqual(r.data.skipped.map(x => x.line), [3, 4, 5]);
  const members = (await admin('GET', '/members')).data;
  assert.equal(members.find(m => m.passNumber === '300002').rank, 'Gruppenkommandant');
  for (const m of members.filter(m => m.lastName === 'Liste')) assert.equal((await admin('DELETE', '/members/' + m.id)).status, 200);
});

const max = device();
await step('Registrierung: falsche Angaben abgelehnt, richtige registrieren das Gerät (Groß-/Kleinschreibung, Umlaute egal)', async () => {
  assert.equal((await max('POST', '/register', { ...MAX, passNumber: '100235' })).status, 403);
  assert.equal((await max('POST', '/register', { ...MAX, lastName: 'Mustermann' })).status, 403);
  assert.equal((await max('POST', '/register', { ...MAX, firstName: 'Anna-Lena' })).status, 403);
  assert.equal((await max('POST', '/register', { firstName: 'Max', lastName: '', passNumber: '100234' })).status, 400);
  const r = await max('POST', '/register', { firstName: ' max ', lastName: 'MUSTER', passNumber: '100 234', deviceLabel: 'Android' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.name, 'Max Muster');
  assert.match(r.setCookie, /HttpOnly/i);
  assert.equal((await max('GET', '/me')).data.id, maxId);
  const anna = device();
  assert.equal((await anna('POST', '/register', { firstName: 'anna lena', lastName: 'Groesser', passNumber: 'k5512' })).status, 200);
  assert.equal((await admin('DELETE', '/members/' + annaId + '/device')).status, 200);
});

await step('Doppelter Vorname: auch nur der erste Vorname genügt (Passnummer muss stimmen)', async () => {
  const add = await admin('POST', '/members', { firstName: 'Adolf Johann', lastName: 'Winkler', passNumber: '40997' });
  assert.equal(add.status, 200, JSON.stringify(add.data));
  assert.equal((await device()('POST', '/register', { firstName: 'Adolf', lastName: 'Winkler', passNumber: '40998' })).status, 403, 'falsche Passnummer');
  assert.equal((await device()('POST', '/register', { firstName: 'Johann', lastName: 'Winkler', passNumber: '40997' })).status, 403, 'zweiter Vorname allein reicht nicht');
  assert.equal((await device()('POST', '/register', { firstName: 'Adolf', lastName: 'Winkler', passNumber: '40997' })).status, 200);
  assert.equal((await admin('DELETE', '/members/' + add.data.id)).status, 200);
});

await step('Ein Gerät pro Kamerad; ein registriertes Gerät kann keine zweite Person übernehmen', async () => {
  const other = device();
  const r = await other('POST', '/register', MAX);
  assert.equal(r.status, 409);
  assert.equal((await other('GET', '/me')).status, 401);
  assert.equal((await max('POST', '/register', ANNA)).status, 409, 'Max-Gerät darf nicht zusätzlich Anna werden');
  assert.equal((await max('POST', '/register', MAX)).status, 200, 'nochmal dieselbe Person ist ok');
});

await step('Neue Mitglieder sind nie Admin; Admins können sich mit ihren Daten registrieren', async () => {
  const bossId = (await admin('POST', '/members', { firstName: 'Neuer', lastName: 'Admin', passNumber: '777777', role: 'admin' })).data.id;
  assert.equal((await admin('GET', '/members')).data.find(m => m.id === bossId).role, 'member');
  assert.equal((await admin('PATCH', '/members/' + bossId, { role: 'admin' })).status, 200);
  const boss = device();
  const r = await boss('POST', '/register', { firstName: 'Neuer', lastName: 'Admin', passNumber: '777777' });
  assert.equal(r.status, 200);
  assert.equal(r.data.role, 'admin');
  assert.equal((await admin('DELETE', '/members/' + bossId)).status, 200);
  assert.equal((await boss('GET', '/me')).status, 401);
});

await step('Registrierung: Passnummer nicht durchprobierbar (10 Versuche pro Name und Stunde)', async () => {
  const BRUNO = { firstName: 'Bruno', lastName: 'Probe', passNumber: '424242' };
  const brunoId = (await admin('POST', '/members', BRUNO)).data.id;
  const brute = device();
  const tries = await Promise.all(Array.from({ length: 12 }, (_, i) =>
    brute('POST', '/register', { ...BRUNO, passNumber: `00000${i}` })));
  assert.ok(tries.some(t => t.status === 429), 'erwartet 429');
  assert.equal((await brute('POST', '/register', { ...BRUNO, firstName: 'BRUNO' })).status, 429, 'auch richtige Daten helfen während der Sperre nicht');
  assert.equal((await device()('POST', '/register', { firstName: 'Test', lastName: 'Admin', passNumber: '1' })).status, 403, 'andere Namen nicht gesperrt');
  assert.equal((await admin('DELETE', '/members/' + brunoId)).status, 200);
});

await step('Mitglied: nur freigegebene Kategorien, kein Admin-Bereich', async () => {
  assert.equal((await admin('PATCH', '/members/' + maxId, { quizAccess: ['Funk'] })).status, 200);
  assert.deepEqual((await max('GET', '/quiz/categories')).data.map(c => c.name), ['Funk']);
  assert.equal((await max('GET', '/quiz/questions?category=ABC')).status, 403);
  for (const [m, p, b] of [['GET', '/members'], ['POST', '/members/import', { rows: [MAX] }],
    ['DELETE', '/members/' + annaId + '/device'], ['PUT', '/settings', { liveCode: 'abcdef' }],
    ['POST', '/events', { title: 'x', startsAt: Date.now() }]]) {
    assert.equal((await max(m, p, b)).status, 403, `${m} ${p}`);
  }
});

await step('Quiz-Ergebnis speichern und in Auswertung sehen', async () => {
  assert.equal((await max('GET', '/quiz/questions?category=Funk')).data.length, 20);
  assert.equal((await max('POST', '/quiz/results', { category: 'Funk', score: 15, total: 20 })).status, 200);
  assert.equal((await admin('GET', '/quiz/stats')).data.find(s => s.memberId === maxId).average, 75);
});

await step('Termine: Admin legt an, Mitglied sieht', async () => {
  const start = Date.now() + 3 * 86400000;
  assert.equal((await admin('POST', '/events', { title: 'X', startsAt: start, endsAt: start - 1 })).status, 400);
  const r = await admin('POST', '/events', { title: 'Monatsübung', category: 'Übung', startsAt: start, endsAt: start + 7200000, location: 'Gerätehaus' });
  assert.equal(r.status, 200);
  assert.equal((await max('GET', '/events')).data[0].title, 'Monatsübung');
  assert.equal((await admin('PUT', '/events/' + r.data.id, { title: 'Monatsübung AS', category: 'Übung', startsAt: start })).status, 200);
  assert.equal((await admin('POST', '/events', { title: 'Alt', startsAt: Date.now() - 30 * 86400000 })).status, 200);
  assert.equal((await max('GET', '/events')).data.length, 1);
  assert.equal((await max('GET', '/events?past=1')).data.length, 2);
});

await step('Termine: Serie (nur Admin) und Jahresansicht', async () => {
  const base = new Date(new Date().getFullYear() + 1, 0, 1, 19, 0).getTime();
  const starts = Array.from({ length: 12 }, (_, i) => new Date(new Date(base).getFullYear(), i, 1, 19, 0).getTime());
  assert.equal((await max('POST', '/events/series', { title: 'Hack', startsAt: base, starts })).status, 403);
  assert.equal((await admin('POST', '/events/series', { title: 'Zu viel', startsAt: base, starts: Array.from({ length: 121 }, (_, i) => base + i * 86400000) })).status, 400);
  const r = await admin('POST', '/events/series', { title: 'Monatsübung', category: 'Übung', startsAt: base, endsAt: base + 7200000, starts });
  assert.equal(r.status, 200);
  assert.equal(r.data.created, 12);
  const y = new Date(base).getFullYear();
  const year = (await max('GET', `/events?from=${new Date(y, 0, 1).getTime()}&to=${new Date(y + 1, 0, 1).getTime()}`)).data;
  assert.equal(year.filter(e => e.title === 'Monatsübung').length, 12);
  assert.ok(year.every(e => e.endsAt - e.startsAt === 7200000), 'Dauer wird für jeden Serientermin übernommen');
  const prev = (await max('GET', `/events?from=${new Date(y - 1, 0, 1).getTime()}&to=${new Date(y, 0, 1).getTime()}`)).data;
  assert.equal(prev.filter(e => e.title === 'Monatsübung').length, 0);
});

await step('Feuerwehr Einsatz Info: Admin trägt Login-Code ein – gilt für alle', async () => {
  assert.equal((await admin('PUT', '/settings', { liveUrl: 'https://evil.example/l/abc' })).status, 400);
  assert.equal((await admin('PUT', '/settings', { liveUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await admin('PUT', '/settings', { liveCode: 'ab"c<d' })).status, 400);
  const r = await admin('PUT', '/settings', { liveCode: ' Xy12AbC9 ' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.liveCode, 'Xy12AbC9');
  const s = (await max('GET', '/settings')).data;
  assert.equal(s.liveCode, undefined, 'Codes nur für Admins');
  assert.ok(s.liveUrl.startsWith('https://feuerwehr.einsatz.or.at/l/Xy12AbC9?c='), 'Link mit Kartenansicht');
  assert.ok(s.liveUrl.endsWith(',qsw:0}'), 'ohne Schnellstart-Fenster');
  const link = await admin('PUT', '/settings', { liveCode: 'https://feuerwehr.einsatz.or.at/l/Q7w8e9r0?c=x' });
  assert.equal(link.data.liveCode, 'Q7w8e9r0', 'ganzer Link geht auch');
});

await step('Einsatz Info: Kommando-Login nur für Admins und Gruppe Kommandantschaft, Mannschaft bekommt ihn nie', async () => {
  assert.equal((await max('PUT', '/settings', { liveCodeCommand: 'Kdo12345' })).status, 403, 'Mitglied darf nicht');
  assert.equal((await admin('PUT', '/settings', { liveCodeCommand: 'ab"c' })).status, 400);
  const r = await admin('PUT', '/settings', { liveCode: 'Mann1234', liveCodeCommand: 'Kdo12345' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.liveCodeCommand, 'Kdo12345');
  const a = (await admin('GET', '/settings')).data;
  assert.equal(a.liveLogin, 'command');
  assert.ok(a.liveUrl.includes('/l/Kdo12345'), 'Admin: Kommando-Link');
  assert.equal(a.liveCode, 'Mann1234');
  const m = (await max('GET', '/settings')).data;
  assert.equal(m.liveLogin, 'crew');
  assert.ok(m.liveUrl.includes('/l/Mann1234'), 'Mitglied: Mannschafts-Link');
  assert.ok(!JSON.stringify(m).includes('Kdo12345'), 'Kommando-Code nie an Mitglieder');
  assert.equal(m.liveCodeCommand, undefined);
  // Gruppe Kommandantschaft → Kommando-Login
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: ['kommandantschaft'] })).status, 200);
  const k = (await max('GET', '/settings')).data;
  assert.equal(k.liveLogin, 'command');
  assert.ok(k.liveUrl.includes('/l/Kdo12345'));
  assert.equal(k.liveCode, undefined, 'Codes selbst nur für Admins');
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: [] })).status, 200);
  assert.ok((await max('GET', '/settings')).data.liveUrl.includes('/l/Mann1234'), 'wieder Mannschaft');
  // derselbe Code für beide Logins wird abgelehnt
  assert.equal((await admin('PUT', '/settings', { liveCode: 'Same1234', liveCodeCommand: 'Same1234' })).status, 400);
  assert.equal((await admin('PUT', '/settings', { liveCodeCommand: 'Mann1234' })).status, 400);
  assert.equal((await admin('GET', '/settings')).data.liveCodeCommand, 'Kdo12345', 'nichts geändert');
  // umbenannte Gruppe ist nicht mehr die Kommandantschaft
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: ['kommandantschaft'] })).status, 200);
  assert.equal((await admin('PUT', '/admin/groups/kommandantschaft', { name: 'Stab' })).status, 200);
  assert.equal((await max('GET', '/settings')).data.liveLogin, 'crew', 'Gruppe heißt nicht mehr Kommandantschaft');
  assert.equal((await admin('PUT', '/admin/groups/kommandantschaft', { name: 'Kommandantschaft' })).status, 200);
  assert.equal((await max('GET', '/settings')).data.liveLogin, 'command');
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: [] })).status, 200);
  // Kommando-Login leeren → alle Mannschaft
  assert.equal((await admin('PUT', '/settings', { liveCodeCommand: '' })).data.liveCodeCommand, '');
  assert.equal((await admin('GET', '/settings')).data.liveLogin, 'crew');
});

await step('Admin sieht Geräte und entfernt eines – das Gerät ist sofort abgemeldet, neue Registrierung möglich', async () => {
  const members = (await admin('GET', '/members')).data;
  assert.equal(members.find(m => m.id === maxId).device.label, 'Android');
  assert.equal(members.find(m => m.id === annaId).device, null);
  const seenBefore = members.find(m => m.id === maxId).lastSeen;
  assert.ok(seenBefore > 0, 'zuletzt aktiv je Mitglied');
  // Lebenszeichen der offenen App: nur mit registriertem Gerät
  assert.deepEqual((await max('POST', '/ping')).data, { ok: true });
  assert.equal((await device()('POST', '/ping')).status, 401);
  assert.equal((await admin('DELETE', '/members/' + maxId + '/device')).status, 200);
  assert.equal((await max('GET', '/me')).status, 401);
  // „zuletzt aktiv“ bleibt nach dem Entfernen des Geräts erhalten
  const after = (await admin('GET', '/members')).data.find(m => m.id === maxId);
  assert.equal(after.device, null);
  assert.ok(after.lastSeen >= seenBefore, 'zuletzt aktiv bleibt erhalten');
  const newPhone = device();
  assert.equal((await newPhone('POST', '/register', MAX)).status, 200);
});

await step('Deaktivieren meldet das Gerät ab; Admin kann sich nicht selbst aussperren', async () => {
  const anna = device();
  await admin('DELETE', '/members/' + annaId + '/device');
  assert.equal((await anna('POST', '/register', { ...ANNA, lastName: 'Grösser' })).status, 200);
  assert.equal((await admin('PATCH', '/members/' + annaId, { active: false })).status, 200);
  assert.equal((await anna('GET', '/me')).status, 401);
  assert.equal((await device()('POST', '/register', ANNA)).status, 403, 'deaktivierte Mitglieder können sich nicht registrieren');
  assert.equal((await admin('PATCH', '/members/' + adminId, { role: 'member' })).status, 400);
  assert.equal((await admin('PATCH', '/members/' + adminId, { active: false })).status, 400);
  assert.equal((await admin('DELETE', '/members/' + adminId)).status, 400);
  assert.equal((await admin('DELETE', '/members/' + adminId + '/device')).status, 400);
});

await step('Abmelden entfernt das eigene Gerät', async () => {
  const tmp = device();
  await admin('PATCH', '/members/' + annaId, { active: true });
  assert.equal((await tmp('POST', '/register', { ...ANNA, lastName: 'Größer' })).status, 200);
  assert.equal((await tmp('POST', '/logout', {})).status, 200);
  assert.equal((await tmp('GET', '/me')).status, 401);
  assert.equal((await admin('GET', '/members')).data.find(m => m.id === annaId).device, null);
});

await step('Admins: weiteres Gerät nur per Kopplungscode (einmalig), Abmelden betrifft nur ein Gerät', async () => {
  const pc = device();
  assert.equal((await pc('POST', '/register/pair', { code: 'ABCD-EFGH' })).status, 403, 'falscher Code');
  const code = (await admin('POST', '/account/pair', {})).data.code;
  assert.match(code, /^[A-Z0-9]{8}$/);
  const r = await pc('POST', '/register/pair', { code: code.slice(0, 4) + '-' + code.slice(4).toLowerCase(), deviceLabel: 'PC' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.role, 'admin');
  assert.equal((await device()('POST', '/register/pair', { code })).status, 403, 'Code nur einmal gültig');
  const own = (await admin('GET', '/account/devices')).data;
  assert.equal(own.devices.length, 2);
  assert.equal(own.devices.filter(d => d.current).length, 1);
  assert.equal((await admin('GET', '/members')).data.find(m => m.role === 'admin' && m.deviceCount === 2) !== undefined, true);
  // Mitglieder können nicht koppeln
  const anna = device();
  assert.equal((await anna('POST', '/register', { ...ANNA, lastName: 'Größer' })).status, 200);
  assert.equal((await anna('POST', '/account/pair', {})).status, 403);
  assert.equal((await anna('POST', '/logout', {})).status, 200);
  // zweites Admin-Gerät abmelden: das erste bleibt angemeldet
  assert.equal((await pc('POST', '/logout', {})).status, 200);
  assert.equal((await pc('GET', '/me')).status, 401);
  assert.equal((await admin('GET', '/me')).status, 200);
  assert.equal((await admin('GET', '/account/devices')).data.devices.length, 1);
});

let maxNow;
await step('Rettungskarten: Fahrzeuge ergänzen (nur Admin), Abruf nur von freigegebenen Quellen', async () => {
  await admin('DELETE', '/members/' + maxId + '/device');
  maxNow = device();
  assert.equal((await maxNow('POST', '/register', MAX)).status, 200);
  const entry = { make: 'Testmarke', model: 'Testmodell', from: 2020, drives: ['E'], url: 'https://example.org/rk/test.pdf' };
  assert.equal((await maxNow('POST', '/rk/custom', entry)).status, 403, 'Mitglied darf nicht ergänzen');
  assert.equal((await admin('POST', '/rk/custom', { ...entry, url: 'javascript:alert(1)' })).status, 400);
  assert.equal((await admin('POST', '/rk/custom', { ...entry, from: 2022, to: 2020 })).status, 400);
  const created = await admin('POST', '/rk/custom', entry);
  assert.equal(created.status, 200, JSON.stringify(created.data));
  const list = (await maxNow('GET', '/rk/custom')).data;
  assert.equal(list.length, 1);
  assert.deepEqual(list[0].drives, ['E']);
  assert.equal(list[0].custom, true);
  assert.equal((await anon('GET', '/rk/pdf?u=' + encodeURIComponent(entry.url))).status, 401, 'ohne Gerät kein Abruf');
  assert.equal((await maxNow('GET', '/rk/pdf?u=' + encodeURIComponent('https://evil.example/x.pdf'))).status, 403, 'fremde Quelle');
  assert.equal((await maxNow('GET', '/rk/pdf?u=' + encodeURIComponent('http://127.0.0.1/x.pdf'))).status, 400, 'IP-Adressen nie');
  assert.equal((await admin('PUT', '/rk/custom/' + created.data.id, { ...entry, model: 'Neu' })).status, 200);
  assert.equal((await maxNow('GET', '/rk/custom')).data[0].model, 'Neu');
  assert.equal((await admin('DELETE', '/rk/custom/' + created.data.id)).status, 200);
  assert.equal((await maxNow('GET', '/rk/custom')).data.length, 0);
});

await step('Rettungskarten: Anzeige in der App und Offline nur nach Freigabe durch einen Admin', async () => {
  const pack = (await maxNow('GET', '/rk/pack')).data;
  assert.equal(pack.inApp, false, 'standardmäßig: Original beim Hersteller öffnen');
  assert.equal(pack.offline, false);
  assert.equal((await maxNow('PUT', '/admin/rk-pack', { offline: true })).status, 403);
  const onlyOffline = await admin('PUT', '/admin/rk-pack', { offline: true });
  assert.equal(onlyOffline.data.offline, false, 'offline nur zusammen mit der Anzeige in der App');
  const r = await admin('PUT', '/admin/rk-pack', { inApp: true, offline: true, drives: ['E', 'X'], makes: ['vw'], from: 2010 });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data, { inApp: true, offline: true, drives: ['E'], makes: ['vw'], from: 2010 });
  assert.equal((await maxNow('GET', '/rk/pack')).data.offline, true);
  await admin('PUT', '/admin/rk-pack', { inApp: false });
  assert.equal((await maxNow('GET', '/rk/pdf?u=' + encodeURIComponent('https://www.audi.com/x.pdf'))).status, 403, 'Server reicht nichts durch');
});

await step('Kennzeichenabfrage: Link nur von feuerwehrapp.at, Ausgabe nur an Geräte, mit Protokoll', async () => {
  assert.equal((await maxNow('GET', '/rk/plate')).data.configured, false);
  assert.equal((await maxNow('POST', '/rk/plate/open', {})).status, 404);
  assert.equal((await maxNow('PUT', '/admin/plate', { url: 'https://www.feuerwehrapp.at/t/abc' })).status, 403);
  assert.equal((await admin('PUT', '/admin/plate', { url: 'https://evil.example/feuerwehrapp.at' })).status, 400);
  assert.equal((await admin('PUT', '/admin/plate', { url: 'http://www.feuerwehrapp.at/t/abc' })).status, 400, 'nur https');
  assert.equal((await admin('PUT', '/admin/plate', { url: 'https://www.feuerwehrapp.at/t/abc123', owner: 'Kommandant Test' })).status, 200);
  // nur Administratoren und Kommandantschaft
  assert.equal((await maxNow('GET', '/rk/plate')).data.configured, false, 'Mitglied ohne Kommandantschaft: nein');
  assert.equal((await maxNow('POST', '/rk/plate/open', {})).status, 403);
  assert.equal((await admin('GET', '/rk/plate')).data.configured, true, 'Admins immer');
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: ['kommandantschaft'] })).status, 200);
  const info = (await maxNow('GET', '/rk/plate')).data;
  assert.deepEqual(info, { configured: true, owner: 'Kommandant Test' }, 'Link selbst wird nicht vorab ausgegeben');
  assert.equal((await anon('POST', '/rk/plate/open', {})).status, 401);
  assert.equal((await maxNow('POST', '/rk/plate/open', {})).data.url, 'https://www.feuerwehrapp.at/t/abc123');
  const log = (await admin('GET', '/admin/plate')).data.log;
  assert.equal(log[0].name, 'Max Muster');
  assert.equal((await maxNow('GET', '/admin/plate')).status, 403, 'Protokoll nur für Admins');
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: [] })).status, 200);
  assert.equal((await admin('DELETE', '/admin/plate')).status, 200);
  assert.equal((await maxNow('GET', '/rk/plate')).data.configured, false);
});

await step('Gruppen: Standard-Gruppen, Admin pflegt Gruppen und Zuteilungen', async () => {
  const g = (await maxNow('GET', '/groups')).data;
  assert.deepEqual(g.groups.map(x => x.name), ['1. Zug', '2. Zug', 'Atemschutz', 'Maschinisten', 'Kommandantschaft', 'Einsatzgruppe', 'Chargen', 'Ausbildung']);
  assert.deepEqual(g.mine, []);
  assert.equal((await maxNow('POST', '/admin/groups', { name: 'Jugend' })).status, 403);
  const jugend = (await admin('POST', '/admin/groups', { name: 'Jugend' })).data.id;
  assert.equal((await admin('POST', '/admin/groups', { name: 'jugend' })).status, 409, 'doppelt');
  assert.equal((await admin('PUT', '/admin/groups/' + jugend, { name: 'Feuerwehrjugend' })).status, 200);
  assert.equal((await admin('PATCH', '/members/' + maxId, { groups: ['zug1', 'atemschutz', 'gibtsnicht'] })).status, 200);
  assert.deepEqual((await maxNow('GET', '/groups')).data.mine.sort(), ['atemschutz', 'zug1']);
  assert.deepEqual((await admin('GET', '/members')).data.find(m => m.id === maxId).groups.sort(), ['atemschutz', 'zug1']);
  assert.equal((await admin('PUT', '/admin/groups/zug1', { name: 'atemschutz' })).status, 409, 'Umbenennen auf vorhandenen Namen');
  // Mitglieder einer Gruppe auf einmal festlegen (Admin auch sich selbst)
  assert.equal((await maxNow('PUT', '/admin/groups/' + jugend + '/members', { memberIds: [maxId] })).status, 403);
  const set = await admin('PUT', '/admin/groups/' + jugend + '/members', { memberIds: [adminId, maxId, 'gibtsnicht', adminId] });
  assert.equal(set.data.count, 2, JSON.stringify(set.data));
  assert.ok((await maxNow('GET', '/groups')).data.mine.includes(jugend));
  assert.ok((await admin('GET', '/groups')).data.mine.includes(jugend), 'Admin hat sich selbst zugeteilt');
  assert.equal((await admin('PUT', '/admin/groups/' + jugend + '/members', { memberIds: [maxId] })).data.count, 1);
  assert.ok(!(await admin('GET', '/groups')).data.mine.includes(jugend));
  assert.equal((await admin('PUT', '/admin/groups/nix/members', { memberIds: [] })).status, 404);
  assert.equal((await admin('DELETE', '/admin/groups/' + jugend)).status, 200);
  assert.equal((await maxNow('GET', '/groups')).data.groups.length, 8);
});

await step('Gruppen: einzelne Person hinzufügen/entfernen; Listen-Import ergänzt die Zuteilung schon angelegter Mitglieder', async () => {
  assert.equal((await maxNow('POST', '/admin/groups/zug2/members/' + maxId)).status, 403);
  assert.equal((await admin('POST', '/admin/groups/zug2/members/' + maxId)).status, 200);
  assert.equal((await admin('POST', '/admin/groups/zug2/members/' + maxId)).status, 200, 'doppelt ist kein Fehler');
  assert.ok((await maxNow('GET', '/groups')).data.mine.includes('zug2'));
  assert.equal((await admin('POST', '/admin/groups/gibtsnicht/members/' + maxId)).status, 404);
  assert.equal((await admin('DELETE', '/admin/groups/zug2/members/' + maxId)).status, 200);
  assert.ok(!(await maxNow('GET', '/groups')).data.mine.includes('zug2'));
  const before = (await admin('GET', '/members')).data.length;
  const imp = await admin('POST', '/members/import', { rows: [
    { firstName: 'Max', lastName: 'Muster', passNumber: MAX.passNumber, groups: ['zug2', 'maschinisten'] },
    { firstName: 'Fremder', lastName: 'Name', passNumber: MAX.passNumber, groups: ['zug1'] },
  ] });
  assert.equal(imp.data.created, 0);
  assert.equal(imp.data.updated, 1, JSON.stringify(imp.data));
  assert.match(imp.data.skipped[0].reason, /Passnummer schon bei/);
  assert.equal((await admin('GET', '/members')).data.length, before, 'niemand doppelt angelegt');
  const mine = (await maxNow('GET', '/groups')).data.mine;
  assert.ok(mine.includes('zug2') && mine.includes('maschinisten'), 'Zuteilung ergänzt');
  await admin('DELETE', '/admin/groups/zug2/members/' + maxId);
  await admin('DELETE', '/admin/groups/maschinisten/members/' + maxId);
});

await step('Reihenfolge der Reiter: Admin legt sie für alle fest, Standard wiederherstellbar', async () => {
  assert.equal((await maxNow('GET', '/me')).data.tabOrder, undefined, 'Standard');
  assert.equal((await maxNow('PUT', '/admin/tab-order', { order: ['termine'] })).status, 403);
  const r = await admin('PUT', '/admin/tab-order', { order: ['termine', 'live', 'gibtsnicht', 'live', 'wetter'] });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.tabOrder.slice(0, 4), ['termine', 'live', 'wetter', 'gefahrstoff']);
  assert.equal(r.data.tabOrder.length, 13, 'fehlende Reiter hinten angehängt');
  assert.ok(r.data.tabOrder.includes('quiz'), 'eigener Reiter Quiz');
  assert.deepEqual((await maxNow('GET', '/me')).data.tabOrder.slice(0, 3), ['termine', 'live', 'wetter']);
  assert.equal((await admin('PUT', '/admin/tab-order', { order: [] })).status, 200);
  assert.equal((await maxNow('GET', '/me')).data.tabOrder, undefined);
});

await step('Design: Admin wählt für alle, Kameraden und neue Geräte (ohne Anmeldung) bekommen es', async () => {
  assert.equal((await anon('GET', '/design')).data.design, 'klassik', 'Standard');
  assert.equal((await maxNow('GET', '/me')).data.design, 'klassik');
  assert.equal((await maxNow('PUT', '/admin/design', { design: 'nachteinsatz' })).status, 403, 'nur Admins');
  assert.equal((await admin('PUT', '/admin/design', { design: 'gibtsnicht' })).status, 400);
  assert.equal((await admin('PUT', '/admin/design', { design: 'oldtimer' })).status, 200);
  assert.equal((await anon('GET', '/design')).data.design, 'oldtimer', 'auch die Anmeldeseite');
  assert.equal((await maxNow('GET', '/me')).data.design, 'oldtimer');
  assert.equal((await admin('PUT', '/admin/design', { design: 'klassik' })).status, 200);
});

await step('Administratoren: Admin ernennt und entzieht; eigene Rolle nicht selbst entziehbar', async () => {
  assert.equal((await maxNow('PATCH', '/members/' + maxId, { role: 'admin' })).status, 403, 'Mitglied ernennt sich nicht selbst');
  assert.equal((await admin('PATCH', '/members/' + maxId, { role: 'admin' })).status, 200);
  assert.equal((await maxNow('GET', '/me')).data.role, 'admin');
  assert.equal((await maxNow('PATCH', '/members/' + maxId, { role: 'member' })).status, 400, 'nicht selbst entziehen');
  assert.equal((await admin('PATCH', '/members/' + maxId, { role: 'member' })).status, 200);
  assert.equal((await maxNow('GET', '/me')).data.role, 'member');
  assert.equal((await maxNow('GET', '/members')).status, 403);
});

await step('Termine-Import: nur Admins; Übungsplan ersetzt seine Termine, keine Doppelten, keine Sofort-Push', async () => {
  const t = (d, title, extra = {}) => ({ title, category: 'Übung', startsAt: Date.UTC(2026, 2, d, 17), endsAt: null, allDay: false, location: '', description: '', groups: [], ...extra });
  assert.equal((await maxNow('POST', '/admin/termine/import', { events: [t(1, 'X')] })).status, 403);
  const r1 = await admin('POST', '/admin/termine/import', { planYear: 2026, events: [t(21, 'Übung Zug 1', { groups: ['zug1', 'gibtsnicht'] }), t(28, 'Übung Zug 2'), t(28, 'Übung Zug 2')] });
  assert.deepEqual(r1.data, { created: 2, skipped: 1, replaced: 0 }, JSON.stringify(r1.data));
  assert.equal((await admin('GET', '/admin/termine/plan/2026')).data.count, 2);
  const yearList = async () => (await maxNow('GET', `/events?from=${Date.UTC(2026, 0, 1)}&to=${Date.UTC(2027, 0, 1)}`)).data;
  assert.deepEqual((await yearList()).find(e => e.title === 'Übung Zug 1').groups, ['zug1']);
  // Plan erneut (korrigiert) → alte Plan-Termine ersetzt
  const r2 = await admin('POST', '/admin/termine/import', { planYear: 2026, events: [t(21, 'Übung Zug 1'), t(29, 'Übung Zug 2 neu')] });
  assert.deepEqual(r2.data, { created: 2, skipped: 0, replaced: 2 });
  assert.ok(!(await yearList()).some(e => e.title === 'Übung Zug 2'), 'alter Termin ersetzt');
  // CSV-Import (ohne Plan): gleicher Beginn + Titel wird übersprungen
  const r3 = await admin('POST', '/admin/termine/import', { events: [t(21, 'übung zug 1'), t(30, 'Weihnachtsfeier', { allDay: true, category: 'Veranstaltung' })] });
  assert.deepEqual(r3.data, { created: 1, skipped: 1, replaced: 0 });
  // Rückgängig: nur die Plan-Termine gehen
  assert.equal((await admin('DELETE', '/admin/termine/plan/2026')).data.removed, 2);
  const left = await yearList();
  assert.ok(left.some(e => e.title === 'Weihnachtsfeier') && !left.some(e => e.title === 'Übung Zug 1'));
  assert.equal((await admin('POST', '/admin/termine/import', { events: [{ title: '', startsAt: 1 }] })).status, 400);
});

await step('Feedback: Kamerad meldet, nur Admins sehen den Eingang und erledigen, Antwort sieht der Absender', async () => {
  assert.equal((await maxNow('POST', '/feedback', { kind: 'Problem', text: 'x' })).status, 400, 'zu kurz');
  const r = await maxNow('POST', '/feedback', { kind: 'Problem', area: 'Rettungskarten', text: 'Ford Focus wird nicht gefunden' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal((await maxNow('POST', '/feedback', { kind: 'Unsinn', text: 'Bitte Filter für Übungen' })).status, 200);
  const mine = (await maxNow('GET', '/feedback')).data;
  assert.equal(mine.mine.length, 2);
  assert.equal(mine.inbox, undefined, 'Eingang nur für Admins');
  assert.equal(mine.mine[0].author, undefined);
  assert.ok(mine.mine.some(i => i.kind === 'Sonstiges'), 'unbekannte Art → Sonstiges');
  const inbox = (await admin('GET', '/feedback')).data.inbox;
  const item = inbox.find(i => i.id === r.data.id);
  assert.equal(item.author, 'Max Muster');
  assert.equal(item.status, 'open');
  assert.equal((await maxNow('PUT', '/admin/feedback/' + item.id, { status: 'done' })).status, 403);
  assert.equal((await admin('PUT', '/admin/feedback/' + item.id, { status: 'done', reply: 'Behoben in der Suche' })).status, 200);
  const after = (await maxNow('GET', '/feedback')).data.mine.find(i => i.id === item.id);
  assert.equal(after.status, 'done');
  assert.equal(after.reply, 'Behoben in der Suche');
  assert.equal(after.doneBy, 'Test Admin');
  // „Wieder offen“ lässt den Verfasser der Antwort stehen
  assert.equal((await admin('PUT', '/admin/feedback/' + item.id, { status: 'open' })).status, 200);
  const reopened = (await maxNow('GET', '/feedback')).data.mine.find(i => i.id === item.id);
  assert.equal(reopened.status, 'open');
  assert.equal(reopened.doneBy, 'Test Admin');
  assert.equal(reopened.reply, 'Behoben in der Suche');
  assert.equal((await admin('DELETE', '/admin/feedback/' + item.id)).status, 200);
  assert.equal((await maxNow('GET', '/feedback')).data.mine.length, 1);
});

await step('Termine für eine Gruppe sehen nur deren Mitglieder (Admins alle); Push nur an die Gruppe', async () => {
  const from = Date.UTC(2031, 0, 1), to = Date.UTC(2032, 0, 1);
  const ev = await admin('POST', '/events', { title: 'Kommando-Sitzung', category: 'Sitzung', startsAt: Date.UTC(2031, 2, 3, 18), endsAt: null, allDay: false, location: '', description: '', groups: ['kommandantschaft'] });
  assert.equal(ev.status, 200, JSON.stringify(ev.data));
  const allEv = await admin('POST', '/events', { title: 'Gesamtübung', category: 'Übung', startsAt: Date.UTC(2031, 2, 4, 18), endsAt: null, allDay: false, location: '', description: '', groups: [] });
  const list = async who => (await who('GET', `/events?from=${from}&to=${to}`)).data.map(e => e.title);
  assert.deepEqual((await list(maxNow)).sort(), ['Gesamtübung'], 'Kamerad ohne Gruppe sieht den Kommando-Termin nicht');
  assert.deepEqual((await list(admin)).sort(), ['Gesamtübung', 'Kommando-Sitzung'], 'Admin sieht alle');
  assert.equal((await admin('POST', '/admin/groups/kommandantschaft/members/' + maxId)).status, 200);
  assert.deepEqual((await list(maxNow)).sort(), ['Gesamtübung', 'Kommando-Sitzung'], 'in der Gruppe → sichtbar');
  assert.equal((await admin('DELETE', '/admin/groups/kommandantschaft/members/' + maxId)).status, 200);
  assert.deepEqual((await list(maxNow)).sort(), ['Gesamtübung']);
  // Einsatzgruppe: Termine sehen alle (Einstellung je Gruppe, für Einsatzgruppe von Anfang an an)
  const groupsNow = (await maxNow('GET', '/groups')).data.groups;
  const eg = groupsNow.find(g => g.name === 'Einsatzgruppe');
  assert.equal(eg.public, true, 'Einsatzgruppe ist für alle sichtbar');
  assert.equal(groupsNow.find(g => g.name === 'Kommandantschaft').public, false);
  assert.equal(groupsNow.find(g => g.name === '1. Zug').public, true, 'Zug-Termine sehen alle');
  assert.equal(groupsNow.find(g => g.name === '2. Zug').public, true);
  const zugEv = await admin('POST', '/events', { title: 'Übung 1. Zug', category: 'Übung', startsAt: Date.UTC(2031, 2, 6, 18), endsAt: null, allDay: false, location: '', description: '', groups: ['zug1'] });
  assert.ok((await list(maxNow)).includes('Übung 1. Zug'), 'auch ohne Zuteilung / aus dem anderen Zug sichtbar');
  await admin('DELETE', '/events/' + zugEv.data.id);
  const egEv = await admin('POST', '/events', { title: 'Einsatzgruppe Übung', category: 'Übung', startsAt: Date.UTC(2031, 2, 5, 18), endsAt: null, allDay: false, location: '', description: '', groups: [eg.id] });
  assert.ok((await list(maxNow)).includes('Einsatzgruppe Übung'), 'Kamerad außerhalb der Einsatzgruppe sieht den Termin');
  assert.equal((await maxNow('PUT', `/admin/groups/${eg.id}/public`, { public: false })).status, 403);
  assert.equal((await admin('PUT', `/admin/groups/${eg.id}/public`, { public: false })).status, 200);
  assert.ok(!(await list(maxNow)).includes('Einsatzgruppe Übung'), 'ausgeschaltet → nur für die Gruppe');
  assert.equal((await admin('PUT', `/admin/groups/${eg.id}/public`, { public: true })).status, 200);
  assert.ok((await list(maxNow)).includes('Einsatzgruppe Übung'));
  await admin('DELETE', '/events/' + egEv.data.id);
  await admin('DELETE', '/events/' + ev.data.id);
  await admin('DELETE', '/events/' + allEv.data.id);
});

await step('Nachrichten an alle: nur Admins senden; Kameraden sehen sie zum Nachlesen, Gruppen-Nachrichten nur ihre Gruppe', async () => {
  assert.equal((await maxNow('GET', '/admin/nachrichten')).status, 403);
  assert.equal((await maxNow('POST', '/admin/nachrichten', { body: 'Hallo' })).status, 403);
  assert.equal((await admin('POST', '/admin/nachrichten', { body: ' ' })).status, 400);
  const all = await admin('POST', '/admin/nachrichten', { title: 'Fahrzeugpflege', body: 'Morgen 18:00 im Feuerwehrhaus', groups: [] });
  assert.equal(all.status, 200, JSON.stringify(all.data));
  assert.equal(typeof all.data.devices, 'number');
  const kdo = await admin('POST', '/admin/nachrichten', { body: 'Nur fürs Kommando', groups: ['kommandantschaft'] });
  assert.equal(kdo.status, 200);
  const seen = (await maxNow('GET', '/mitteilungen')).data;
  assert.ok(seen.some(m => m.title === 'Fahrzeugpflege'), 'Nachricht an alle sichtbar');
  assert.ok(!seen.some(m => m.body === 'Nur fürs Kommando'), 'Gruppen-Nachricht nur für die Gruppe');
  assert.ok((await admin('GET', '/mitteilungen')).data.some(m => m.body === 'Nur fürs Kommando'), 'Admins sehen alle');
  const info = (await admin('GET', '/admin/nachrichten')).data;
  assert.equal(info.log.length, 2);
  assert.equal(info.log[1].title, 'Fahrzeugpflege');
  assert.equal(info.log[0].title, 'Mitteilung FF Sirnitz', 'Standard-Überschrift');
  assert.ok(info.members >= 2);
  assert.equal((await admin('DELETE', '/admin/nachrichten/' + all.data.id)).status, 200);
  assert.ok(!(await maxNow('GET', '/mitteilungen')).data.some(m => m.title === 'Fahrzeugpflege'));
  await admin('DELETE', '/admin/nachrichten/' + kdo.data.id);
});

await step('Ausbildung (LFS): Admin speichert Programm, Kamerad meldet Wunsch, Gruppe Ausbildung bestätigt', async () => {
  const empty = (await maxNow('GET', '/lfs')).data;
  assert.equal(empty.canManage, false);
  const courses = [
    { name: 'Atemschutzlehrgang', category: 'ATEMSCHUTZAUSBILDUNG', duration: '4 Tage', days: 4, note: '', requirements: 'Erweiterte Grundausbildung' },
    { name: 'Funkbeauftragtenlehrgang', category: 'TECHNISCHE AUSBILDUNG', duration: '1 Tag', days: 1, note: '', requirements: 'EGA' },
  ];
  const dates = [
    { title: 'Atemschutzlehrgang', course: 'Atemschutzlehrgang', category: 'ATEMSCHUTZAUSBILDUNG', start: '2031-03-03', end: '2031-03-06', days: 4 },
    { title: 'Atemschutzlehrgang', course: 'Atemschutzlehrgang', category: 'ATEMSCHUTZAUSBILDUNG', start: '2031-03-03', end: '2031-03-06', days: 4 },
    { title: 'Funkbeauftragtenlehrgang', course: 'Funkbeauftragtenlehrgang', category: 'TECHNISCHE AUSBILDUNG', start: '2031-05-09', end: '2031-05-09', days: 1 },
    { title: 'BSW', course: null, category: 'SONSTIGE AUSBILDUNG', start: '2031-02-04', end: '2031-02-04', days: 1 },
    { title: 'falsches Jahr', course: null, category: '', start: '2030-12-30', end: '2030-12-30', days: 1 },
    { title: 'kaputt', course: null, category: '', start: '31.12.2031', end: '', days: 1 },
  ];
  assert.equal((await maxNow('PUT', '/admin/lfs/2031', { courses, dates })).status, 403, 'nur Admins laden hoch');
  assert.equal((await admin('PUT', '/admin/lfs/2031', { courses, dates: dates.slice(4) })).status, 400, 'nichts Gültiges');
  const up = await admin('PUT', '/admin/lfs/2031', { courses, dates });
  assert.equal(up.status, 200, JSON.stringify(up.data));
  assert.equal(up.data.dates, 3, 'doppelte und ungültige Termine weg');
  const prog = (await maxNow('GET', '/lfs')).data;
  assert.deepEqual(prog.dates.map(d => d.title), ['BSW', 'Atemschutzlehrgang', 'Funkbeauftragtenlehrgang'], 'nach Datum sortiert');
  assert.equal(prog.catalogs['2031'].length, 2);
  assert.equal(prog.years[0].year, 2031);
  assert.equal(prog.years[0].courses, 2, 'mit Voraussetzungen gespeichert');
  const ats = prog.dates.find(d => d.title === 'Atemschutzlehrgang');
  // erneut hochladen: gleiche Kennung für den gleichen Termin (Anmeldewünsche bleiben zuordenbar)
  assert.equal((await admin('PUT', '/admin/lfs/2031', { courses, dates })).status, 200);
  assert.equal((await maxNow('GET', '/lfs?year=2031')).data.dates.find(d => d.title === 'Atemschutzlehrgang').id, ats.id);
  // Anmeldewunsch
  assert.equal((await maxNow('POST', '/lfs/requests', { dateId: 'gibtsnicht' })).status, 404);
  const req = await maxNow('POST', '/lfs/requests', { dateId: ats.id, note: 'Urlaub ist eingetragen' });
  assert.equal(req.status, 200, JSON.stringify(req.data));
  assert.equal(typeof req.data.devices, 'number');
  assert.equal((await maxNow('POST', '/lfs/requests', { dateId: ats.id })).status, 409, 'nicht doppelt');
  const mine = (await maxNow('GET', '/lfs/requests')).data;
  assert.equal(mine.mine.length, 1);
  assert.equal(mine.inbox, undefined, 'Eingang nur für die Gruppe Ausbildung');
  assert.equal(mine.mine[0].memberName, undefined);
  assert.equal((await maxNow('POST', `/lfs/requests/${req.data.id}/confirm`)).status, 403);
  const inbox = (await admin('GET', '/lfs/requests')).data.inbox;
  assert.equal(inbox[0].memberName, 'Max Muster');
  assert.equal(inbox[0].note, 'Urlaub ist eingetragen');
  // Mitglied der Gruppe Ausbildung darf bestätigen (Max kann seinen eigenen Wunsch als Gruppenmitglied sehen)
  assert.equal((await admin('POST', '/admin/groups/ausbildung/members/' + maxId)).status, 200);
  assert.equal((await maxNow('GET', '/lfs')).data.canManage, true);
  assert.ok((await maxNow('GET', '/lfs/requests')).data.inbox.length >= 1);
  assert.equal((await admin('DELETE', '/admin/groups/ausbildung/members/' + maxId)).status, 200);
  const ok = await admin('POST', `/lfs/requests/${req.data.id}/confirm`);
  assert.equal(ok.status, 200, JSON.stringify(ok.data));
  assert.equal((await admin('POST', `/lfs/requests/${req.data.id}/confirm`)).status, 409, 'schon bestätigt');
  const after = (await maxNow('GET', '/lfs/requests')).data.mine[0];
  assert.equal(after.status, 'confirmed');
  assert.equal(after.confirmedBy, 'Test Admin');
  assert.equal((await maxNow('DELETE', '/lfs/requests/' + req.data.id)).status, 404, 'bestätigt: nicht mehr selbst zurückziehbar');
  // offener Wunsch: selbst zurückziehen
  const funk = prog.dates.find(d => d.title === 'Funkbeauftragtenlehrgang');
  const r2 = await maxNow('POST', '/lfs/requests', { dateId: funk.id });
  assert.equal((await maxNow('DELETE', '/lfs/requests/' + r2.data.id)).status, 200);
  assert.equal((await admin('DELETE', '/lfs/requests/' + req.data.id)).status, 200);

  // Wer bekommt den Push? Nie der Absender; Gruppe Ausbildung, sonst Admins. Bestätigung immer an den Absender.
  const fakeKeys = { p256dh: 'B'.repeat(87), auth: 'C'.repeat(22) };
  assert.equal((await maxNow('POST', '/push/subscribe', { endpoint: 'https://push.example.org/lfs-max', keys: fakeKeys })).status, 200);
  assert.equal((await admin('POST', '/push/subscribe', { endpoint: 'https://push.example.org/lfs-admin', keys: fakeKeys })).status, 200);
  assert.deepEqual((await admin('GET', '/lfs')).data.team, { members: 0, withPush: 0, adminsWithPush: 1 }, 'Hinweis für Admins');
  assert.equal((await maxNow('GET', '/lfs')).data.team, undefined, 'nur Admins sehen den Hinweis');
  const bsw = prog.dates.find(d => d.title === 'BSW');
  const fromMax = await maxNow('POST', '/lfs/requests', { dateId: funk.id });
  assert.deepEqual({ ...fromMax.data, id: 0 }, { id: 0, devices: 1, fallback: true, self: false, inGroup: false, groupMembers: 0, ownDevices: 1 }, 'Gruppe leer → an den Admin');
  const fromAdmin = await admin('POST', '/lfs/requests', { dateId: funk.id });
  assert.equal(fromAdmin.data.devices, 0, 'an sich selbst kein Push');
  assert.equal(fromAdmin.data.self, true, 'Antwort erklärt das');
  assert.equal((await admin('POST', `/lfs/requests/${fromMax.data.id}/confirm`)).data.devices, 1, '„Kurs wurde vorangemeldet“ an Max');
  assert.equal((await admin('POST', `/lfs/requests/${fromAdmin.data.id}/confirm`)).data.devices, 1, 'eigene Bestätigung kommt an (zum Ausprobieren)');
  assert.equal((await admin('POST', '/admin/groups/ausbildung/members/' + adminId)).status, 200);
  assert.deepEqual((await admin('GET', '/lfs')).data.team, { members: 1, withPush: 1, adminsWithPush: 1 });
  const toGroup = await maxNow('POST', '/lfs/requests', { dateId: bsw.id });
  assert.deepEqual({ ...toGroup.data, id: 0 }, { id: 0, devices: 1, fallback: false, self: false, inGroup: false, groupMembers: 1, ownDevices: 1 }, 'an die Gruppe Ausbildung');
  const own = await admin('POST', '/lfs/requests', { dateId: bsw.id });
  assert.deepEqual({ ...own.data, id: 0 }, { id: 0, devices: 0, fallback: false, self: true, inGroup: true, groupMembers: 0, ownDevices: 1 }, 'einziges Gruppenmitglied ist der Absender → kein Ersatz an andere Admins');
  assert.equal((await admin('DELETE', '/admin/groups/ausbildung/members/' + adminId)).status, 200);
  for (const r of [fromMax, fromAdmin, toGroup, own]) assert.equal((await admin('DELETE', '/lfs/requests/' + r.data.id)).status, 200);
  assert.equal((await maxNow('DELETE', '/push/subscribe')).status, 200);
  assert.equal((await admin('DELETE', '/push/subscribe')).status, 200);

  assert.equal((await maxNow('DELETE', '/admin/lfs/2031')).status, 403);
  assert.equal((await admin('DELETE', '/admin/lfs/2031')).status, 200);
  assert.equal((await maxNow('GET', '/lfs')).data.dates.length, 0);
});

await step('Einsatzarchiv: BlaulichtSMS-Export (ohne Namen) importieren, keine Doppelten, nur Kommando sieht es', async () => {
  assert.equal((await maxNow('GET', '/einsaetze')).status, 403, 'Standard: nur Kommando');
  assert.equal((await admin('POST', '/admin/einsaetze', { title: 'Von Hand', startedAt: '26.11.2026 09:04' })).status, 404, 'Einsätze von Hand anlegen gibt es nicht');
  const row = (id, start, text, extra = {}) => ({
    id, startDate: start, endDate: '', authorName: 'Leitstellenverbund Kärnten', groups: 'G50 G1', userAlerted: 71,
    yes: 15, no: 16, other: 1, pending: 39, alarmText: text, type: 'alarm', lat: 46.8086, lng: 14.0760, ...extra,
  });
  assert.equal((await maxNow('POST', '/admin/einsaetze/import-bls', { rows: [row('x1', '2026-11-20 17:51:50', 'A')] })).status, 403);
  const rows = [
    row('bls-1', '2026-11-20 17:51:50', 'Sirenenalarm für FF Sirnitz\nLAWZ Einsatzmeldung: \nT VU 1 \nB93'),
    row('bls-2', '2026-07-01 03:10:00', 'Stiller Alarm\nLAWZ Einsatzmeldung: \nB2 Brand Wohnhaus', { lat: null, lng: null, yes: 7 }),
    row('', '2026-07-01 03:10:00', 'ohne Kennung'),
    row('bls-3', 'kein Datum', 'kaputt'),
    row('bls-4', '2026-07-02 10:00:00', 'Info: Übung am Samstag', { type: 'info' }),
    row('bls-5', '2026-07-03 10:00:00', 'ohne Art', { type: '' }),
  ];
  const r = await admin('POST', '/admin/einsaetze/import-bls', { rows });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.deepEqual(r.data, { created: 2, merged: 0, updated: 0, skipped: 4, removed: 0 }, 'Infos und Zeilen ohne Art werden nie übernommen');
  const again = await admin('POST', '/admin/einsaetze/import-bls', { rows: rows.slice(0, 2) });
  assert.deepEqual(again.data, { created: 0, merged: 0, updated: 2, skipped: 0, removed: 0 }, 'zweimal importieren legt nichts doppelt an');
  const list = (await admin('GET', '/einsaetze?year=2026')).data;
  const e = list.entries.find(x => x.title === 'T VU 1');
  assert.ok(e, JSON.stringify(list.entries.map(x => x.title)));
  assert.deepEqual(e.counts, { yes: 15, no: 16, other: 1, pending: 39 });
  assert.equal(e.alertedCount, 71);
  assert.equal(new Date(e.startedAt).toISOString(), '2026-11-20T16:51:50.000Z', 'Wiener Zeit (Winter)');
  const summer = list.entries.find(x => x.title === 'B2 Brand Wohnhaus');
  assert.equal(new Date(summer.startedAt).toISOString(), '2026-07-01T01:10:00.000Z', 'Wiener Zeit (Sommer)');
  assert.equal(summer.lat, null);
  assert.ok(!JSON.stringify(list).match(/\+43|msisdn/i), 'keine Telefonnummern');
  // Sichtbarkeit für alle
  assert.equal((await admin('PUT', '/admin/einsaetze-sichtbarkeit', { visibility: 'all' })).status, 200);
  assert.equal((await maxNow('GET', '/me')).data.archive, true);
  assert.equal((await maxNow('GET', '/einsaetze?year=2026')).status, 200);
  assert.equal((await admin('PUT', '/admin/einsaetze-sichtbarkeit', { visibility: 'command' })).status, 200);
  assert.equal((await maxNow('GET', '/me')).data.archive, false);
  // Löschen entfernt auch die Zahlen
  const before = (await admin('GET', '/einsaetze?year=2026')).data.entries.length;
  assert.equal((await admin('DELETE', '/admin/einsaetze/' + e.id)).status, 200);
  assert.equal((await admin('GET', '/einsaetze?year=2026')).data.entries.length, before - 1);
});

await step('Benachrichtigungen: Abo, Zielgruppen, sofort senden, Vorlaufzeit einstellbar', async () => {
  const key = (await maxNow('GET', '/push/key')).data.publicKey;
  assert.match(key, /^[A-Za-z0-9_-]{87}$/, 'VAPID-Schlüssel (65 Byte)');
  assert.equal((await maxNow('GET', '/push/key')).data.publicKey, key, 'Schlüssel bleibt gleich');
  assert.equal((await anon('GET', '/push/key')).status, 401);
  assert.equal((await maxNow('POST', '/push/test', {})).status, 404, 'ohne Abo keine Probe');
  const fakeKeys = { p256dh: 'B'.repeat(87), auth: 'C'.repeat(22) };
  assert.equal((await maxNow('POST', '/push/subscribe', { endpoint: 'http://127.0.0.1/x', keys: fakeKeys })).status, 400);
  assert.equal((await maxNow('POST', '/push/subscribe', { endpoint: 'https://push.example.org/max', keys: fakeKeys })).status, 200);
  assert.equal((await admin('POST', '/push/subscribe', { endpoint: 'https://push.example.org/admin', keys: fakeKeys })).status, 200);
  assert.equal((await maxNow('GET', '/push/status')).data.subscribed, true);

  const soon = Date.now() + 2 * 86400000;
  const later = Date.now() + 30 * 86400000;
  const as = await admin('POST', '/events', { title: 'Atemschutzübung', category: 'Übung', startsAt: soon, groups: ['atemschutz'], notifyNow: true });
  assert.equal(as.status, 200, JSON.stringify(as.data));
  assert.equal(as.data.notified, 1, 'nur Max ist beim Atemschutz');
  const all = await admin('POST', '/events', { title: 'Gesamtübung', category: 'Übung', startsAt: soon, notifyNow: true });
  assert.equal(all.data.notified, 2, 'an alle mit Abo');
  const quiet = await admin('POST', '/events', { title: 'Ohne Push', startsAt: later });
  assert.equal(quiet.data.notified, 0);
  const ev = (await maxNow('GET', '/events')).data.find(e => e.id === as.data.id);
  assert.deepEqual(ev.groups, ['atemschutz']);
  const ma = await admin('PUT', '/events/' + as.data.id, { title: 'Maschinistenübung', startsAt: soon, groups: ['maschinisten'], notifyNow: true });
  assert.equal(ma.data.notified, 0, 'niemand mit Abo bei den Maschinisten');
  const z2 = await admin('PUT', '/events/' + as.data.id, { title: 'Übung 2. Zug', startsAt: soon, groups: ['zug2'], notifyNow: true });
  assert.equal(z2.data.notified, 2, 'Zug-Termine sehen alle → alle bekommen den Push');
  const series = await admin('POST', '/events/series', { title: 'Monatsübung', startsAt: later, starts: [later, later + 7 * 86400000], groups: ['zug1'], notifyNow: true });
  assert.equal(series.data.created, 2);
  assert.equal(series.data.notified, 2, 'eine Nachricht für die ganze Serie (1. Zug sehen alle → an alle)');

  // keine Gruppe gewählt = nur im Kalender: alle sehen den Termin, niemand wird benachrichtigt
  const cal = await admin('POST', '/events', { title: 'Nur Kalender', category: 'Sonstiges', startsAt: soon, groups: [], silent: true, notifyNow: true });
  assert.equal(cal.status, 200, JSON.stringify(cal.data));
  assert.equal(cal.data.notified, 0, 'nur im Kalender: kein Sofort-Push');
  const calOf = async () => (await maxNow('GET', '/events')).data.find(e => e.id === cal.data.id);
  assert.deepEqual([(await calOf())?.silent, (await calOf())?.groups], [true, []], 'Kameraden sehen den Termin, ohne Benachrichtigung');
  assert.equal((await admin('PUT', '/events/' + cal.data.id, { title: 'Nur Kalender', startsAt: soon, groups: [], notifyNow: true })).data.notified, 0,
    'ältere App ohne Angabe: bleibt nur im Kalender');
  assert.equal((await calOf()).silent, true);
  assert.equal((await admin('PUT', '/events/' + cal.data.id, { title: 'Nur Kalender', startsAt: soon, groups: ['atemschutz'], silent: true, notifyNow: true })).data.notified, 1,
    'mit Zielgruppe wird wieder benachrichtigt – „nur im Kalender“ gibt es nur ohne Gruppe');
  assert.equal((await calOf()).silent, false);
  assert.equal((await admin('PUT', '/events/' + cal.data.id, { title: 'Nur Kalender', startsAt: soon, groups: [], silent: true, notifyNow: true })).data.notified, 0);
  assert.equal((await admin('PUT', '/events/' + cal.data.id, { title: 'Nur Kalender', startsAt: soon, groups: [], silent: false, notifyNow: true })).data.notified, 2,
    'wieder „Alle“ → alle mit Abo');
  await admin('PUT', '/events/' + cal.data.id, { title: 'Nur Kalender', startsAt: soon, groups: [], silent: true });
  assert.equal((await admin('POST', '/events', { title: 'Gruppe still?', startsAt: soon, groups: ['atemschutz'], silent: true, notifyNow: true })).data.notified, 1,
    'mit Gruppe wird „silent“ ignoriert');
  const calSeries = await admin('POST', '/events/series', { title: 'Stille Serie', startsAt: later + 3600000, starts: [later + 3600000, later + 8 * 86400000], groups: [], silent: true, notifyNow: true });
  assert.deepEqual([calSeries.data.created, calSeries.data.notified], [2, 0], 'Serie nur im Kalender: kein Push');
  for (const e of (await admin('GET', '/events')).data.filter(e => e.title === 'Stille Serie' || e.title === 'Gruppe still?')) {
    if (e.title === 'Stille Serie') assert.equal(e.silent, true);
    assert.equal((await admin('DELETE', '/events/' + e.id)).status, 200);
  }

  assert.equal((await maxNow('PUT', '/admin/push-settings', { remindDays: 3 })).status, 403);
  assert.equal((await admin('PUT', '/admin/push-settings', { remindDays: 0 })).status, 400);
  assert.equal((await admin('PUT', '/admin/push-settings', { remindDays: 3 })).status, 200);
  assert.equal((await maxNow('GET', '/push/status')).data.remindDays, 3);
  await admin('PUT', '/admin/push-settings', { remindDays: 7 });

  assert.equal((await anon('POST', '/cron/run', {})).status, 403, 'Wecker nur mit Schlüssel');
  assert.equal((await maxNow('DELETE', '/push/subscribe')).status, 200);
  assert.equal((await maxNow('GET', '/push/status')).data.subscribed, false);
  for (const id of [as.data.id, all.data.id, quiet.data.id, cal.data.id]) assert.equal((await admin('DELETE', '/events/' + id)).status, 200);
});

await step('Übungsplan: Admin lädt PDF je Jahr hoch, Kameraden sehen nur das aktuelle Jahr', async () => {
  const year = Number(new Intl.DateTimeFormat('en', { timeZone: 'Europe/Vienna', year: 'numeric' }).format(new Date()));
  // Test-PDF (> 1 MB, damit es in mehreren Stücken gespeichert wird; höchstens 2 MB erlaubt)
  const pdf = new Uint8Array(1_900_000).fill(65);
  pdf.set(new TextEncoder().encode('%PDF-1.4\n'), 0);
  const tooBig = new Uint8Array(2_200_000).fill(65);
  tooBig.set(new TextEncoder().encode('%PDF-1.4\n'), 0);
  assert.equal((await admin.raw('PUT', `/admin/docs/uebungsplan/${year}`, tooBig, { 'content-type': 'application/pdf' })).status, 413, 'zu groß');
  assert.equal((await maxNow.raw('PUT', `/admin/docs/uebungsplan/${year}`, pdf, { 'content-type': 'application/pdf' })).status, 403);
  assert.equal((await admin.raw('PUT', `/admin/docs/uebungsplan/${year}`, new TextEncoder().encode('kein pdf'), { 'content-type': 'application/pdf' })).status, 400);
  const up = await admin.raw('PUT', `/admin/docs/uebungsplan/${year}`, pdf, { 'content-type': 'application/pdf', 'x-filename': encodeURIComponent('Übungsplan 2027.pdf') });
  assert.equal(up.status, 200);
  const next = await admin.raw('PUT', `/admin/docs/uebungsplan/${year + 1}`, pdf.slice(0, 5000), { 'content-type': 'application/pdf' });
  assert.equal(next.status, 200);
  const mine = (await maxNow('GET', '/docs/uebungsplan')).data;
  assert.equal(mine.currentYear, year);
  assert.deepEqual(mine.docs.map(d => d.year), [year], 'Kameraden: nur aktuelles Jahr');
  assert.equal(mine.docs[0].name, 'Übungsplan 2027.pdf');
  assert.deepEqual((await admin('GET', '/docs/uebungsplan')).data.docs.map(d => d.year), [year + 1, year], 'Admins: alle');
  const got = await maxNow.raw('GET', `/docs/uebungsplan/${year}/pdf`);
  assert.equal(got.status, 200);
  assert.match(got.type, /pdf/);
  assert.equal(got.bytes.length, pdf.length, 'zusammengesetzt wie hochgeladen');
  assert.ok(got.bytes.every((b, i) => b === pdf[i]));
  assert.equal((await maxNow.raw('GET', `/docs/uebungsplan/${year + 1}/pdf`)).status, 403, 'nächstes Jahr noch nicht sichtbar');
  assert.equal((await admin.raw('GET', `/docs/uebungsplan/${year + 1}/pdf`)).status, 200, 'Admin-Vorschau');
  assert.equal((await anon.raw('GET', `/docs/uebungsplan/${year}/pdf`)).status, 401);
  assert.equal((await admin('DELETE', `/admin/docs/uebungsplan/${year + 1}`)).status, 200);
  assert.equal((await admin('GET', '/docs/uebungsplan')).data.docs.length, 1);
});

await step('Zurücksetzung: Name + Telefon prüfen, immer gleiche Antwort, Admin erledigt', async () => {
  assert.equal((await admin('PATCH', '/members/' + maxId, { phone: 'abc' })).status, 400);
  assert.equal((await admin('PATCH', '/members/' + maxId, { phone: '0664 / 123 45 67' })).status, 200);
  assert.equal((await admin('GET', '/members')).data.find(m => m.id === maxId).phone, '436641234567');
  const msg = 'Zurücksetzung wurde beantragt. Ein Admin meldet sich bei dir.';
  const wrong = await anon('POST', '/reset-request', { firstName: 'Max', lastName: 'Muster', phone: '0664 9999999' });
  assert.equal(wrong.status, 200);
  assert.equal(wrong.data.message, msg, 'gleiche Antwort ohne Treffer');
  assert.equal((await admin('GET', '/admin/reset-requests')).data.length, 0, 'ohne Treffer keine Anfrage');
  const right = await anon('POST', '/reset-request', { firstName: 'max', lastName: 'MUSTER', phone: '+43 664 1234567', message: 'neues Handy' });
  assert.equal(right.data.message, msg);
  await anon('POST', '/reset-request', { firstName: 'Max', lastName: 'Muster', phone: '00436641234567' });
  const list = (await admin('GET', '/admin/reset-requests')).data;
  assert.equal(list.length, 1, 'höchstens eine offene Anfrage pro Stunde');
  assert.equal(list[0].name, 'Max Muster');
  assert.equal(list[0].message, 'neues Handy');
  assert.equal((await maxNow('GET', '/admin/reset-requests')).status, 403);
  assert.equal((await admin('POST', `/admin/reset-requests/${list[0].id}/done`, { removeDevice: false })).status, 200);
  assert.equal((await admin('GET', '/admin/reset-requests')).data[0].status, 'done');
  assert.equal((await anon('POST', '/reset-request', { firstName: 'Max' })).status, 400);
});

await step('Neues Handy, altes noch registriert: Admin um Freigabe bitten, Admin entfernt altes Gerät', async () => {
  const phone2 = device();
  const r = await phone2('POST', '/register', MAX);
  assert.equal(r.status, 409);
  assert.equal(r.data.code, 'device-exists');
  assert.equal((await phone2('POST', '/register/request-reset', { ...MAX, passNumber: '000000' })).status, 403, 'nur mit richtigen Daten');
  const req = await phone2('POST', '/register/request-reset', { ...MAX, deviceLabel: 'Neues iPhone' });
  assert.equal(req.status, 200);
  assert.equal(req.data.registerNow, false);
  const open = (await admin('GET', '/admin/reset-requests')).data.filter(x => x.status === 'open');
  assert.equal(open.length, 1);
  assert.equal(open[0].deviceLabel, 'Neues iPhone');
  assert.equal((await admin('POST', `/admin/reset-requests/${open[0].id}/done`, { removeDevice: true })).status, 200);
  assert.equal((await maxNow('GET', '/me')).status, 401, 'altes Gerät abgemeldet');
  assert.equal((await phone2('POST', '/register', MAX)).status, 200, 'neues Handy kann sich registrieren');
  maxNow = phone2;
});

await step('Admin-E-Mail-Adresse: nur gültige Adressen, Probe ohne E-Mail-Dienst meldet das deutlich', async () => {
  assert.equal((await maxNow('PUT', '/admin/notify-settings', { email: 'a@b.at' })).status, 403);
  assert.equal((await admin('PUT', '/admin/notify-settings', { email: 'kein-mail' })).status, 400);
  assert.equal((await admin('PUT', '/admin/notify-settings', { email: 'kommando@ff-beispiel.at, ' })).data.email, 'kommando@ff-beispiel.at');
  const s = (await admin('GET', '/admin/notify-settings')).data;
  assert.equal(s.mailConfigured, false);
  const t = await admin('POST', '/admin/notify-settings/test', {});
  assert.equal(t.status, 503);
  assert.match(t.data.error, /RESEND_API_KEY/);
});

await step('Fremde Webseite (CSRF) wird mit 403 abgewiesen, nicht mit 500', async () => {
  const res = await fetch(BASE + '/api/logout', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded', origin: 'https://evil.example' }, body: 'x=1' });
  assert.equal(res.status, 403);
});

await step('Notfall-Zugang: mit SETUP_CODE ein Mitglied zum Admin machen und sein Gerät ersetzen', async () => {
  const rescue = device();
  assert.equal((await rescue('POST', '/emergency/check', { code: 'falsch-falsch' })).status, 403);
  const list = await rescue('POST', '/emergency/check', { code: SETUP_CODE });
  assert.equal(list.status, 200);
  const r = await rescue('POST', '/emergency', { code: SETUP_CODE, memberId: maxId, deviceLabel: 'Notfall' });
  assert.equal(r.status, 200);
  assert.equal(r.data.role, 'admin');
  assert.equal((await rescue('GET', '/members')).status, 200);
});

await step('Notfall-Zugang: nach 10 Versuchen pro Stunde gesperrt', async () => {
  const brute = device();
  const results = await Promise.all(Array.from({ length: 15 }, () => brute('POST', '/emergency/check', { code: 'raten-raten' })));
  assert.ok(results.some(r => r.status === 429), 'erwartet 429 bei vielen gleichzeitigen Versuchen');
  assert.equal((await brute('POST', '/emergency/check', { code: SETUP_CODE })).status, 429, 'auch der richtige Code hilft während der Sperre nicht');
});

console.log('\nAlle API-Tests bestanden.');
