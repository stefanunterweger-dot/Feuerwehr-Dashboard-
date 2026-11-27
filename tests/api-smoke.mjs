// Durchläuft die wichtigsten API-Abläufe gegen einen laufenden Server.
// Aufruf: npm run preview (in einem zweiten Terminal), dann
//         BASE=http://localhost:8788 SETUP_CODE=123456 node tests/api-smoke.mjs
// Achtung: erwartet eine LEERE lokale Datenbank (.wrangler/ vorher löschen).
import assert from 'node:assert/strict';

const BASE = process.env.BASE ?? 'http://localhost:8788';
const SETUP_CODE = process.env.SETUP_CODE ?? '123456';

function client() {
  let cookie = '';
  return async (method, path, body) => {
    const res = await fetch(BASE + '/api' + path, {
      method,
      headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const sc = res.headers.get('set-cookie');
    if (sc) cookie = sc.split(';')[0];
    const data = await res.json().catch(() => null);
    return { status: res.status, data };
  };
}

const step = (name, fn) => fn().then(() => console.log('✔', name));

const admin = client();
const anon = client();
let adminId, memberId;

await step('Status meldet Ersteinrichtung', async () => {
  const r = await anon('GET', '/status');
  assert.equal(r.data.setupRequired, true);
});

await step('Setup mit falschem Code wird abgelehnt', async () => {
  const r = await anon('POST', '/setup', { code: 'falsch', name: 'Test Admin', pin: '123456' });
  assert.equal(r.status, 403);
});

await step('Setup legt ersten Admin an', async () => {
  const r = await anon('POST', '/setup', { code: SETUP_CODE, name: 'Test Admin', rank: 'Kommandant', pin: '123456' });
  assert.equal(r.status, 200, JSON.stringify(r.data));
  const again = await anon('POST', '/setup', { code: SETUP_CODE, name: 'Zweiter', pin: '123456' });
  assert.equal(again.status, 409);
});

await step('Ohne Login kein Zugriff', async () => {
  assert.equal((await anon('GET', '/quiz/categories')).status, 401);
  assert.equal((await anon('GET', '/members')).status, 401);
});

await step('Admin-Login', async () => {
  const list = await anon('GET', '/login-members');
  adminId = list.data[0].id;
  assert.deepEqual(Object.keys(list.data[0]).sort(), ['id', 'name'], 'Login-Liste darf nur Namen zeigen');
  const r = await admin('POST', '/login', { memberId: adminId, pin: '123456', remember: true });
  assert.equal(r.status, 200);
  assert.equal(r.data.role, 'admin');
});

await step('Startdaten vorhanden (Quiz, Live-URL)', async () => {
  const cats = (await admin('GET', '/quiz/categories')).data;
  assert.equal(cats.length, 12);
  assert.ok((await admin('GET', '/settings')).data.liveUrl.startsWith('https://feuerwehr.einsatz.or.at'));
});

await step('Mitglied anlegen, Quiz einschränken', async () => {
  const r = await admin('POST', '/members', { name: 'Max Muster', rank: 'Maschinist', pin: '4321' });
  assert.equal(r.status, 200);
  memberId = r.data.id;
  const p = await admin('PATCH', '/members/' + memberId, { quizAccess: ['Funk'] });
  assert.equal(p.status, 200);
});

const member = client();
await step('Mitglied sieht nur freigegebene Kategorien, kein Admin-Bereich', async () => {
  assert.equal((await member('POST', '/login', { memberId, pin: '4321' })).status, 200);
  const cats = (await member('GET', '/quiz/categories')).data;
  assert.deepEqual(cats.map(c => c.name), ['Funk']);
  assert.equal((await member('GET', '/quiz/questions?category=ABC')).status, 403);
  assert.equal((await member('GET', '/members')).status, 403);
  assert.equal((await member('PUT', '/settings', { liveUrl: 'https://x.at' })).status, 403);
});

await step('Quiz-Ergebnis speichern und in Auswertung sehen', async () => {
  const qs = (await member('GET', '/quiz/questions?category=Funk')).data;
  assert.equal(qs.length, 20);
  assert.equal((await member('POST', '/quiz/results', { category: 'Funk', score: 15, total: 20 })).status, 200);
  const stats = (await admin('GET', '/quiz/stats')).data;
  assert.equal(stats.find(s => s.memberId === memberId).average, 75);
});

await step('Termine: Admin legt an, Mitglied sieht, darf aber nicht ändern', async () => {
  const start = Date.now() + 3 * 86400000;
  assert.equal((await admin('POST', '/events', { title: '', startsAt: start })).status, 400);
  assert.equal((await admin('POST', '/events', { title: 'X', startsAt: start, endsAt: start - 1 })).status, 400);
  const r = await admin('POST', '/events', { title: 'Monatsübung', category: 'Übung', startsAt: start, endsAt: start + 7200000, location: 'Gerätehaus' });
  assert.equal(r.status, 200);
  const list = (await member('GET', '/events')).data;
  assert.equal(list.length, 1);
  assert.equal(list[0].title, 'Monatsübung');
  assert.equal(list[0].createdBy, 'Test Admin');
  assert.equal((await member('POST', '/events', { title: 'Hack', startsAt: start })).status, 403);
  assert.equal((await member('DELETE', '/events/' + r.data.id)).status, 403);
  assert.equal((await admin('PUT', '/events/' + r.data.id, { title: 'Monatsübung Atemschutz', category: 'Übung', startsAt: start })).status, 200);
  assert.equal((await member('GET', '/events')).data[0].title, 'Monatsübung Atemschutz');
  // vergangener Termin nur mit past=1
  assert.equal((await admin('POST', '/events', { title: 'Alt', startsAt: Date.now() - 30 * 86400000 })).status, 200);
  assert.equal((await member('GET', '/events')).data.length, 1);
  assert.equal((await member('GET', '/events?past=1')).data.length, 2);
});

await step('Eigene PIN ändern', async () => {
  assert.equal((await member('POST', '/me/pin', { oldPin: '0000', newPin: '5555' })).status, 403);
  assert.equal((await member('POST', '/me/pin', { oldPin: '4321', newPin: '5555' })).status, 200);
});

await step('Sperre nach 5 Fehlversuchen', async () => {
  const attacker = client();
  for (let i = 0; i < 4; i++) assert.equal((await attacker('POST', '/login', { memberId, pin: '1111' })).status, 401);
  assert.equal((await attacker('POST', '/login', { memberId, pin: '1111' })).status, 429);
  // auch die richtige PIN hilft während der Sperre nicht
  assert.equal((await attacker('POST', '/login', { memberId, pin: '5555' })).status, 429);
});

await step('Admin setzt PIN zurück und hebt damit die Sperre auf', async () => {
  assert.equal((await admin('PATCH', '/members/' + memberId, { pin: '2468' })).status, 200);
  assert.equal((await member('GET', '/me')).status, 401, 'alte Sitzung muss beendet sein');
  assert.equal((await member('POST', '/login', { memberId, pin: '2468' })).status, 200);
});

await step('Admin kann sich nicht selbst aussperren', async () => {
  assert.equal((await admin('PATCH', '/members/' + adminId, { role: 'member' })).status, 400);
  assert.equal((await admin('DELETE', '/members/' + adminId)).status, 400);
});

await step('Abmelden beendet die Sitzung', async () => {
  assert.equal((await member('POST', '/logout')).status, 200);
  assert.equal((await member('GET', '/me')).status, 401);
});

await step('Mitglied löschen', async () => {
  assert.equal((await admin('DELETE', '/members/' + memberId)).status, 200);
  assert.equal((await admin('GET', '/members')).data.length, 1);
});

console.log('\nAlle API-Tests bestanden.');
