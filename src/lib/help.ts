// Kurze Erklärungen für Fachbegriffe (Info-Knopf „i“ und Profil → Hilfe)
// und die einmaligen Hinweise beim ersten Öffnen.

export type HelpTopic = 'rpe' | 'overload' | 'einrm' | 'streak' | 'gemeinsamer-streak' | 'wochenwertung' | 'duell';

export const HELP: Record<HelpTopic, { title: string; text: string }> = {
  rpe: {
    title: 'RPE und RIR',
    text:
      'RPE (Anstrengung von 1 bis 10) sagt, wie schwer sich ein Satz angefühlt hat. RIR („Wiederholungen im Tank“) ist dasselbe von der anderen Seite: RPE 8 heißt, du hättest noch etwa zwei Wiederholungen geschafft. Beides ist freiwillig.',
  },
  overload: {
    title: 'Progressive Overload',
    text:
      'Damit du stärker wirst, steigert sich die Belastung mit der Zeit. Schaffst du in allen Sätzen das obere Ende deines Wiederholungsbereichs, schlägt FitDuo beim nächsten Mal etwas mehr Gewicht vor. Sonst bleibt es beim gleichen Gewicht, und du versuchst eine Wiederholung mehr.',
  },
  einrm: {
    title: 'Geschätztes Maximalgewicht (1RM)',
    text:
      'Das Gewicht, das du ungefähr einmal schaffen würdest – geschätzt aus Gewicht und Wiederholungen deiner Sätze. Es dient nur zum Vergleich über die Zeit; du musst es nie wirklich testen.',
  },
  streak: {
    title: 'Streak einer Gewohnheit',
    text:
      'Die Flamme zählt, wie oft du eine Gewohnheit hintereinander an ihren geplanten Tagen erledigt hast. Den gestrigen Tag kannst du noch nachtragen. Tage, die nicht geplant sind, unterbrechen nichts.',
  },
  'gemeinsamer-streak': {
    title: 'Gemeinsamer Streak',
    text:
      'Jede Person legt bis zu drei eigene Tagesanforderungen fest, etwa ein Schrittziel oder die Morgenroutine. Der gemeinsame Streak wächst an Tagen, an denen ihr beide alle eure Anforderungen erfüllt.',
  },
  wochenwertung: {
    title: 'Wochenwertung',
    text:
      'Jede Woche (Montag bis Sonntag) gewinnt, wer mehr Trainings, Minuten oder Kilometer gesammelt hat – je nach gewählter Wertung. Für Duelle mit eigenen Zielen nutzt ihr „Ziele → Challenges & Duelle“.',
  },
  duell: {
    title: 'Punkte im Duell',
    text:
      'Im Duell zählt, wie viel Prozent des eigenen Ziels jede Person erreicht (höchstens 100\u00a0%), nicht der absolute Wert. So ist es fair, auch wenn ihr unterschiedlich fit seid. Wer am Ende den höheren Anteil hat, gewinnt.',
  },
};

/** Einmalige Hinweise (Coach Marks), höchstens fünf */
export type HintId = 'schnell' | 'ringe' | 'bereiche' | 'workout' | 'wir';

export const HINTS: Record<HintId, string> = {
  schnell: 'Mit „+“ unten rechts trägst du Wasser, Gewicht, Aktivitäten und mehr von überall aus ein.',
  ringe: 'Tippe neben einem Ziel auf „+“, um direkt etwas einzutragen. Erledigtes rutscht nach unten.',
  bereiche: 'Oben wechselst du zwischen den Bereichen eines Tabs. FitDuo merkt sich, wo du warst.',
  workout: 'Tippe auf „Workout starten“. Im Training hakst du jeden Satz mit einem Tipp ab – Gewicht und Wiederholungen sind schon vorausgefüllt.',
  wir: 'Hier seht ihr, was beim anderen los war. Tippe auf ein Emoji, um zu reagieren.',
};

const hintKey = (id: HintId) => `fitduo-hinweis-${id}`;

export function hintSeen(id: HintId): boolean {
  try {
    return localStorage.getItem(hintKey(id)) === '1';
  } catch {
    return true; // ohne Speicher lieber nicht nerven
  }
}

export function markHint(id: HintId) {
  try {
    localStorage.setItem(hintKey(id), '1');
  } catch {
    /* egal */
  }
}

/** Profil → Hilfe → „Hinweise wieder anzeigen“ */
export function resetHints() {
  try {
    for (const id of Object.keys(HINTS)) localStorage.removeItem(hintKey(id as HintId));
  } catch {
    /* egal */
  }
}
