/**
 * Animierte Übungs-Skizzen (eigene Zeichnungen, keine fremden Bilder).
 *
 * Jede Übung hat zwei Stellungen (Start a, Ende b). Eine Strichfigur wird
 * aus Gelenkwinkeln berechnet; Hände und Füße können per „IK“ an einem
 * Punkt festgehalten werden (z. B. Füße am Boden, Hände an der Stange),
 * damit sie beim Bewegen nicht wandern. Alles ist reine Rechnung – die
 * Darstellung macht components/training/ExerciseDemo.tsx.
 *
 * Koordinaten: viewBox 0 0 200 160, Boden bei y = 150, die Figur schaut
 * nach rechts. Winkel in Grad: 0 = nach oben, 90 = nach vorn (rechts),
 * 180 = nach unten, -90 = nach hinten.
 */

export type Pt = [number, number];

/** a: absolute Winkel, r: relativ zum Oberkörper, to: Zielpunkt (IK) */
export type Limb =
  | { a: [number, number] }
  | { r: [number, number] }
  | { to: Pt; rel?: 'shoulder' | 'hip'; bend?: 1 | -1 };

export interface Pose {
  hip: Pt;
  torso: number;
  head?: number;
  arm: Limb;
  leg: Limb;
  arm2?: Limb;
  leg2?: Limb;
  foot?: number;
  foot2?: number;
}

export type JointName = 'hip' | 'shoulder' | 'head' | 'elbow' | 'hand' | 'knee' | 'ankle' | 'toe' | 'elbow2' | 'hand2' | 'knee2' | 'ankle2' | 'toe2';
type Anchor = JointName | Pt;

export type Prop =
  | { k: 'plate'; at: JointName; r?: number; dx?: number; dy?: number } // Langhantel von der Seite
  | { k: 'db'; at: JointName; v?: boolean } // Kurzhantel
  | { k: 'kb'; at: JointName } // Kettlebell
  | { k: 'grip'; at: JointName } // Griff an Maschine/Kabel
  | { k: 'bar'; at: JointName; w?: number } // Stange quer (Latzug)
  | { k: 'cable'; from: Pt; at: JointName } // Kabelzug mit Rolle
  | { k: 'band'; from: Anchor; at: JointName } // Widerstandsband
  | { k: 'pad'; at: JointName; dx?: number; dy?: number; r?: number } // Polster
  | { k: 'platform'; at: JointName; ang: number; len?: number; off?: number } // Fußplatte
  | { k: 'rect'; x: number; y: number; w: number; h: number } // Bank, Kiste, Sitz
  | { k: 'line'; p: [Pt, Pt]; w?: number }; // Gestell

export interface Demo {
  view?: 'side' | 'front';
  a: Pose;
  b: Pose;
  props?: Prop[];
  floor?: boolean;
  /** Dauer eines Durchgangs in ms */
  ms?: number;
  /** Bild nach oben erweitern (negativ), z. B. für Drücken über Kopf */
  top?: number;
  tips: [string, string, string];
}

export const VIEW_W = 200;
export const VIEW_H = 160;
export const FLOOR = 150;

const LEN = { torso: 40, head: 13, upper: 24, fore: 22, thigh: 32, shin: 32, foot: 11 };

const rad = (d: number) => (d * Math.PI) / 180;
export const dir = (deg: number): Pt => [Math.sin(rad(deg)), -Math.cos(rad(deg))];
const add = (p: Pt, v: Pt, s = 1): Pt => [p[0] + v[0] * s, p[1] + v[1] * s];
const angleOf = (from: Pt, to: Pt) => (Math.atan2(to[0] - from[0], -(to[1] - from[1])) * 180) / Math.PI;
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const lerpPt = (a: Pt, b: Pt, t: number): Pt => [lerp(a[0], b[0], t), lerp(a[1], b[1], t)];
const lerpAng = (a: number, b: number, t: number) => {
  let d = ((b - a) % 360 + 540) % 360 - 180;
  if (Math.abs(d) < 1e-9) d = 0;
  return a + d * t;
};

/** Zwei-Glieder-IK: mittleres Gelenk und Endpunkt; bend wählt die Seite. */
export function solveIK(s: Pt, target: Pt, l1: number, l2: number, bend: 1 | -1): [Pt, Pt] {
  const dx = target[0] - s[0];
  const dy = target[1] - s[1];
  const raw = Math.hypot(dx, dy) || 0.0001;
  const d = Math.min(Math.max(raw, Math.abs(l1 - l2) + 0.01), l1 + l2 - 0.01);
  const u: Pt = [dx / raw, dy / raw];
  const cosA = (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d);
  const alpha = Math.acos(Math.min(1, Math.max(-1, cosA))) * bend;
  // Drehung im Bildschirm-Koordinatensystem (y nach unten): +alpha = im Uhrzeigersinn
  const mid: Pt = [s[0] + (u[0] * Math.cos(alpha) - u[1] * Math.sin(alpha)) * l1, s[1] + (u[0] * Math.sin(alpha) + u[1] * Math.cos(alpha)) * l1];
  const end: Pt = add(s, u, d);
  return [mid, end];
}

export interface Figure {
  view: 'side' | 'front';
  hip: Pt;
  shoulder: Pt;
  head: Pt;
  /** Vorderansicht: Schulter- und Hüftpunkte links/rechts */
  shoulderL?: Pt;
  shoulderR?: Pt;
  hipL?: Pt;
  hipR?: Pt;
  arm: [Pt, Pt]; // Ellbogen, Hand
  leg: [Pt, Pt, Pt]; // Knie, Knöchel, Zehen
  arm2?: [Pt, Pt];
  leg2?: [Pt, Pt, Pt];
}

type Ang = [number, number];

/** Winkel eines Glieds in einer Stellung (für die Überblendung). */
function limbAngles(limb: Limb, start: Pt, torso: number, l1: number, l2: number, refs: { shoulder: Pt; hip: Pt }, defBend: 1 | -1): Ang {
  if ('a' in limb) return limb.a;
  if ('r' in limb) return [torso + limb.r[0], torso + limb.r[1]];
  const target = limb.rel ? add(refs[limb.rel], limb.to) : limb.to;
  const [mid, end] = solveIK(start, target, l1, l2, limb.bend ?? defBend);
  return [angleOf(start, mid), angleOf(mid, end)];
}

function limbTarget(limb: Limb, refs: { shoulder: Pt; hip: Pt }): Pt | null {
  if (!('to' in limb)) return null;
  return limb.rel ? add(refs[limb.rel], limb.to) : limb.to;
}

const ARM_BEND = 1 as const;
const LEG_BEND = -1 as const;

function chain(start: Pt, ang: Ang, l1: number, l2: number): [Pt, Pt] {
  const mid = add(start, dir(ang[0]), l1);
  return [mid, add(mid, dir(ang[1]), l2)];
}

/** Figur zur Zeit t (0 = Start, 1 = Ende) berechnen. */
export function figureAt(demo: Demo, t: number): Figure {
  const { a, b } = demo;
  const hip = lerpPt(a.hip, b.hip, t);
  const torso = lerpAng(a.torso, b.torso, t);
  const shoulder = add(hip, dir(torso), LEN.torso);
  const head = add(shoulder, dir(torso + lerp(a.head ?? 0, b.head ?? 0, t)), LEN.head);

  if (demo.view === 'front') {
    const center = shoulder;
    const shoulderR: Pt = [center[0] + 12, center[1] + 2];
    const shoulderL: Pt = [center[0] - 12, center[1] + 2];
    const hipR: Pt = [hip[0] + 7, hip[1]];
    const hipL: Pt = [hip[0] - 7, hip[1]];
    const angA = (l: Limb): Ang => ('a' in l ? l.a : [180, 180]);
    const arm = [lerpAng(angA(a.arm)[0], angA(b.arm)[0], t), lerpAng(angA(a.arm)[1], angA(b.arm)[1], t)] as Ang;
    const leg = [lerpAng(angA(a.leg)[0], angA(b.leg)[0], t), lerpAng(angA(a.leg)[1], angA(b.leg)[1], t)] as Ang;
    const armR = chain(shoulderR, arm, LEN.upper, LEN.fore);
    const armL = chain(shoulderL, [-arm[0], -arm[1]], LEN.upper, LEN.fore);
    const legR = chain(hipR, leg, LEN.thigh, LEN.shin);
    const legL = chain(hipL, [-leg[0], -leg[1]], LEN.thigh, LEN.shin);
    const toe = (k: [Pt, Pt], s: number): Pt => add(k[1], [s * 0.6, 0.8], 7);
    return {
      view: 'front',
      hip,
      shoulder,
      head: [shoulder[0], shoulder[1] - LEN.head],
      shoulderL,
      shoulderR,
      hipL,
      hipR,
      arm: armR,
      leg: [legR[0], legR[1], toe(legR, 1)],
      arm2: armL,
      leg2: [legL[0], legL[1], toe(legL, -1)],
    };
  }

  // Seitenansicht
  const refsA = { shoulder: add(a.hip, dir(a.torso), LEN.torso), hip: a.hip };
  const refsB = { shoulder: add(b.hip, dir(b.torso), LEN.torso), hip: b.hip };
  const refs = { shoulder, hip };

  const limb = (la: Limb, lb: Limb, start: Pt, l1: number, l2: number, defBend: 1 | -1): [Pt, Pt] => {
    const ta = limbTarget(la, refsA);
    const tb = limbTarget(lb, refsB);
    if (ta && tb && 'to' in la && 'to' in lb && (la.rel ?? '') === (lb.rel ?? '')) {
      // Zielpunkt überblenden: Hände/Füße bleiben dort, wo sie hingehören
      const relNow = la.rel ? refs[la.rel] : null;
      const target = relNow ? add(relNow, lerpPt(la.to, lb.to, t)) : lerpPt(ta, tb, t);
      const bend = t < 0.5 ? la.bend ?? defBend : lb.bend ?? defBend;
      return solveIK(start, target, l1, l2, bend);
    }
    const startA = start === shoulder ? refsA.shoulder : a.hip;
    const startB = start === shoulder ? refsB.shoulder : b.hip;
    const angA = limbAngles(la, startA, a.torso, l1, l2, refsA, defBend);
    const angB = limbAngles(lb, startB, b.torso, l1, l2, refsB, defBend);
    return chain(start, [lerpAng(angA[0], angB[0], t), lerpAng(angA[1], angB[1], t)], l1, l2);
  };

  const footOf = (knee: Pt, ankle: Pt, la: Limb, lb: Limb, fa?: number, fb?: number): Pt => {
    const def = (l: Limb, f?: number) => (f !== undefined ? f : 'to' in l ? 92 : null);
    const da = def(la, fa);
    const db = def(lb, fb);
    const shinAng = angleOf(knee, ankle);
    const ang = da !== null && db !== null ? lerpAng(da, db, t) : shinAng - 90;
    return add(ankle, dir(ang), LEN.foot);
  };

  const arm = limb(a.arm, b.arm, shoulder, LEN.upper, LEN.fore, ARM_BEND);
  const legKA = limb(a.leg, b.leg, hip, LEN.thigh, LEN.shin, LEG_BEND);
  const leg: [Pt, Pt, Pt] = [legKA[0], legKA[1], footOf(legKA[0], legKA[1], a.leg, b.leg, a.foot, b.foot)];

  const fig: Figure = { view: 'side', hip, shoulder, head, arm, leg };
  if (a.arm2 || b.arm2) fig.arm2 = limb(a.arm2 ?? a.arm, b.arm2 ?? b.arm, shoulder, LEN.upper, LEN.fore, ARM_BEND);
  if (a.leg2 || b.leg2) {
    const la = a.leg2 ?? a.leg;
    const lb = b.leg2 ?? b.leg;
    const k = limb(la, lb, hip, LEN.thigh, LEN.shin, LEG_BEND);
    fig.leg2 = [k[0], k[1], footOf(k[0], k[1], la, lb, a.foot2 ?? a.foot, b.foot2 ?? b.foot)];
  }
  return fig;
}

export function jointOf(f: Figure, j: JointName): Pt {
  switch (j) {
    case 'hip': return f.hip;
    case 'shoulder': return f.shoulder;
    case 'head': return f.head;
    case 'elbow': return f.arm[0];
    case 'hand': return f.arm[1];
    case 'knee': return f.leg[0];
    case 'ankle': return f.leg[1];
    case 'toe': return f.leg[2];
    case 'elbow2': return (f.arm2 ?? f.arm)[0];
    case 'hand2': return (f.arm2 ?? f.arm)[1];
    case 'knee2': return (f.leg2 ?? f.leg)[0];
    case 'ankle2': return (f.leg2 ?? f.leg)[1];
    case 'toe2': return (f.leg2 ?? f.leg)[2];
  }
}

/** Sanfte Schleife: halten – hin – halten – zurück. */
export function cycleT(ms: number, total: number): number {
  const p = (ms % total) / total;
  const ease = (x: number) => 0.5 - Math.cos(Math.PI * x) / 2;
  if (p < 0.12) return 0;
  if (p < 0.48) return ease((p - 0.12) / 0.36);
  if (p < 0.6) return 1;
  return 1 - ease((p - 0.6) / 0.4);
}

// ---------------------------------------------------------------------------
// Daten
// ---------------------------------------------------------------------------

const STAND_HIP: Pt = [100, 81];
const FEET: Pt = [100, 145];
const stand = (arm: Limb, extra: Partial<Pose> = {}): Pose => ({ hip: STAND_HIP, torso: 0, arm, leg: { to: FEET }, ...extra });

// Ausstattung
const BENCH: Prop[] = [
  { k: 'rect', x: 40, y: 112, w: 100, h: 7 },
  { k: 'line', p: [[52, 119], [52, 150]] },
  { k: 'line', p: [[128, 119], [128, 150]] },
];
const SEAT: Prop[] = [
  { k: 'rect', x: 62, y: 119, w: 44, h: 7 },
  { k: 'line', p: [[66, 119], [62, 66]], w: 7 },
  { k: 'line', p: [[84, 126], [84, 150]] },
];
const PULL_BAR: Prop = { k: 'line', p: [[62, 12], [146, 12]], w: 5 };

// Liegen auf der Bank (Kopf rechts)
const onBench = (arm: Limb, extra: Partial<Pose> = {}): Pose => ({ hip: [72, 107], torso: 90, arm, leg: { to: [44, 145], bend: 1 }, ...extra });
// Sitzen auf dem Maschinensitz
const seated = (arm: Limb, extra: Partial<Pose> = {}): Pose => ({ hip: [84, 113], torso: -3, arm, leg: { to: [118, 145] }, ...extra });
// Curls und Trizeps im Stand
const curlA = stand({ a: [180, 180] });
const curlB = stand({ a: [176, 18] });

export const DEMOS: Record<string, Demo> = {
  // Drücken horizontal
  bankdruecken: {
    a: onBench({ a: [0, 0] }),
    b: onBench({ to: [-8, -4], rel: 'shoulder', bend: -1 }),
    props: [...BENCH, { k: 'plate', at: 'hand', r: 12 }],
    tips: ['Schulterblätter zusammen und nach unten ziehen.', 'Stange kontrolliert zur unteren Brust senken.', 'Füße fest am Boden, Po bleibt auf der Bank.'],
  },
  'kh-bankdruecken': {
    a: onBench({ a: [0, 0] }),
    b: onBench({ to: [-8, -4], rel: 'shoulder', bend: -1 }),
    props: [...BENCH, { k: 'db', at: 'hand' }],
    tips: ['Kurzhanteln über der Brust starten.', 'Ellbogen schräg seitlich senken, etwa 45° vom Körper.', 'Oben nicht zusammenschlagen, Spannung halten.'],
  },
  'schraegbank-kh': {
    a: { hip: [74, 112], torso: 50, arm: { a: [8, 8] }, leg: { to: [46, 145], bend: 1 } },
    b: { hip: [74, 112], torso: 50, arm: { to: [-6, 4], rel: 'shoulder', bend: -1 }, leg: { to: [46, 145], bend: 1 } },
    props: [
      { k: 'rect', x: 38, y: 119, w: 44, h: 7 },
      { k: 'line', p: [[72, 121], [104, 94]], w: 7 },
      { k: 'line', p: [[60, 126], [60, 150]] },
      { k: 'db', at: 'hand' },
    ],
    tips: ['Bank auf 30–45° stellen.', 'Kurzhanteln über der oberen Brust nach oben drücken.', 'Langsam senken, bis die Hanteln auf Brusthöhe sind.'],
  },
  brustpresse: {
    a: seated({ to: [14, 4], rel: 'shoulder', bend: 1 }),
    b: seated({ to: [44, 2], rel: 'shoulder' }),
    props: [...SEAT, { k: 'grip', at: 'hand' }],
    tips: ['Sitz so einstellen, dass die Griffe auf Brusthöhe sind.', 'Schultern bleiben hinten an der Lehne.', 'Ausatmen beim Drücken, Arme nicht ganz durchstrecken.'],
  },
  liegestuetze: {
    a: { hip: [92, 118], torso: 74, arm: { to: [134, 145] }, leg: { a: [254, 254] } },
    b: { hip: [94, 130], torso: 82, arm: { to: [134, 145] }, leg: { a: [262, 262] } },
    tips: ['Hände etwas breiter als die Schultern.', 'Körper bildet eine gerade Linie von Kopf bis Fuß.', 'Brust bis kurz über den Boden senken.'],
  },
  dips: {
    a: { hip: [106, 86], torso: 5, arm: { to: [112, 92] }, leg: { a: [188, 238] } },
    b: { hip: [91, 107], torso: 20, arm: { to: [112, 92] }, leg: { a: [198, 250] } },
    props: [{ k: 'line', p: [[96, 94], [140, 94]], w: 5 }, { k: 'line', p: [[134, 94], [134, 150]] }],
    tips: ['Schultern tief halten, nicht zu den Ohren ziehen.', 'Oberkörper leicht nach vorn neigen.', 'Senken, bis die Oberarme etwa waagerecht sind.'],
  },
  butterfly: {
    view: 'front',
    a: { hip: [100, 84], torso: 0, arm: { a: [100, 100] }, leg: { a: [172, 180] } },
    b: { hip: [100, 84], torso: 0, arm: { a: [145, 265] }, leg: { a: [172, 180] } },
    props: [{ k: 'rect', x: 84, y: 12, w: 32, h: 78 }, { k: 'grip', at: 'hand' }, { k: 'grip', at: 'hand2' }],
    tips: ['Sitz so einstellen, dass die Griffe auf Brusthöhe sind.', 'Ellbogen leicht gebeugt lassen.', 'Arme vor der Brust zusammenführen und langsam öffnen.'],
  },
  'kabel-crossover': {
    view: 'front',
    a: { hip: STAND_HIP, torso: 0, arm: { a: [95, 105] }, leg: { a: [172, 180] } },
    b: { hip: STAND_HIP, torso: 0, arm: { a: [165, 240] }, leg: { a: [172, 180] } },
    props: [
      { k: 'cable', from: [184, 10], at: 'hand' },
      { k: 'cable', from: [16, 10], at: 'hand2' },
    ],
    tips: ['Kleiner Schritt nach vorn, Oberkörper leicht geneigt.', 'Hände in einem Bogen vor dem Körper zusammenführen.', 'Ellbogen bleiben leicht gebeugt.'],
  },

  // Drücken vertikal
  'schulterdruecken-kh': {
    top: -18,
    a: stand({ to: [8, -6], rel: 'shoulder', bend: 1 }),
    b: stand({ to: [3, -45], rel: 'shoulder', bend: 1 }),
    props: [{ k: 'db', at: 'hand' }],
    tips: ['Rumpf fest, kein Hohlkreuz.', 'Kurzhanteln von Schulterhöhe senkrecht nach oben drücken.', 'Oben kurz halten, langsam zurück.'],
  },
  'military-press': {
    top: -18,
    a: stand({ to: [12, -4], rel: 'shoulder', bend: 1 }),
    b: stand({ to: [4, -45], rel: 'shoulder', bend: 1 }),
    props: [{ k: 'plate', at: 'hand', r: 11 }],
    tips: ['Stange liegt vorn auf den Schultern.', 'Kopf kurz zurück, Stange gerade nach oben drücken.', 'Gesäß und Bauch anspannen.'],
  },
  schulterpresse: {
    a: seated({ to: [8, -6], rel: 'shoulder', bend: 1 }),
    b: seated({ to: [3, -45], rel: 'shoulder', bend: 1 }),
    props: [...SEAT, { k: 'grip', at: 'hand' }],
    tips: ['Sitz so einstellen, dass die Griffe auf Schulterhöhe sind.', 'Rücken bleibt an der Lehne.', 'Nach oben drücken, ohne die Arme ganz durchzustrecken.'],
  },
  'pike-pushups': {
    a: { hip: [90, 86], torso: 118, arm: { to: [140, 145], bend: 1 }, leg: { to: [64, 145], bend: 1 }, foot: 200 },
    b: { hip: [96, 86], torso: 150, arm: { to: [140, 145], bend: 1 }, leg: { to: [64, 145], bend: 1 }, foot: 200 },
    tips: ['Hüfte hoch, der Körper bildet ein umgedrehtes V.', 'Kopf zwischen den Händen Richtung Boden senken.', 'Kräftig zurück nach oben drücken.'],
  },
  seitheben: {
    view: 'front',
    a: { hip: STAND_HIP, torso: 0, arm: { a: [170, 175] }, leg: { a: [178, 180] } },
    b: { hip: STAND_HIP, torso: 0, arm: { a: [95, 100] }, leg: { a: [178, 180] } },
    props: [{ k: 'db', at: 'hand', v: true }, { k: 'db', at: 'hand2', v: true }],
    tips: ['Ellbogen leicht gebeugt, Schultern tief.', 'Arme seitlich bis Schulterhöhe heben.', 'Langsam senken, nicht schwingen.'],
  },
  'seitheben-kabel': {
    view: 'front',
    a: { hip: STAND_HIP, torso: 0, arm: { a: [170, 175] }, leg: { a: [178, 180] } },
    b: { hip: STAND_HIP, torso: 0, arm: { a: [95, 100] }, leg: { a: [178, 180] } },
    props: [
      { k: 'cable', from: [30, 146], at: 'hand' },
      { k: 'cable', from: [170, 146], at: 'hand2' },
    ],
    tips: ['Seitlich zum Kabelzug stehen, Griff in der fernen Hand.', 'Arm bis Schulterhöhe führen.', 'Spannung auch unten halten.'],
  },
  'face-pulls': {
    a: stand({ to: [44, -6], rel: 'shoulder' }),
    b: stand({ to: [6, -14], rel: 'shoulder', bend: -1 }),
    props: [{ k: 'cable', from: [176, 30], at: 'hand' }, { k: 'grip', at: 'hand' }],
    tips: ['Seil auf Kopfhöhe einstellen.', 'Zum Gesicht ziehen, Ellbogen hoch und weit.', 'Schulterblätter am Ende zusammenziehen.'],
  },
  'reverse-fly-band': {
    view: 'front',
    a: { hip: STAND_HIP, torso: 0, arm: { a: [150, 262] }, leg: { a: [176, 180] } },
    b: { hip: STAND_HIP, torso: 0, arm: { a: [92, 90] }, leg: { a: [176, 180] } },
    props: [{ k: 'band', from: 'hand2', at: 'hand' }],
    tips: ['Band mit gestreckten Armen auf Schulterhöhe halten.', 'Auseinanderziehen, bis das Band die Brust berührt.', 'Schulterblätter zusammen, langsam zurück.'],
  },

  // Ziehen vertikal
  klimmzuege: {
    a: { hip: [100, 95], torso: 2, arm: { to: [104, 14] }, leg: { a: [165, 215] } },
    b: { hip: [96, 64], torso: 6, arm: { to: [104, 14] }, leg: { a: [168, 208] } },
    props: [PULL_BAR],
    floor: false,
    tips: ['Schulterbreit oder etwas weiter greifen.', 'Brust zur Stange ziehen, bis das Kinn darüber ist.', 'Kontrolliert ganz nach unten.'],
  },
  latzug: {
    a: { hip: [88, 113], torso: -8, arm: { to: [92, 18] }, leg: { to: [118, 145] } },
    b: { hip: [88, 113], torso: -8, arm: { to: [14, 6], rel: 'shoulder', bend: 1 }, leg: { to: [118, 145] } },
    props: [
      { k: 'rect', x: 66, y: 119, w: 40, h: 7 },
      { k: 'line', p: [[84, 126], [84, 150]] },
      { k: 'pad', at: 'knee', dy: -9, r: 6 },
      { k: 'cable', from: [92, 2], at: 'hand' },
      { k: 'bar', at: 'hand' },
    ],
    tips: ['Oberschenkel unter das Polster klemmen.', 'Stange zur oberen Brust ziehen.', 'Brust raus, Ellbogen nach unten führen.'],
  },
  'band-latzug': {
    a: stand({ to: [128, 4] }),
    b: stand({ to: [10, 6], rel: 'shoulder', bend: 1 }),
    props: [{ k: 'band', from: [150, 4], at: 'hand' }],
    tips: ['Band hoch befestigen und mit gestreckten Armen greifen.', 'Ellbogen nach unten zu den Rippen ziehen.', 'Langsam nachgeben, Spannung halten.'],
  },

  // Ziehen horizontal
  'rudern-lh': {
    a: { hip: [78, 92], torso: 62, arm: { to: [112, 118] }, leg: { to: FEET } },
    b: { hip: [78, 92], torso: 62, arm: { to: [96, 96] }, leg: { to: FEET } },
    props: [{ k: 'plate', at: 'hand', r: 12 }],
    tips: ['Hüfte nach hinten, Oberkörper etwa 45° vorgebeugt.', 'Stange zum Bauchnabel ziehen.', 'Rücken bleibt gerade, Schulterblätter zusammen.'],
  },
  'rudern-kh': {
    a: { hip: [82, 82], torso: 84, arm: { to: [122, 124] }, leg: { to: [74, 145] }, arm2: { to: [124, 116] }, leg2: { a: [178, 270] }, foot2: 270 },
    b: { hip: [82, 82], torso: 84, arm: { to: [100, 92] }, leg: { to: [74, 145] }, arm2: { to: [124, 116] }, leg2: { a: [178, 270] }, foot2: 270 },
    props: [
      { k: 'rect', x: 44, y: 117, w: 90, h: 7 },
      { k: 'line', p: [[54, 124], [54, 150]] },
      { k: 'line', p: [[124, 124], [124, 150]] },
      { k: 'db', at: 'hand' },
    ],
    tips: ['Knie und Hand auf der Bank, Rücken gerade.', 'Kurzhantel zur Hüfte ziehen, Ellbogen nah am Körper.', 'Unten ganz strecken, ohne den Oberkörper zu drehen.'],
  },
  kabelrudern: {
    a: { hip: [74, 128], torso: 22, arm: { to: [132, 98] }, leg: { to: [126, 138] } },
    b: { hip: [74, 128], torso: -4, arm: { to: [16, 16], rel: 'shoulder', bend: 1 }, leg: { to: [126, 138] } },
    props: [
      { k: 'rect', x: 48, y: 134, w: 50, h: 6 },
      { k: 'line', p: [[132, 122], [136, 148]], w: 5 },
      { k: 'cable', from: [178, 104], at: 'hand' },
      { k: 'grip', at: 'hand' },
    ],
    tips: ['Aufrecht sitzen, Knie leicht gebeugt.', 'Griff zum Bauch ziehen, Ellbogen eng am Körper.', 'Langsam nach vorn lassen, ohne den Rücken rund zu machen.'],
  },
  rudermaschine: {
    a: { hip: [84, 113], torso: 8, arm: { to: [134, 80] }, leg: { to: [118, 145] } },
    b: { hip: [84, 113], torso: 8, arm: { to: [10, 10], rel: 'shoulder', bend: 1 }, leg: { to: [118, 145] } },
    props: [
      { k: 'rect', x: 64, y: 119, w: 40, h: 7 },
      { k: 'line', p: [[84, 126], [84, 150]] },
      { k: 'rect', x: 100, y: 66, w: 7, h: 34 },
      { k: 'grip', at: 'hand' },
    ],
    tips: ['Brust an das Polster, Füße fest.', 'Griffe zum Körper ziehen, Schulterblätter zusammen.', 'Langsam zurück, bis die Arme fast gestreckt sind.'],
  },
  'inverted-rows': {
    a: { hip: [86, 126], torso: 76, arm: { to: [128, 80] }, leg: { a: [256, 256] }, foot: 120 },
    b: { hip: [84, 112], torso: 66, arm: { to: [128, 80] }, leg: { a: [246, 246] }, foot: 130 },
    props: [{ k: 'line', p: [[112, 80], [156, 80]], w: 5 }, { k: 'line', p: [[150, 80], [150, 150]] }],
    tips: ['Unter die Stange legen, Körper gestreckt, Fersen am Boden.', 'Brust zur Stange ziehen.', 'Körper bleibt eine Linie, Po nicht hängen lassen.'],
  },
  'band-rudern': {
    a: { hip: [62, 140], torso: -6, arm: { to: [116, 124] }, leg: { a: [92, 92] }, foot: 0 },
    b: { hip: [62, 140], torso: -6, arm: { to: [16, 18], rel: 'shoulder', bend: 1 }, leg: { a: [92, 92] }, foot: 0 },
    props: [{ k: 'band', from: 'toe', at: 'hand' }],
    tips: ['Aufrecht sitzen, Band um die Füße.', 'Griffe zum Bauch ziehen, Ellbogen nach hinten.', 'Schultern tief, langsam nachgeben.'],
  },

  // Beine – Kniebeuge
  kniebeuge: {
    a: stand({ to: [-4, 3], rel: 'shoulder', bend: -1 }),
    b: { hip: [74, 113], torso: 42, arm: { to: [-4, 3], rel: 'shoulder', bend: -1 }, leg: { to: FEET } },
    props: [{ k: 'plate', at: 'shoulder', r: 10, dx: -11, dy: 1 }],
    tips: ['Füße schulterbreit, Zehen leicht nach außen.', 'Hüfte nach hinten und unten, Knie folgen den Zehen.', 'Brust aufrecht, mindestens bis die Oberschenkel waagerecht sind.'],
  },
  'goblet-squat': {
    a: stand({ to: [14, 14], rel: 'shoulder', bend: 1 }),
    b: { hip: [78, 112], torso: 24, arm: { to: [14, 14], rel: 'shoulder', bend: 1 }, leg: { to: FEET } },
    props: [{ k: 'db', at: 'hand', v: true }],
    tips: ['Kurzhantel senkrecht vor der Brust halten.', 'Tief in die Hocke, Ellbogen zwischen die Knie.', 'Oberkörper bleibt aufrecht.'],
  },
  beinpresse: {
    a: { hip: [70, 118], torso: -58, arm: { to: [-4, -2], rel: 'hip' }, leg: { to: [116, 74], bend: -1 }, foot: -42 },
    b: { hip: [70, 118], torso: -58, arm: { to: [-4, -2], rel: 'hip' }, leg: { to: [96, 96], bend: -1 }, foot: -42 },
    props: [
      { k: 'line', p: [[72, 126], [32, 102]], w: 7 },
      { k: 'line', p: [[66, 126], [92, 126]], w: 7 },
      { k: 'line', p: [[80, 129], [80, 150]] },
      { k: 'platform', at: 'ankle', ang: -42, len: 36, off: 6 },
    ],
    tips: ['Rücken und Po fest an der Lehne.', 'Füße schulterbreit mittig auf die Platte.', 'Bis etwa 90° beugen, oben die Knie nicht ganz durchstrecken.'],
  },
  'kniebeuge-kg': {
    a: stand({ a: [180, 180] }),
    b: { hip: [76, 113], torso: 36, arm: { a: [88, 88] }, leg: { to: FEET } },
    tips: ['Füße hüftbreit, Gewicht auf der ganzen Sohle.', 'Hüfte nach hinten, als würdest du dich setzen.', 'Knie zeigen in Richtung Zehen.'],
  },
  beinstrecker: {
    a: { hip: [84, 114], torso: -6, arm: { to: [6, 4], rel: 'hip' }, leg: { a: [92, 180] } },
    b: { hip: [84, 114], torso: -6, arm: { to: [6, 4], rel: 'hip' }, leg: { a: [92, 100] } },
    props: [
      { k: 'rect', x: 62, y: 120, w: 50, h: 7 },
      { k: 'line', p: [[64, 120], [58, 72]], w: 7 },
      { k: 'line', p: [[86, 127], [86, 150]] },
      { k: 'pad', at: 'ankle', r: 6 },
    ],
    tips: ['Polster liegt vorn auf dem Unterschenkel, kurz über dem Fuß.', 'Beine strecken, oben kurz halten.', 'Langsam absenken, nicht fallen lassen.'],
  },

  // Beine – Hüfte
  kreuzheben: {
    a: { hip: [72, 108], torso: 60, arm: { to: [104, 134] }, leg: { to: FEET } },
    b: { hip: [100, 81], torso: 0, arm: { to: [103, 86] }, leg: { to: FEET } },
    props: [{ k: 'plate', at: 'hand', r: 12 }],
    tips: ['Stange über der Fußmitte, Schienbeine nah dran.', 'Rücken gerade, aus den Beinen drücken.', 'Stange am Körper nach oben führen, oben aufrecht stehen.'],
  },
  rumaenisch: {
    a: stand({ to: [103, 86] }),
    b: { hip: [84, 82], torso: 72, arm: { to: [106, 118] }, leg: { to: FEET } },
    props: [{ k: 'plate', at: 'hand', r: 12 }],
    tips: ['Knie leicht gebeugt, sie bleiben fast gleich.', 'Hüfte weit nach hinten schieben, Stange nah an den Beinen.', 'Bis zur Dehnung hinten im Oberschenkel, dann Hüfte nach vorn.'],
  },
  'rumaenisch-kh': {
    a: stand({ to: [103, 86] }),
    b: { hip: [84, 82], torso: 72, arm: { to: [106, 118] }, leg: { to: FEET } },
    props: [{ k: 'db', at: 'hand' }],
    tips: ['Knie leicht gebeugt, Kurzhanteln vor den Oberschenkeln.', 'Hüfte nach hinten schieben, Hanteln nah an den Beinen.', 'Bis zur Dehnung hinten im Oberschenkel, dann aufrichten.'],
  },
  'hip-thrust': {
    a: { hip: [82, 128], torso: -58, arm: { to: [0, -8], rel: 'hip', bend: -1 }, leg: { to: [118, 145] } },
    b: { hip: [86, 104], torso: -94, arm: { to: [0, -8], rel: 'hip', bend: -1 }, leg: { to: [118, 145] } },
    props: [
      { k: 'rect', x: 12, y: 104, w: 40, h: 8 },
      { k: 'line', p: [[22, 112], [22, 150]] },
      { k: 'plate', at: 'hip', r: 12, dy: -11 },
    ],
    tips: ['Schulterblätter an der Bankkante, Füße hüftbreit.', 'Hüfte hochdrücken, bis der Körper eine Linie bildet.', 'Oben das Gesäß fest anspannen, Kinn zur Brust.'],
  },
  'glute-bridge': {
    a: { hip: [84, 142], torso: -92, arm: { a: [94, 92] }, leg: { to: [116, 145] } },
    b: { hip: [86, 120], torso: -120, arm: { a: [100, 94] }, leg: { to: [116, 145] } },
    tips: ['Rückenlage, Füße hüftbreit nah am Po.', 'Hüfte anheben, bis Schultern, Hüfte und Knie eine Linie bilden.', 'Oben kurz halten, langsam ablegen.'],
  },
  'kettlebell-swing': {
    a: { hip: [76, 90], torso: 66, arm: { a: [205, 200] }, leg: { to: FEET } },
    b: { hip: [100, 81], torso: -4, arm: { a: [88, 88] }, leg: { to: FEET } },
    props: [{ k: 'kb', at: 'hand' }],
    ms: 2200,
    tips: ['Der Schwung kommt aus der Hüfte, nicht aus den Armen.', 'Hüfte kräftig nach vorn strecken, Glocke bis Brusthöhe.', 'Rücken bleibt gerade, Arme locker.'],
  },
  'beinbeuger-maschine': {
    a: { hip: [84, 114], torso: -6, arm: { to: [6, 4], rel: 'hip' }, leg: { a: [92, 98] } },
    b: { hip: [84, 114], torso: -6, arm: { to: [6, 4], rel: 'hip' }, leg: { a: [92, 205] } },
    props: [
      { k: 'rect', x: 62, y: 120, w: 50, h: 7 },
      { k: 'line', p: [[64, 120], [58, 72]], w: 7 },
      { k: 'line', p: [[86, 127], [86, 150]] },
      { k: 'rect', x: 96, y: 98, w: 22, h: 6 },
      { k: 'pad', at: 'ankle', r: 6 },
    ],
    tips: ['Polster liegt hinten am Unterschenkel, kurz über der Ferse.', 'Fersen unter den Sitz ziehen.', 'Langsam zurück, ohne Schwung.'],
  },

  // Beine – einbeinig
  ausfallschritte: {
    a: { hip: [98, 86], torso: 0, arm: { a: [180, 180] }, leg: { to: [122, 145] }, leg2: { to: [74, 138], bend: -1 }, foot2: 150 },
    b: { hip: [96, 112], torso: 0, arm: { a: [180, 180] }, leg: { to: [122, 145] }, leg2: { to: [74, 138], bend: -1 }, foot2: 150 },
    props: [{ k: 'db', at: 'hand', v: true }],
    tips: ['Großer Schritt, Oberkörper aufrecht.', 'Hinteres Knie Richtung Boden senken.', 'Vorderes Knie bleibt über dem Fuß.'],
  },
  bulgarian: {
    a: { hip: [100, 84], torso: 4, arm: { a: [180, 180] }, leg: { to: [120, 145] }, leg2: { to: [52, 106], bend: -1 }, foot2: 268 },
    b: { hip: [96, 110], torso: 10, arm: { a: [180, 180] }, leg: { to: [120, 145] }, leg2: { to: [52, 106], bend: -1 }, foot2: 268 },
    props: [{ k: 'rect', x: 26, y: 110, w: 38, h: 8 }, { k: 'line', p: [[36, 118], [36, 150]] }, { k: 'db', at: 'hand', v: true }],
    tips: ['Hinterer Fuß liegt auf der Bank.', 'Senkrecht nach unten gehen, Oberkörper leicht vor.', 'Über die vordere Ferse wieder hochdrücken.'],
  },
  'step-ups': {
    top: -18,
    a: { hip: [94, 84], torso: 4, arm: { a: [180, 180] }, leg: { to: [122, 110] }, leg2: { to: [84, 145] } },
    b: { hip: [118, 48], torso: 0, arm: { a: [180, 180] }, leg: { to: [122, 110] }, leg2: { to: [114, 98] } },
    props: [{ k: 'rect', x: 104, y: 114, w: 46, h: 36 }, { k: 'db', at: 'hand', v: true }],
    tips: ['Den ganzen Fuß auf die Kiste stellen.', 'Über das vordere Bein hochdrücken, nicht abspringen.', 'Kontrolliert wieder absteigen.'],
  },
  wadenheben: {
    a: { hip: [100, 77], torso: 0, arm: { a: [180, 180] }, leg: { to: [100, 140] }, foot: 70 },
    b: { hip: [100, 63], torso: 0, arm: { a: [180, 180] }, leg: { to: [100, 126] }, foot: 140 },
    props: [{ k: 'rect', x: 104, y: 138, w: 46, h: 12 }, { k: 'pad', at: 'shoulder', dy: -7, r: 6 }],
    tips: ['Fußballen auf die Kante, Fersen frei.', 'So hoch wie möglich auf die Zehen drücken.', 'Langsam tief absenken für die volle Dehnung.'],
  },
  abduktoren: {
    view: 'front',
    a: { hip: [100, 80], torso: 0, arm: { a: [170, 175] }, leg: { a: [178, 180] } },
    b: { hip: [100, 80], torso: 0, arm: { a: [170, 175] }, leg: { a: [152, 168] } },
    props: [{ k: 'rect', x: 80, y: 10, w: 40, h: 76 }, { k: 'pad', at: 'knee', r: 5 }, { k: 'pad', at: 'knee2', r: 5 }],
    tips: ['Aufrecht sitzen, Rücken an der Lehne.', 'Knie gegen die Polster nach außen drücken.', 'Langsam zurück, ohne die Gewichte abzusetzen.'],
  },

  // Arme
  bizepscurls: {
    a: curlA,
    b: curlB,
    props: [{ k: 'db', at: 'hand' }],
    tips: ['Ellbogen bleiben eng am Körper.', 'Kurzhanteln bis Schulterhöhe beugen.', 'Langsam senken, nicht schwingen.'],
  },
  'sz-curls': {
    a: curlA,
    b: curlB,
    props: [{ k: 'plate', at: 'hand', r: 9 }],
    tips: ['Stange schulterbreit im Untergriff.', 'Nur die Unterarme bewegen.', 'Oberkörper bleibt ruhig.'],
  },
  hammercurls: {
    a: curlA,
    b: curlB,
    props: [{ k: 'db', at: 'hand', v: true }],
    tips: ['Handflächen zeigen zueinander.', 'Ellbogen fest an der Seite.', 'Hoch und langsam wieder runter.'],
  },
  kabelcurls: {
    a: curlA,
    b: curlB,
    props: [{ k: 'cable', from: [136, 146], at: 'hand' }, { k: 'grip', at: 'hand' }],
    tips: ['Vor dem Kabelzug stehen, Griff unten.', 'Unterarme nach oben beugen, Ellbogen bleiben fix.', 'Spannung auch unten halten.'],
  },
  trizepsdruecken: {
    a: stand({ a: [176, 72] }, { torso: 8 }),
    b: stand({ a: [178, 178] }, { torso: 8 }),
    props: [{ k: 'cable', from: [124, 4], at: 'hand' }, { k: 'grip', at: 'hand' }],
    tips: ['Oberarme eng am Körper fixieren.', 'Griff nach unten drücken, bis die Arme gestreckt sind.', 'Langsam bis Brusthöhe zurück.'],
  },
  'french-press': {
    a: onBench({ a: [10, 10] }),
    b: onBench({ a: [10, 125] }),
    props: [...BENCH, { k: 'db', at: 'hand' }],
    tips: ['Oberarme senkrecht halten.', 'Nur die Ellbogen beugen, Hanteln neben die Stirn senken.', 'Kräftig strecken, Ellbogen bleiben eng.'],
  },
  'trizeps-overhead': {
    top: -18,
    a: stand({ a: [4, 4] }),
    b: stand({ a: [4, 192] }),
    props: [{ k: 'db', at: 'hand', v: true }],
    tips: ['Ellbogen zeigen nach oben und bleiben nah am Kopf.', 'Hantel hinter dem Kopf senken.', 'Arme nach oben strecken, Rumpf fest.'],
  },
  'band-curls': {
    a: curlA,
    b: curlB,
    props: [{ k: 'band', from: [104, 146], at: 'hand' }],
    tips: ['Auf das Band stellen, Enden in den Händen.', 'Ellbogen am Körper, Hände zu den Schultern.', 'Langsam gegen den Zug senken.'],
  },

  // Rumpf
  plank: {
    a: { hip: [85, 126], torso: 80, arm: { a: [180, 90] }, leg: { a: [260, 260] } },
    b: { hip: [85, 125], torso: 80, head: -6, arm: { a: [180, 90] }, leg: { a: [260, 260] } },
    ms: 4000,
    tips: ['Ellbogen unter den Schultern.', 'Körper gerade wie ein Brett, Bauch und Po fest.', 'Ruhig weiteratmen und halten.'],
  },
  crunches: {
    a: { hip: [86, 142], torso: -90, arm: { to: [-10, -6], rel: 'shoulder', bend: -1 }, leg: { to: [118, 145] } },
    b: { hip: [86, 142], torso: -60, arm: { to: [-10, -6], rel: 'shoulder', bend: -1 }, leg: { to: [118, 145] } },
    tips: ['Füße aufgestellt, Hände locker an den Schläfen.', 'Schultern einrollen und vom Boden heben.', 'Der untere Rücken bleibt am Boden, nicht am Kopf ziehen.'],
  },
  beinheben: {
    a: { hip: [100, 94], torso: 0, arm: { to: [102, 8] }, leg: { a: [180, 180] } },
    b: { hip: [96, 94], torso: 4, arm: { to: [102, 8] }, leg: { a: [92, 92] } },
    props: [{ k: 'line', p: [[62, 6], [146, 6]], w: 5 }],
    floor: false,
    tips: ['An der Stange hängen, Schultern aktiv.', 'Beine gestreckt bis waagerecht heben.', 'Langsam senken, nicht schaukeln.'],
  },
  'kabel-crunch': {
    a: { hip: [96, 113], torso: 10, arm: { to: [6, -8], rel: 'shoulder', bend: -1 }, leg: { a: [180, 270] }, foot: 260 },
    b: { hip: [96, 113], torso: 75, arm: { to: [6, -8], rel: 'shoulder', bend: -1 }, leg: { a: [180, 270] }, foot: 260 },
    props: [{ k: 'cable', from: [124, 2], at: 'hand' }],
    tips: ['Knien, das Seil hinter dem Kopf halten.', 'Oberkörper einrollen, Ellbogen Richtung Knie.', 'Hüfte bleibt ruhig, langsam aufrollen.'],
  },
  'dead-bug': {
    a: { hip: [104, 140], torso: -90, arm: { a: [0, 0] }, leg: { a: [0, 90] }, arm2: { a: [0, 0] }, leg2: { a: [0, 90] } },
    b: { hip: [104, 140], torso: -90, arm: { a: [-80, -80] }, leg: { a: [84, 86] }, arm2: { a: [0, 0] }, leg2: { a: [0, 90] } },
    tips: ['Rückenlage, Arme nach oben, Knie im 90°-Winkel.', 'Gegengleich einen Arm und ein Bein langsam strecken.', 'Der untere Rücken bleibt fest am Boden.'],
  },
  rueckenstrecker: {
    a: { hip: [96, 96], torso: 165, arm: { r: [175, 30] }, leg: { a: [230, 230] } },
    b: { hip: [96, 96], torso: 50, arm: { r: [175, 30] }, leg: { a: [230, 230] } },
    props: [
      { k: 'pad', at: 'hip', dx: 7, dy: 5, r: 7 },
      { k: 'line', p: [[103, 103], [118, 150]] },
      { k: 'line', p: [[40, 146], [58, 128]], w: 6 },
    ],
    tips: ['Hüfte liegt auf dem Polster, Füße fest.', 'Oberkörper langsam nach unten rollen.', 'Hochkommen bis zur geraden Linie, nicht überstrecken.'],
  },
};

// ---------------------------------------------------------------------------
// Zeichnen: Figur + Ausstattung als einfache Formen (React und Tests nutzen das)
// ---------------------------------------------------------------------------

export type Shape =
  | { t: 'line'; a: Pt; b: Pt; w: number; c: ShapeClass }
  | { t: 'circle'; c0: Pt; r: number; c: ShapeClass }
  | { t: 'rect'; x: number; y: number; w: number; h: number; c: ShapeClass };
export type ShapeClass = 'body' | 'back' | 'head' | 'eq' | 'eq-fill' | 'weight' | 'cable' | 'floor';

const r1 = (n: number) => Math.round(n * 10) / 10;
const P = (p: Pt): Pt => [r1(p[0]), r1(p[1])];

export function shapesAt(demo: Demo, t: number): Shape[] {
  const f = figureAt(demo, t);
  const out: Shape[] = [];
  const line = (a: Pt, b: Pt, w: number, c: ShapeClass) => out.push({ t: 'line', a: P(a), b: P(b), w, c });
  const anchor = (x: Anchor): Pt => (typeof x === 'string' ? jointOf(f, x) : x);

  if (demo.floor !== false) line([8, FLOOR], [VIEW_W - 8, FLOOR], 2, 'floor');

  // Feste Ausstattung zuerst (Bank, Sitz, Gestell)
  for (const p of demo.props ?? []) {
    if (p.k === 'rect') out.push({ t: 'rect', x: p.x, y: p.y, w: p.w, h: p.h, c: 'eq-fill' });
    if (p.k === 'line') line(p.p[0], p.p[1], p.w ?? 4, 'eq');
  }
  // Kabel und Bänder hinter der Figur
  for (const p of demo.props ?? []) {
    if (p.k === 'cable') {
      line(p.from, jointOf(f, p.at), 1.6, 'cable');
      out.push({ t: 'circle', c0: p.from, r: 4, c: 'eq' });
    }
    if (p.k === 'band') line(anchor(p.from), jointOf(f, p.at), 2.6, 'cable');
  }

  // Hintere Gliedmaßen blasser
  if (f.view === 'side') {
    if (f.leg2) {
      line(f.hip, f.leg2[0], 7, 'back');
      line(f.leg2[0], f.leg2[1], 7, 'back');
      line(f.leg2[1], f.leg2[2], 6, 'back');
    }
    if (f.arm2) {
      line(f.shoulder, f.arm2[0], 6, 'back');
      line(f.arm2[0], f.arm2[1], 6, 'back');
    }
    line(f.hip, f.leg[0], 7.5, 'body');
    line(f.leg[0], f.leg[1], 7.5, 'body');
    line(f.leg[1], f.leg[2], 6, 'body');
    line(f.hip, f.shoulder, 10, 'body');
    out.push({ t: 'circle', c0: P(f.head), r: 8.5, c: 'head' });
    line(f.shoulder, f.arm[0], 6.5, 'body');
    line(f.arm[0], f.arm[1], 6.5, 'body');
  } else {
    const sL = f.shoulderL!, sR = f.shoulderR!, hL = f.hipL!, hR = f.hipR!;
    for (const [hp, lg] of [[hL, f.leg2!], [hR, f.leg]] as const) {
      line(hp, lg[0], 7.5, 'body');
      line(lg[0], lg[1], 7.5, 'body');
      line(lg[1], lg[2], 5, 'body');
    }
    line(f.hip, f.shoulder, 12, 'body');
    line(sL, sR, 8, 'body');
    line(hL, hR, 8, 'body');
    out.push({ t: 'circle', c0: P(f.head), r: 8.5, c: 'head' });
    for (const [sp, am] of [[sL, f.arm2!], [sR, f.arm]] as const) {
      line(sp, am[0], 6.5, 'body');
      line(am[0], am[1], 6.5, 'body');
    }
  }

  // Gewichte und Griffe vorn
  for (const p of demo.props ?? []) {
    switch (p.k) {
      case 'plate': {
        const j = jointOf(f, p.at);
        out.push({ t: 'circle', c0: P([j[0] + (p.dx ?? 0), j[1] + (p.dy ?? 0)]), r: p.r ?? 11, c: 'weight' });
        break;
      }
      case 'db': {
        const j = jointOf(f, p.at);
        if (p.v) {
          line([j[0], j[1] - 7], [j[0], j[1] + 7], 3, 'weight');
          out.push({ t: 'rect', x: r1(j[0] - 5), y: r1(j[1] - 10), w: 10, h: 5, c: 'weight' });
          out.push({ t: 'rect', x: r1(j[0] - 5), y: r1(j[1] + 5), w: 10, h: 5, c: 'weight' });
        } else {
          out.push({ t: 'circle', c0: P(j), r: 6, c: 'weight' });
        }
        break;
      }
      case 'kb': {
        const j = jointOf(f, p.at);
        out.push({ t: 'circle', c0: P([j[0], j[1] + 8]), r: 7, c: 'weight' });
        break;
      }
      case 'grip': {
        const j = jointOf(f, p.at);
        out.push({ t: 'circle', c0: P(j), r: 3.5, c: 'weight' });
        break;
      }
      case 'bar': {
        const j = jointOf(f, p.at);
        const w = (p.w ?? 30) / 2;
        line([j[0] - w, j[1]], [j[0] + w, j[1]], 3.5, 'weight');
        break;
      }
      case 'pad': {
        const j = jointOf(f, p.at);
        out.push({ t: 'circle', c0: P([j[0] + (p.dx ?? 0), j[1] + (p.dy ?? 0)]), r: p.r ?? 6, c: 'eq-fill' });
        break;
      }
      case 'platform': {
        const j = jointOf(f, p.at);
        const legDir = dir(angleOf(jointOf(f, 'knee'), j));
        const c = add(j, legDir, p.off ?? 6);
        const half = (p.len ?? 34) / 2;
        const d = dir(p.ang);
        line(add(c, d, -half * 0.35), add(c, d, half * 1.4), 6, 'eq');
        break;
      }
    }
  }
  return out;
}

/** Skizze zu einer Katalog-Übung (über die id aus exerciseCatalog). */
/**
 * Bildausschnitt [x, y, w, h], der die ganze Bewegung eng umschließt (Boden
 * bleibt unten im Bild). Seitenverhältnis wie VIEW_W:VIEW_H, damit das Fenster
 * nicht springt; nie kleiner als MIN_FRAME_W, damit kleine Figuren nicht riesig werden.
 */
export const MIN_FRAME_W = 120;
const frames = new WeakMap<Demo, [number, number, number, number]>();
export function frameOf(demo: Demo): [number, number, number, number] {
  const hit = frames.get(demo);
  if (hit) return hit;
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  const add = (x: number, y: number, r = 0) => {
    x0 = Math.min(x0, x - r); y0 = Math.min(y0, y - r); x1 = Math.max(x1, x + r); y1 = Math.max(y1, y + r);
  };
  for (let i = 0; i <= 20; i++) {
    for (const s of shapesAt(demo, i / 20)) {
      if (s.c === 'floor') continue;
      if (s.t === 'line') { add(s.a[0], s.a[1], s.w / 2); add(s.b[0], s.b[1], s.w / 2); }
      else if (s.t === 'circle') add(s.c0[0], s.c0[1], s.r + 1);
      else { add(s.x, s.y); add(s.x + s.w, s.y + s.h); }
    }
  }
  const pad = 10;
  x0 -= pad; x1 += pad; y0 -= pad;
  y1 = demo.floor !== false ? Math.max(y1 + 4, FLOOR + 8) : y1 + pad;
  const ratio = VIEW_W / VIEW_H;
  const w = Math.max(x1 - x0, (y1 - y0) * ratio, MIN_FRAME_W);
  const h = w / ratio;
  const cx = (x0 + x1) / 2;
  // Unten bündig (Boden), überschüssige Höhe nach oben
  const f: [number, number, number, number] = [r1(cx - w / 2), r1(y1 - h), r1(w), r1(h)];
  frames.set(demo, f);
  return f;
}

export const demoFor =(catalogId: string | undefined | null): Demo | undefined => (catalogId ? DEMOS[catalogId] : undefined);
