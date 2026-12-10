// Eingebaute Übungsliste (ab Phase 2). Liegt im Code statt in der Datenbank:
// kostet nichts, ist offline verfügbar und für beide gleich.
// Eigene Übungen (Tabelle exercises) können dieselben Felder haben.

export const MUSCLES = [
  'brust',
  'schultern',
  'bizeps',
  'trizeps',
  'unterarme',
  'bauch',
  'latissimus',
  'oberer_ruecken',
  'unterer_ruecken',
  'gesaess',
  'quadrizeps',
  'beinbeuger',
  'waden',
] as const;
export type Muscle = (typeof MUSCLES)[number];

export const MUSCLE_LABELS: Record<Muscle, string> = {
  brust: 'Brust',
  schultern: 'Schultern',
  bizeps: 'Bizeps',
  trizeps: 'Trizeps',
  unterarme: 'Unterarme',
  bauch: 'Bauch',
  latissimus: 'Latissimus',
  oberer_ruecken: 'Oberer Rücken',
  unterer_ruecken: 'Unterer Rücken',
  gesaess: 'Gesäß',
  quadrizeps: 'Quadrizeps',
  beinbeuger: 'Beinbeuger',
  waden: 'Waden',
};

export type Equipment = 'langhantel' | 'kurzhantel' | 'maschine' | 'kabel' | 'koerpergewicht' | 'kettlebell' | 'band' | 'sonstiges';
export const EQUIPMENT_LABELS: Record<Equipment, string> = {
  langhantel: 'Langhantel',
  kurzhantel: 'Kurzhanteln',
  maschine: 'Maschine',
  kabel: 'Kabelzug',
  koerpergewicht: 'Körpergewicht',
  kettlebell: 'Kettlebell',
  band: 'Widerstandsband',
  sonstiges: 'Sonstiges',
};

export type Pattern = 'druecken_h' | 'druecken_v' | 'ziehen_h' | 'ziehen_v' | 'kniebeuge' | 'hueftstreckung' | 'einbeinig' | 'isolation' | 'rumpf';
export const PATTERN_LABELS: Record<Pattern, string> = {
  druecken_h: 'Drücken (horizontal)',
  druecken_v: 'Drücken (vertikal)',
  ziehen_h: 'Ziehen (horizontal)',
  ziehen_v: 'Ziehen (vertikal)',
  kniebeuge: 'Kniebeuge',
  hueftstreckung: 'Hüftstreckung',
  einbeinig: 'Einbeinig',
  isolation: 'Isolation',
  rumpf: 'Rumpf',
};

export type Location = 'studio' | 'zuhause' | 'beide';
export const LOCATION_LABELS: Record<Location, string> = { studio: 'Studio', zuhause: 'Zuhause', beide: 'Beides' };

export type Level = 1 | 2 | 3; // 1 = Einsteiger, 3 = erfahren

export interface CatalogExercise {
  id: string;
  name: string;
  aliases?: string[];
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment;
  pattern: Pattern;
  location: Location;
  level: Level;
}

const ex = (
  id: string,
  name: string,
  primary: Muscle[],
  secondary: Muscle[],
  equipment: Equipment,
  pattern: Pattern,
  location: Location,
  level: Level,
  aliases: string[] = [],
): CatalogExercise => ({ id, name, primary, secondary, equipment, pattern, location, level, aliases });

export const CATALOG: CatalogExercise[] = [
  // Drücken horizontal
  ex('bankdruecken', 'Bankdrücken', ['brust'], ['trizeps', 'schultern'], 'langhantel', 'druecken_h', 'studio', 2, ['Bench Press', 'Bankdrücken Langhantel']),
  ex('kh-bankdruecken', 'Kurzhantel-Bankdrücken', ['brust'], ['trizeps', 'schultern'], 'kurzhantel', 'druecken_h', 'beide', 1, ['KH-Bankdrücken', 'Dumbbell Bench Press']),
  ex('schraegbank-kh', 'Schrägbankdrücken (Kurzhantel)', ['brust', 'schultern'], ['trizeps'], 'kurzhantel', 'druecken_h', 'beide', 1, ['Schrägbankdrücken', 'Incline Press']),
  ex('brustpresse', 'Brustpresse', ['brust'], ['trizeps', 'schultern'], 'maschine', 'druecken_h', 'studio', 1, ['Chest Press']),
  ex('liegestuetze', 'Liegestütze', ['brust'], ['trizeps', 'schultern', 'bauch'], 'koerpergewicht', 'druecken_h', 'beide', 1, ['Push-ups', 'Liegestütz']),
  ex('dips', 'Dips', ['brust', 'trizeps'], ['schultern'], 'koerpergewicht', 'druecken_h', 'studio', 2),
  ex('butterfly', 'Butterfly (Maschine)', ['brust'], ['schultern'], 'maschine', 'isolation', 'studio', 1, ['Butterfly', 'Pec Deck']),
  ex('kabel-crossover', 'Kabel-Crossover', ['brust'], ['schultern'], 'kabel', 'isolation', 'studio', 1, ['Cable Fly']),
  // Drücken vertikal
  ex('schulterdruecken-kh', 'Schulterdrücken (Kurzhantel)', ['schultern'], ['trizeps'], 'kurzhantel', 'druecken_v', 'beide', 1, ['Schulterdrücken', 'Shoulder Press']),
  ex('military-press', 'Military Press', ['schultern'], ['trizeps', 'bauch'], 'langhantel', 'druecken_v', 'studio', 2, ['Overhead Press', 'Schulterdrücken Langhantel']),
  ex('schulterpresse', 'Schulterpresse (Maschine)', ['schultern'], ['trizeps'], 'maschine', 'druecken_v', 'studio', 1),
  ex('pike-pushups', 'Pike-Liegestütze', ['schultern'], ['trizeps'], 'koerpergewicht', 'druecken_v', 'beide', 2, ['Pike Push-ups']),
  ex('seitheben', 'Seitheben', ['schultern'], [], 'kurzhantel', 'isolation', 'beide', 1, ['Lateral Raises', 'Seitheben Kurzhantel']),
  ex('seitheben-kabel', 'Seitheben am Kabel', ['schultern'], [], 'kabel', 'isolation', 'studio', 1),
  ex('face-pulls', 'Face Pulls', ['schultern', 'oberer_ruecken'], [], 'kabel', 'isolation', 'studio', 1, ['Facepulls']),
  ex('reverse-fly-band', 'Reverse Flys (Band)', ['schultern', 'oberer_ruecken'], [], 'band', 'isolation', 'zuhause', 1, ['Band Pull-Apart']),
  // Ziehen vertikal
  ex('klimmzuege', 'Klimmzüge', ['latissimus'], ['bizeps', 'oberer_ruecken', 'unterarme'], 'koerpergewicht', 'ziehen_v', 'beide', 3, ['Pull-ups', 'Klimmzug']),
  ex('latzug', 'Latzug', ['latissimus'], ['bizeps', 'oberer_ruecken'], 'kabel', 'ziehen_v', 'studio', 1, ['Lat Pulldown', 'Latziehen']),
  ex('band-latzug', 'Latzug mit Band', ['latissimus'], ['bizeps'], 'band', 'ziehen_v', 'zuhause', 1),
  // Ziehen horizontal
  ex('rudern-lh', 'Langhantelrudern', ['oberer_ruecken', 'latissimus'], ['bizeps', 'unterer_ruecken'], 'langhantel', 'ziehen_h', 'studio', 2, ['Barbell Row', 'Vorgebeugtes Rudern']),
  ex('rudern-kh', 'Einarmiges Kurzhantelrudern', ['latissimus', 'oberer_ruecken'], ['bizeps'], 'kurzhantel', 'ziehen_h', 'beide', 1, ['Kurzhantelrudern', 'Dumbbell Row']),
  ex('kabelrudern', 'Kabelrudern sitzend', ['oberer_ruecken', 'latissimus'], ['bizeps'], 'kabel', 'ziehen_h', 'studio', 1, ['Rudern am Kabel', 'Seated Row']),
  ex('rudermaschine', 'Rudern an der Maschine', ['oberer_ruecken', 'latissimus'], ['bizeps'], 'maschine', 'ziehen_h', 'studio', 1),
  ex('inverted-rows', 'Umgekehrtes Rudern', ['oberer_ruecken', 'latissimus'], ['bizeps'], 'koerpergewicht', 'ziehen_h', 'beide', 1, ['Inverted Rows', 'Australian Pull-ups']),
  ex('band-rudern', 'Rudern mit Band', ['oberer_ruecken', 'latissimus'], ['bizeps'], 'band', 'ziehen_h', 'zuhause', 1),
  // Beine – Kniebeuge
  ex('kniebeuge', 'Kniebeuge', ['quadrizeps', 'gesaess'], ['beinbeuger', 'unterer_ruecken', 'bauch'], 'langhantel', 'kniebeuge', 'studio', 2, ['Squat', 'Kniebeugen', 'Back Squat']),
  ex('goblet-squat', 'Goblet Squat', ['quadrizeps', 'gesaess'], ['bauch'], 'kurzhantel', 'kniebeuge', 'beide', 1),
  ex('beinpresse', 'Beinpresse', ['quadrizeps', 'gesaess'], ['beinbeuger'], 'maschine', 'kniebeuge', 'studio', 1, ['Leg Press']),
  ex('kniebeuge-kg', 'Kniebeuge ohne Gewicht', ['quadrizeps', 'gesaess'], [], 'koerpergewicht', 'kniebeuge', 'beide', 1, ['Air Squats']),
  ex('beinstrecker', 'Beinstrecker', ['quadrizeps'], [], 'maschine', 'isolation', 'studio', 1, ['Leg Extension']),
  // Beine – Hüfte
  ex('kreuzheben', 'Kreuzheben', ['gesaess', 'beinbeuger', 'unterer_ruecken'], ['oberer_ruecken', 'unterarme', 'quadrizeps'], 'langhantel', 'hueftstreckung', 'studio', 3, ['Deadlift']),
  ex('rumaenisch', 'Rumänisches Kreuzheben', ['beinbeuger', 'gesaess'], ['unterer_ruecken'], 'langhantel', 'hueftstreckung', 'studio', 2, ['RDL', 'Romanian Deadlift']),
  ex('rumaenisch-kh', 'Rumänisches Kreuzheben (Kurzhantel)', ['beinbeuger', 'gesaess'], ['unterer_ruecken'], 'kurzhantel', 'hueftstreckung', 'beide', 1, ['KH-RDL']),
  ex('hip-thrust', 'Hip Thrust', ['gesaess'], ['beinbeuger'], 'langhantel', 'hueftstreckung', 'studio', 1, ['Hip Thrusts']),
  ex('glute-bridge', 'Glute Bridge', ['gesaess'], ['beinbeuger'], 'koerpergewicht', 'hueftstreckung', 'beide', 1, ['Beckenheben']),
  ex('kettlebell-swing', 'Kettlebell Swing', ['gesaess', 'beinbeuger'], ['unterer_ruecken', 'schultern'], 'kettlebell', 'hueftstreckung', 'beide', 2, ['KB Swing']),
  ex('beinbeuger-maschine', 'Beinbeuger (Maschine)', ['beinbeuger'], [], 'maschine', 'isolation', 'studio', 1, ['Leg Curl', 'Beincurls']),
  // Beine – einbeinig
  ex('ausfallschritte', 'Ausfallschritte', ['quadrizeps', 'gesaess'], ['beinbeuger'], 'kurzhantel', 'einbeinig', 'beide', 1, ['Lunges', 'Ausfallschritt']),
  ex('bulgarian', 'Bulgarische Split Squats', ['quadrizeps', 'gesaess'], ['beinbeuger'], 'kurzhantel', 'einbeinig', 'beide', 2, ['Bulgarian Split Squat']),
  ex('step-ups', 'Step-ups', ['quadrizeps', 'gesaess'], [], 'kurzhantel', 'einbeinig', 'beide', 1),
  ex('wadenheben', 'Wadenheben', ['waden'], [], 'maschine', 'isolation', 'beide', 1, ['Calf Raises']),
  ex('abduktoren', 'Abduktorenmaschine', ['gesaess'], [], 'maschine', 'isolation', 'studio', 1, ['Abduktoren']),
  // Arme
  ex('bizepscurls', 'Bizepscurls (Kurzhantel)', ['bizeps'], ['unterarme'], 'kurzhantel', 'isolation', 'beide', 1, ['Bizepscurls', 'Curls']),
  ex('sz-curls', 'SZ-Curls', ['bizeps'], ['unterarme'], 'langhantel', 'isolation', 'studio', 1),
  ex('hammercurls', 'Hammercurls', ['bizeps', 'unterarme'], [], 'kurzhantel', 'isolation', 'beide', 1),
  ex('kabelcurls', 'Bizepscurls am Kabel', ['bizeps'], [], 'kabel', 'isolation', 'studio', 1),
  ex('trizepsdruecken', 'Trizepsdrücken am Kabel', ['trizeps'], [], 'kabel', 'isolation', 'studio', 1, ['Pushdowns', 'Trizeps Pushdown']),
  ex('french-press', 'French Press', ['trizeps'], [], 'kurzhantel', 'isolation', 'beide', 1, ['Stirndrücken', 'Skull Crushers']),
  ex('trizeps-overhead', 'Trizeps über Kopf', ['trizeps'], [], 'kurzhantel', 'isolation', 'beide', 1, ['Overhead Extension']),
  ex('band-curls', 'Bizepscurls mit Band', ['bizeps'], [], 'band', 'isolation', 'zuhause', 1),
  // Rumpf
  ex('plank', 'Unterarmstütz', ['bauch'], ['schultern'], 'koerpergewicht', 'rumpf', 'beide', 1, ['Plank']),
  ex('crunches', 'Crunches', ['bauch'], [], 'koerpergewicht', 'rumpf', 'beide', 1),
  ex('beinheben', 'Hängendes Beinheben', ['bauch'], ['unterarme'], 'koerpergewicht', 'rumpf', 'studio', 2, ['Leg Raises']),
  ex('kabel-crunch', 'Kabel-Crunch', ['bauch'], [], 'kabel', 'rumpf', 'studio', 1),
  ex('dead-bug', 'Dead Bug', ['bauch'], [], 'koerpergewicht', 'rumpf', 'beide', 1),
  ex('rueckenstrecker', 'Rückenstrecker', ['unterer_ruecken'], ['gesaess', 'beinbeuger'], 'koerpergewicht', 'hueftstreckung', 'beide', 1, ['Hyperextensions']),
];

export const normalizeName = (s: string) =>
  s
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

const byName = new Map<string, CatalogExercise>();
for (const e of CATALOG) {
  byName.set(normalizeName(e.name), e);
  for (const a of e.aliases ?? []) byName.set(normalizeName(a), e);
}

/** Übung anhand des (frei eingegebenen) Namens finden. */
export const findCatalog = (name: string): CatalogExercise | undefined => byName.get(normalizeName(name));

/** Eigene Übung aus der Datenbank (ab Migration 006 mit Muskelgruppen) */
export interface CustomExerciseMeta {
  name: string;
  primary_muscles?: string[] | null;
  secondary_muscles?: string[] | null;
  equipment?: string | null;
  pattern?: string | null;
}

export interface ExerciseMeta {
  name: string;
  primary: Muscle[];
  secondary: Muscle[];
  equipment: Equipment | null;
  pattern: Pattern | null;
}

const isMuscle = (m: string): m is Muscle => (MUSCLES as readonly string[]).includes(m);

/**
 * Metadaten zu einem Übungsnamen. Eigene Übungen mit gesetzten Muskelgruppen
 * haben Vorrang, sonst die eingebaute Liste. Unbekannt → null.
 */
export function exerciseMeta(name: string, custom: CustomExerciseMeta[] = []): ExerciseMeta | null {
  const key = normalizeName(name);
  const own = custom.find((c) => normalizeName(c.name) === key);
  if (own && (own.primary_muscles?.length ?? 0) > 0) {
    return {
      name: own.name,
      primary: (own.primary_muscles ?? []).filter(isMuscle),
      secondary: (own.secondary_muscles ?? []).filter(isMuscle),
      equipment: (own.equipment as Equipment) ?? null,
      pattern: (own.pattern as Pattern) ?? null,
    };
  }
  const c = byName.get(key);
  return c ? { name: c.name, primary: c.primary, secondary: c.secondary, equipment: c.equipment, pattern: c.pattern } : null;
}

/**
 * Alternativen: gleiches Bewegungsmuster und mindestens ein gemeinsamer
 * Hauptmuskel; sortiert nach Überschneidung. Optional nach Ort gefiltert.
 */
export function alternatives(name: string, opts: { location?: 'studio' | 'zuhause'; custom?: CustomExerciseMeta[] } = {}): CatalogExercise[] {
  const meta = exerciseMeta(name, opts.custom);
  if (!meta) return [];
  const self = normalizeName(name);
  return CATALOG.filter((c) => normalizeName(c.name) !== self && !(c.aliases ?? []).some((a) => normalizeName(a) === self))
    .filter((c) => !opts.location || c.location === 'beide' || c.location === opts.location)
    .map((c) => {
      const shared = c.primary.filter((m) => meta.primary.includes(m)).length;
      const samePattern = meta.pattern !== null && c.pattern === meta.pattern;
      return { c, score: shared * 2 + (samePattern ? 3 : 0) };
    })
    .filter((x) => x.score >= 4 || (x.score >= 2 && meta.pattern === 'isolation'))
    .sort((a, b) => b.score - a.score || a.c.level - b.c.level || a.c.name.localeCompare(b.c.name))
    .map((x) => x.c);
}

/** Gewichtssprung für die Progression je nach Equipment (kg). */
export function weightStep(equipment: Equipment | null, isolation: boolean): number {
  switch (equipment) {
    case 'langhantel':
      return isolation ? 1.25 : 2.5;
    case 'kurzhantel':
      return isolation ? 1 : 2;
    case 'kettlebell':
      return 4;
    case 'maschine':
    case 'kabel':
      return isolation ? 2.5 : 5;
    default:
      return 2.5;
  }
}
