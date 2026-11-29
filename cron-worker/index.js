// Wecker für die FF-Sirnitz-App (eigener kleiner Cloudflare Worker, Gratis-Tarif):
// ruft mehrmals täglich /api/cron/run auf → Termin-Erinnerungen werden pünktlich verschickt, auch wenn gerade
// niemand die App öffnet. Einrichtung: docs/BENACHRICHTIGUNGEN.md
export default {
  async scheduled(_event, env) {
    for (let i = 0; i < 10; i++) {
      const res = await fetch(`${env.APP_URL}/api/cron/run`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-cron-key': env.CRON_KEY }, body: '{}' });
      if (!res.ok) {
        console.log('Wecker: Fehler', res.status, await res.text());
        return;
      }
      const { sent, remaining } = await res.json();
      console.log(`Wecker: ${sent} gesendet, ${remaining} offen`);
      if (!remaining) return;
    }
  },
};
