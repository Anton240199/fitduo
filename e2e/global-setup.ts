// Legt die zwei Testnutzer im Testprojekt an (falls noch nicht vorhanden)
// und setzt Name + abgeschlossenes Onboarding. Läuft vor allen E2E-Tests.

const url = process.env.VITE_SUPABASE_URL ?? '';
const key = process.env.VITE_SUPABASE_ANON_KEY ?? '';

export interface TestUser {
  email: string;
  password: string;
  name: string;
}

export const users = (): { a: TestUser; b: TestUser } => ({
  a: { email: process.env.E2E_USER_A ?? '', password: process.env.E2E_PASS_A ?? '', name: 'Alex' },
  b: { email: process.env.E2E_USER_B ?? '', password: process.env.E2E_PASS_B ?? '', name: 'Sam' },
});

async function auth(path: string, body: unknown) {
  const res = await fetch(`${url}/auth/v1/${path}`, {
    method: 'POST',
    headers: { apikey: key, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  return { ok: res.ok, status: res.status, data: (await res.json().catch(() => ({}))) as { access_token?: string; user?: { id: string }; id?: string } };
}

/** Meldet an (legt bei Bedarf an) und liefert Token + ID */
export async function session(u: TestUser): Promise<{ token: string; id: string }> {
  let r = await auth('token?grant_type=password', { email: u.email, password: u.password });
  if (!r.ok) {
    const s = await auth('signup', { email: u.email, password: u.password, data: { name: u.name } });
    if (!s.ok) throw new Error(`Testnutzer ${u.email} konnte nicht angelegt werden (${s.status})`);
    r = await auth('token?grant_type=password', { email: u.email, password: u.password });
  }
  if (!r.ok || !r.data.access_token || !r.data.user) throw new Error(`Anmeldung ${u.email} fehlgeschlagen (${r.status}) – ist „Confirm email“ im Testprojekt aus?`);
  return { token: r.data.access_token, id: r.data.user.id };
}

export async function rest(token: string, path: string, init: RequestInit = {}) {
  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers: { apikey: key, Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers ?? {}) },
  });
  const text = await res.text();
  if (!res.ok) throw new Error(`${path}: ${res.status} ${text.slice(0, 200)}`);
  return text ? JSON.parse(text) : null;
}

/** Felder der Einrichtung (Migration 013) auf "nicht gesetzt" */
export const SETUP_RESET = {
  setup_state: {},
  goal: null,
  calorie_goal: null,
  carb_goal: null,
  fat_goal: null,
  birth_year: null,
  sex: null,
  height_cm: null,
  fitness_level: null,
  training_days_per_week: null,
  training_weekdays: null,
  training_place: null,
  equipment: null,
  rest_seconds_default: null,
  weight_step: null,
  rep_min_default: null,
  rep_max_default: null,
  water_quick: null,
  water_glass_ml: null,
  target_weight: null,
  target_date: null,
};

export default async function globalSetup() {
  if (!url.includes('supabase.co') || !key) throw new Error('VITE_SUPABASE_URL/VITE_SUPABASE_ANON_KEY des Testprojekts fehlen in .env.e2e.local');
  if (url.includes('hgkcconpbhdjrihagkaz')) throw new Error('E2E darf nicht gegen das echte Projekt laufen');
  for (const u of Object.values(users())) {
    if (!u.email || !u.password) throw new Error('E2E_USER_*/E2E_PASS_* fehlen in .env.e2e.local');
    const s = await session(u);
    // Frischer Stand: eigene Testdaten der letzten Läufe entfernen (nur im Testprojekt)
    // Gewohnheiten sind absichtlich nicht löschbar (nur archivieren, Verlauf bleibt)
    await rest(s.token, `habits?user_id=eq.${s.id}&archived=eq.false`, { method: 'PATCH', body: JSON.stringify({ archived: true }) });
    for (const t of ['body_measurements', 'water_logs', 'activities', 'workouts', 'meal_plan', 'shopping_items', 'notifications']) {
      await rest(s.token, `${t}?user_id=eq.${s.id}`, { method: 'DELETE' }).catch((e) => console.warn('Aufräumen', t, String(e).slice(0, 160)));
    }
    // Supplements und Routinen lassen sich nur archivieren
    for (const t of ['supplements', 'routines']) {
      await rest(s.token, `${t}?user_id=eq.${s.id}&archived=eq.false`, { method: 'PATCH', body: JSON.stringify({ archived: true }) }).catch((e) => console.warn('Aufräumen', t, String(e).slice(0, 160)));
    }
    await rest(s.token, `challenges?user_id=eq.${s.id}&status=in.(offen,aktiv)`, { method: 'PATCH', body: JSON.stringify({ status: 'abgebrochen' }) }).catch(() => undefined);
    await rest(s.token, `profiles?id=eq.${s.id}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: u.name, onboarding_done: true, water_goal_ml: 2000, steps_goal: 8000, protein_goal: null, dashboard_layout: null, ...SETUP_RESET }),
    });
  }
}
