// Beispieldaten für Screenshots und Tap-Messung (nur im Testprojekt).
// global-setup räumt vor jedem Lauf auf; Pläne werden nicht gelöscht und
// deshalb nur angelegt, wenn es noch keinen gibt.
import { rest, session, users } from './global-setup';

const berlin = (offset = 0) => {
  const d = new Date(Date.now() + offset * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Berlin' }).format(d);
};
const ALL = [1, 2, 3, 4, 5, 6, 7];

export async function seedDemo() {
  const a = await session(users().a);
  const b = await session(users().b);
  const post = (s: { token: string }, path: string, body: unknown) => rest(s.token, path, { method: 'POST', body: JSON.stringify(body) });

  // Schon angelegt in diesem Lauf (global-setup archiviert zu Beginn)? Dann nichts doppelt
  const existing = await rest(a.token, `habits?user_id=eq.${a.id}&archived=is.false&name=eq.${encodeURIComponent('Morgens dehnen')}&select=id`);
  if (existing.length) return;

  // Gewohnheiten (eine geteilt, damit „Wir“ etwas zeigt)
  const habits = await post(a, 'habits', [
    { user_id: a.id, name: 'Morgens dehnen', emoji: '🧘', type: 'do', schedule: { kind: 'days', days: ALL }, start_date: berlin(-10), shared_with_partner: true },
    { user_id: a.id, name: 'Kein Handy nach 22 Uhr', emoji: '📵', type: 'do', schedule: { kind: 'days', days: ALL }, start_date: berlin(-10), shared_with_partner: false },
  ]);
  // Abhaken erlaubt die Datenbank nur für heute und gestern
  await post(a, 'habit_logs', [{ habit_id: habits[0].id, user_id: a.id, date: berlin(-1), done: true }]);
  await post(b, 'habits', [{ user_id: b.id, name: 'Zehn Seiten lesen', emoji: '📖', type: 'do', schedule: { kind: 'days', days: ALL }, start_date: berlin(-5), shared_with_partner: true }]);

  // Aktivitäten beider
  await post(a, 'activities', [
    { user_id: a.id, type: 'Joggen', activity_date: berlin(-1), duration_min: 32, distance_km: 5.2 },
    { user_id: a.id, type: 'Pilates', activity_date: berlin(-3), duration_min: 45, distance_km: null },
  ]);
  await post(b, 'activities', [
    { user_id: b.id, type: 'Spaziergang', activity_date: berlin(0), duration_min: 40, distance_km: 3.5 },
    { user_id: b.id, type: 'Radfahren', activity_date: berlin(-2), duration_min: 60, distance_km: 18 },
  ]);

  // Gewicht, Supplement, Wasser
  await post(a, 'body_measurements', [
    { user_id: a.id, measured_on: berlin(-14), weight: 78.2 },
    { user_id: a.id, measured_on: berlin(-7), weight: 77.6 },
  ]);
  await post(a, 'supplements', [{ user_id: a.id, name: 'Magnesium', dosage: '300 mg', times: ['Abends'], days: ALL, start_date: berlin(-3) }]);
  await post(a, 'water_logs', [{ user_id: a.id, date: berlin(0), amount_ml: 500 }]);

  // Ein Trainingsplan
  const plans = await rest(a.token, `plans?user_id=eq.${a.id}&select=id`);
  if (!plans.length) {
    const [p] = await post(a, 'plans', [{ user_id: a.id, name: 'Ganzkörper A' }]);
    await post(a, 'plan_exercises', [
      { plan_id: p.id, user_id: a.id, name: 'Kniebeuge', sets: 3, reps: 10, position: 0, rest_seconds: 90 },
      { plan_id: p.id, user_id: a.id, name: 'Bankdrücken', sets: 3, reps: 10, position: 1, rest_seconds: 90 },
      { plan_id: p.id, user_id: a.id, name: 'Rudern am Kabel', sets: 3, reps: 12, position: 2, rest_seconds: 60 },
    ]);
  }
}
