// Durchläuft die wichtigsten API-Abläufe gegen einen laufenden Server mit LEERER Datenbank.
//
// Terminal 1:  npm run preview -- --persist-to .wrangler/test-db   (vorher den Ordner .wrangler/test-db löschen)
// Terminal 2:  npm run test:api
//
// Optional: BASE=http://localhost:8788 SETUP_CODE=… (Standard: Wert aus .dev.vars.example)
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:8788';
const SETUP_CODE = process.env.SETUP_CODE ?? 'TESTCODE2468';

/** Ein "Gerät": merkt sich sein Cookie wie ein Browser */
function device(extraHeaders = {}) {
  let cookie = '';
  const call = async (method, path, body) => {
    const res = await fetch(BASE + '/api' + path, {
      method,
      headers: { 'content-type': 'application/json', ...extraHeaders, ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = /max-age=0|expires=thu, 01 jan 1970/i.test(sc) ? '' : sc.split(';')[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data, setCookie: sc };
  };
  call.forget = () => { cookie = ''; };
  return call;
}

const step = (name, fn) => fn().then(() => console.log('✔', name));

const admin = device();
const anon = device();
let adminId, maxId, annaId, code;

await step('Status meldet Ersteinrichtung', async () => {
  assert.equal((await anon('GET', '/status')).data.setupRequired, true);
});

await step('Setup: falscher Code abgelehnt, richtiger Code legt Admin an und registriert das Gerät', async () => {
  assert.equal((await anon('POST', '/setup', { code: 'falsch', name: 'Test Admin' })).status, 403);
  const r = await admin('POST', '/setup', { code: SETUP_CODE.toLowerCase(), name: 'Test Admin', rank: 'Kommandant', deviceLabel: 'Test-iPhone' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  assert.equal(r.data.role, 'admin');
  assert.match(r.setCookie, /HttpOnly/i);
  assert.match(r.setCookie, /SameSite=Strict/i);
  adminId = r.data.id;
  assert.equal((await device()('POST', '/setup', { code: SETUP_CODE, name: 'Zweiter' })).status, 409);
});

await step('Ohne registriertes Gerät kein Zugriff', async () => {
  for (const p of ['/me', '/quiz/categories', '/events', '/settings', '/members', '/admin/registration']) {
    assert.equal((await anon('GET', p)).status, 401, p);
  }
});

await step('Startdaten vorhanden (Quiz, Live-URL)', async () => {
  assert.equal((await admin('GET', '/quiz/categories')).data.length, 12);
  assert.ok((await admin('GET', '/settings')).data.liveUrl.startsWith('https://feuerwehr.einsatz.or.at'));
});

await step('Admin legt Mitglieder an (ohne PIN), doppelte Namen abgelehnt', async () => {
  maxId = (await admin('POST', '/members', { name: 'Max Muster', rank: 'Maschinist' })).data.id;
  annaId = (await admin('POST', '/members', { name: 'Anna Berger', rank: 'Atemschutzträger' })).data.id;
  assert.equal((await admin('POST', '/members', { name: 'max muster' })).status, 409);
  assert.equal((await admin('PATCH', '/members/' + annaId, { name: 'MAX MUSTER' })).status, 409);
});

await step('QR-Registrierungscode: nur Admins sehen ihn', async () => {
  code = (await admin('GET', '/admin/registration')).data.code;
  assert.match(code, /^[A-Z2-9]{10}$/);
});

const max = device();
await step('Registrierung: falscher Code abgelehnt, mit Code Namen wählen und Gerät registrieren', async () => {
  assert.equal((await max('POST', '/register/check', { code: 'AAAAAAAAAA' })).status, 403);
  const list = await max('POST', '/register/check', { code: code.slice(0, 5) + '-' + code.slice(5).toLowerCase() });
  assert.equal(list.status, 200);
  assert.deepEqual(list.data.map(m => m.name), ['Anna Berger', 'Max Muster', 'Test Admin']);
  assert.equal(list.data.find(m => m.id === adminId).registered, true);
  const r = await max('POST', '/register', { code, memberId: maxId, deviceLabel: 'Android' });
  assert.equal(r.status, 200);
  assert.equal(r.data.name, 'Max Muster');
  assert.equal((await max('GET', '/me')).data.id, maxId);
});

await step('Schutz: Admins nicht per QR-Code übernehmbar, registriertes Gerät kann keinen zweiten Namen übernehmen', async () => {
  const boss = (await admin('POST', '/members', { name: 'Neuer Admin', role: 'admin' })).data.id;
  const members = (await admin('GET', '/members')).data;
  assert.equal(members.find(m => m.id === boss).role, 'member', 'neue Mitglieder sind immer Mitglied');
  assert.equal((await admin('PATCH', '/members/' + boss, { role: 'admin' })).status, 200);
  const thief = device();
  const list = (await thief('POST', '/register/check', { code })).data;
  assert.equal(list.find(m => m.id === boss).admin, true);
  assert.equal((await thief('POST', '/register', { code, memberId: boss })).status, 403);
  assert.equal((await max('POST', '/register', { code, memberId: annaId })).status, 409, 'Max-Gerät darf nicht zusätzlich Anna werden');
  assert.equal((await admin('DELETE', '/members/' + boss)).status, 200);
});

await step('Ein Gerät pro Kamerad: zweites Gerät für denselben Namen abgelehnt', async () => {
  const other = device();
  const r = await other('POST', '/register', { code, memberId: maxId });
  assert.equal(r.status, 409);
  assert.equal((await other('GET', '/me')).status, 401);
});

await step('Mitglied: nur freigegebene Kategorien, kein Admin-Bereich', async () => {
  assert.equal((await admin('PATCH', '/members/' + maxId, { quizAccess: ['Funk'] })).status, 200);
  assert.deepEqual((await max('GET', '/quiz/categories')).data.map(c => c.name), ['Funk']);
  assert.equal((await max('GET', '/quiz/questions?category=ABC')).status, 403);
  for (const [m, p, b] of [['GET', '/members'], ['GET', '/admin/registration'], ['POST', '/admin/registration/rotate', {}],
    ['DELETE', '/members/' + annaId + '/device'], ['PUT', '/settings', { liveUrl: 'https://feuerwehr.einsatz.or.at/x' }],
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

await step('Einstellungen: Live-Link nur von feuerwehr.einsatz.or.at', async () => {
  assert.equal((await admin('PUT', '/settings', { liveUrl: 'https://evil.example/x' })).status, 400);
  assert.equal((await admin('PUT', '/settings', { liveUrl: 'javascript:alert(1)' })).status, 400);
  assert.equal((await admin('PUT', '/settings', { liveUrl: 'https://feuerwehr.einsatz.or.at/l/abc' })).status, 200);
});

await step('Admin sieht Geräte und entfernt eines – das Gerät ist sofort abgemeldet, neue Registrierung möglich', async () => {
  const members = (await admin('GET', '/members')).data;
  assert.equal(members.find(m => m.id === maxId).device.label, 'Android');
  assert.equal(members.find(m => m.id === annaId).device, null);
  assert.equal((await admin('DELETE', '/members/' + maxId + '/device')).status, 200);
  assert.equal((await max('GET', '/me')).status, 401);
  const newPhone = device();
  assert.equal((await newPhone('POST', '/register', { code, memberId: maxId })).status, 200);
});

await step('Neuer QR-Code macht den alten ungültig, registrierte Geräte bleiben angemeldet', async () => {
  const fresh = (await admin('POST', '/admin/registration/rotate', {})).data.code;
  assert.notEqual(fresh, code);
  const anna = device();
  assert.equal((await anna('POST', '/register', { code, memberId: annaId })).status, 403);
  assert.equal((await anna('POST', '/register', { code: fresh, memberId: annaId })).status, 200);
  assert.equal((await admin('GET', '/me')).status, 200);
  code = fresh;
});

await step('Deaktivieren meldet das Gerät ab; Admin kann sich nicht selbst aussperren', async () => {
  const anna = device();
  await admin('DELETE', '/members/' + annaId + '/device');
  assert.equal((await anna('POST', '/register', { code, memberId: annaId })).status, 200);
  assert.equal((await admin('PATCH', '/members/' + annaId, { active: false })).status, 200);
  assert.equal((await anna('GET', '/me')).status, 401);
  assert.equal((await admin('PATCH', '/members/' + adminId, { role: 'member' })).status, 400);
  assert.equal((await admin('PATCH', '/members/' + adminId, { active: false })).status, 400);
  assert.equal((await admin('DELETE', '/members/' + adminId)).status, 400);
  assert.equal((await admin('DELETE', '/members/' + adminId + '/device')).status, 400);
});

await step('Abmelden entfernt das eigene Gerät', async () => {
  const tmp = device();
  await admin('PATCH', '/members/' + annaId, { active: true });
  assert.equal((await tmp('POST', '/register', { code, memberId: annaId })).status, 200);
  assert.equal((await tmp('POST', '/logout', {})).status, 200);
  assert.equal((await tmp('GET', '/me')).status, 401);
  assert.equal((await admin('GET', '/members')).data.find(m => m.id === annaId).device, null);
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
