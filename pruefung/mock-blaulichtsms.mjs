// Nachbildung der BlaulichtSMS-Dashboard-Schnittstelle (nach github.com/blaulichtSMS/docs, dashboard_api_v1)
// zum lokalen Testen der Einsatz-Anzeige – ganz ohne echten Zugang.
//
//   node pruefung/mock-blaulichtsms.mjs            (lauscht auf Port 8899)
//   npm run build && npx wrangler pages dev dist --d1 DB --port 8788 \
//     --binding BLAULICHTSMS_API=http://localhost:8899/blaulicht \
//     --binding BLAULICHTSMS_CUSTOMER_ID=123456 --binding BLAULICHTSMS_USERNAME=app --binding BLAULICHTSMS_PASSWORD=geheim
//
// Jede 3. Abfrage meldet "Sitzung abgelaufen" (401), damit das automatische Neu-Anmelden mitgetestet wird.
import { createServer } from 'node:http';

const PORT = Number(process.env.PORT ?? 8899);
let session = '';
let calls = 0;
const minutesAgo = m => new Date(Date.now() - m * 60_000).toISOString();

const fn = (functionId, name, shortForm, order, bg) =>
  ({ functionId, name, order, shortForm, backgroundHexColorCode: bg, foregroundHexColorCode: '#FFFFFF' });
const AS = fn('F1', 'Atemschutzgeräteträger', 'AS', 1, '#C62828');
const MA = fn('F2', 'Maschinist', 'MA', 2, '#1565C0');
const GK = fn('F3', 'Gruppenkommandant', 'GK', 3, '#2E7D32');

function dashboard() {
  return {
    customerId: '123456',
    customerName: 'FF Sirnitz (Test)',
    username: 'app',
    integrations: [],
    alarms: [
      {
        alarmId: 'a-current',
        alarmGroups: [{ groupId: 'G1', groupName: 'Gesamte Feuerwehr' }],
        alarmDate: minutesAgo(7),
        endDate: new Date(Date.now() + 53 * 60_000).toISOString(),
        authorName: 'LAWZ Kärnten',
        alarmText: 'T1 VU mit eingeklemmter Person\nB93 Höhe km 12, LKW mit Warntafel 33/1203 (UN 1203) beteiligt',
        needsAcknowledgement: true,
        usersAlertedCount: 6,
        geolocation: { coordinates: { lat: 46.8392, lon: 14.0811 }, positionSetByAuthor: true, radius: null, distance: null, address: 'B93, 9571 Sirnitz' },
        recipients: [
          { id: 'R1', name: 'Anna Berger', msisdn: '+436641111111', participation: 'yes', participationMessage: 'in 5 Minuten da', functions: [GK, AS] },
          { id: 'R2', name: 'Lukas Huber', msisdn: '+436642222222', participation: 'yes', participationMessage: null, functions: [MA] },
          { id: 'R3', name: 'Maria Koller', msisdn: '+436643333333', participation: 'yes', participationMessage: null, functions: [AS] },
          { id: 'R4', name: 'Thomas Wieser', msisdn: '+436644444444', participation: 'no', participationMessage: 'auf Urlaub', functions: [] },
          { id: 'R5', name: 'Max Mustermann', msisdn: '+436645555555', participation: 'pending', participationMessage: null, functions: [AS, MA] },
          { id: 'R6', name: 'Eva Gruber', msisdn: '+436646666666', participation: 'uknown', participationMessage: null, functions: [] },
        ],
        audioUrl: null,
      },
    ],
    infos: [],
  };
}

createServer((req, res) => {
  const send = (status, body) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(body)); };
  let raw = '';
  req.on('data', c => (raw += c));
  req.on('end', () => {
    if (req.method === 'POST' && req.url === '/blaulicht/api/alarm/v1/dashboard/login') {
      const b = JSON.parse(raw || '{}');
      if (b.customerId === '123456' && b.username === 'app' && b.password === 'geheim') {
        session = 'sess-' + Math.random().toString(36).slice(2);
        return send(200, { success: true, sessionId: session, error: null });
      }
      return send(200, { success: false, sessionId: null, error: 'INVALID_CREDENTIALS' });
    }
    const m = req.url?.match(/^\/blaulicht\/api\/alarm\/v1\/dashboard\/(.+)$/);
    if (req.method === 'GET' && m) {
      calls++;
      if (m[1] !== session || calls % 3 === 0) { session = calls % 3 === 0 ? '' : session; return send(401, {}); }
      return send(200, dashboard());
    }
    send(404, {});
  });
}).listen(PORT, () => console.log(`BlaulichtSMS-Nachbildung auf http://localhost:${PORT}/blaulicht`));
