/**
 * Eigener Linien-Icon-Satz (24×24, Strich in currentColor) statt Emojis.
 *
 * <Glyph e="💧" /> zeigt das passende Icon. Für Emojis ohne Icon – etwa
 * selbst gewählte bei Gewohnheiten oder Routinen – bleibt das Emoji
 * stehen. Gespeicherte Daten ändern sich dadurch nicht.
 */
import type { ReactNode } from 'react';

const P = (d: string) => <path d={d} />;
const C = (cx: number, cy: number, r: number) => <circle cx={cx} cy={cy} r={r} />;

export const ICONS = {
  drop: P('M12 3.5c3.4 4 6 7.4 6 10.6a6 6 0 0 1-12 0c0-3.2 2.6-6.6 6-10.6z'),
  check: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      {P('M8.2 12.3l2.6 2.6 5-5.3')}
    </>
  ),
  flame: P('M12 3c.8 3.4 5 5.6 5 10.5a5 5 0 0 1-10 0c0-2.4 1.2-3.9 2.4-5 .2 1.7 1 2.8 2.3 3.1C11.2 9.2 11.2 6 12 3z'),
  dumbbell: P('M6.5 7v10M17.5 7v10M3.5 9.5v5M20.5 9.5v5M6.5 12h11'),
  play: P('M8.5 5.8v12.4a.8.8 0 0 0 1.2.7l9.6-6.2a.8.8 0 0 0 0-1.4L9.7 5.1a.8.8 0 0 0-1.2.7z'),
  sparkles: (
    <>
      {P('M11 3.5l1.7 4.8 4.8 1.7-4.8 1.7L11 16.5l-1.7-4.8L4.5 10l4.8-1.7z')}
      {P('M18 14.5l.8 2 2 .8-2 .8-.8 2-.8-2-2-.8 2-.8z')}
    </>
  ),
  party: (
    <>
      {P('M4 20l4-10.5 6.5 6.5z')}
      {P('M13.5 3.5v2M20.5 10.5h-2M18 6l1.5-1.5M14 10c1.2-1.2 3-1.2 4.2 0')}
    </>
  ),
  steps: (
    <>
      {P('M8 3.5c1.6 0 2.4 1.8 2.4 4s-.8 4-2.4 4-2.4-1.8-2.4-4 .8-4 2.4-4zM6.6 14.5h2.8v1.2a1.4 1.4 0 0 1-2.8 0z')}
      {P('M16 7.5c1.6 0 2.4 1.8 2.4 4s-.8 4-2.4 4-2.4-1.8-2.4-4 .8-4 2.4-4zM14.6 18.5h2.8v.2a1.4 1.4 0 0 1-2.8 0z')}
    </>
  ),
  trophy: (
    <>
      {P('M8 4h8v5a4 4 0 0 1-8 0zM8 6H5.2a2.8 2.8 0 0 0 2.8 4M16 6h2.8a2.8 2.8 0 0 1-2.8 4M12 13v3.5M8.5 20h7M10 16.5h4V20h-4z')}
    </>
  ),
  medal: (
    <>
      {P('M8 3l2.5 6M16 3l-2.5 6')}
      {C(12, 15, 5)}
      {P('M12 12.8v4.4')}
    </>
  ),
  bell: P('M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 1.8h-15zM10 20.5a2 2 0 0 0 4 0'),
  sprout: P('M12 20.5v-8M12 12.5c0-4 3-6.5 7-6.5 0 4-3 6.5-7 6.5zM12 15c0-3-2.6-5-6-5 0 3 2.6 5 6 5z'),
  bulb: P('M9.5 18h5M10.5 21h3M12 3a6 6 0 0 0-3.6 10.8c.7.6 1.1 1.3 1.1 2.2h5c0-.9.4-1.6 1.1-2.2A6 6 0 0 0 12 3z'),
  run: (
    <>
      {C(15, 4.5, 1.8)}
      {P('M13.5 8.5l-3 4.5 3.5 2.5-1.5 5M10.5 13l-4 .5M13.5 8.5l3 3h3M13.5 8.5l-3.5-.5-2.5 2.5')}
    </>
  ),
  heart: P('M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20z'),
  note: P('M14 3.5H7.5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V8zM14 3.5V8h4.5M9 12.5h6M9 16h4'),
  target: (
    <>
      {C(12, 12, 8.5)}
      {C(12, 12, 4.8)}
      {C(12, 12, 1.2)}
    </>
  ),
  pill: P('M10.3 4.8a5 5 0 0 1 7.1 7.1l-5.7 5.7a5 5 0 0 1-7.1-7.1zM7.5 9.5l7 7'),
  people: (
    <>
      {C(9, 8, 3.2)}
      {P('M3.5 19.5a5.5 5.5 0 0 1 11 0')}
      {C(17, 9, 2.5)}
      {P('M16 14.3a4.5 4.5 0 0 1 4.8 5.2')}
    </>
  ),
  moon: P('M19.5 14.5A8 8 0 1 1 9.5 4.5a6.5 6.5 0 0 0 10 10z'),
  bed: P('M3 18.5V6.5M3 14h18v4.5M21 14v-1.5a3 3 0 0 0-3-3h-7V14M7 9.5a1.6 1.6 0 1 1 0 3.2 1.6 1.6 0 0 1 0-3.2z'),
  calendar: (
    <>
      <rect x="3.5" y="5" width="17" height="15.5" rx="3.5" />
      {P('M3.5 10h17M8 3v4M16 3v4')}
    </>
  ),
  sun: (
    <>
      {C(12, 12, 4)}
      {P('M12 2.5v2M12 19.5v2M2.5 12h2M19.5 12h2M5.3 5.3l1.4 1.4M17.3 17.3l1.4 1.4M5.3 18.7l1.4-1.4M17.3 6.7l1.4-1.4')}
    </>
  ),
  sunrise: P('M4 18h16M7 18a5 5 0 0 1 10 0M12 4v4M5 10l1.5 1.5M19 10l-1.5 1.5M3 21h18'),
  lotus: (
    <>
      {C(12, 5, 2)}
      {P('M12 8.5v4.5M7 11l5 2 5-2M5 18.5c2-2 4.5-3 7-3s5 1 7 3M7.5 18.5h9')}
    </>
  ),
  pause: P('M9 5.5v13M15 5.5v13'),
  skip: P('M6 6l8 6-8 6zM18 6v12'),
  smile: (
    <>
      {C(12, 12, 8.5)}
      {P('M8.5 14c1.8 2.2 5.2 2.2 7 0M9 9.5h.01M15 9.5h.01')}
    </>
  ),
  neutral: (
    <>
      {C(12, 12, 8.5)}
      {P('M9 15h6M9 9.5h.01M15 9.5h.01')}
    </>
  ),
  frown: (
    <>
      {C(12, 12, 8.5)}
      {P('M8.5 16c1.8-2 5.2-2 7 0M9 9.5h.01M15 9.5h.01')}
    </>
  ),
  hourglass: P('M7 3.5h10M7 20.5h10M8 3.5c0 5 8 4.5 8 8.5s-8 3.5-8 8.5M16 3.5c0 5-8 4.5-8 8.5s8 3.5 8 8.5'),
  bowl: P('M3.5 11.5h17a8.5 8.5 0 0 1-17 0zM9.5 8c0-1.5 1-1.5 1-3M14 8c0-1.5 1-1.5 1-3'),
  utensils: P('M7 3v18M4.5 3v5a2.5 2.5 0 0 0 5 0V3M17.5 21V3c-2 1-3.5 3-3.5 6.5V13h3.5'),
  pan: (
    <>
      {C(10, 12, 6.5)}
      {P('M16.5 12h5')}
      {C(10, 12, 2)}
    </>
  ),
  salad: P('M3.5 12h17a8.5 8.5 0 0 1-17 0zM8 12c-.5-2.5 1-4.5 3.5-4.5M12 12c0-3 2-5 5-5M15.5 12c.5-1.5 1.5-2.5 3-2.5'),
  fish: P('M3 12c3-4.5 9-6 14-2.5L21 7v10l-4-2.5C12 18 6 16.5 3 12zM8 11h.01'),
  drumstick: P('M15 4a5 5 0 0 1 3.5 8.5c-1.7 1.7-4 2-6 1.2L9 17.2a2 2 0 1 1-2.6 2.6 2 2 0 1 1-2.2-3.2 2 2 0 0 1 3-.6l3.4-3.5c-.8-2-.4-4.3 1.3-6A5 5 0 0 1 15 4z'),
  wrap: P('M3.5 18.5L12 4.5l8.5 14zM7.2 12.5h9.6M5.4 15.5h13.2'),
  cake: P('M4 20.5h16M5 20.5v-7h14v7M5 16.5c1.5 1 3 1 4.5 0s3-1 4.5 0 3 1 5 0M12 13.5V10M12 7.5c-.8-.6-.8-1.9 0-3 .8 1.1.8 2.4 0 3z'),
  apple: P('M12 7.5c-2-1.5-6.5-1-6.5 4 0 4 2.7 9 5 9 .8 0 1-.4 1.5-.4s.7.4 1.5.4c2.3 0 5-5 5-9 0-5-4.5-5.5-6.5-4zM12 7.5c0-2 1-3.5 3-4'),
  cup: P('M5 8.5h11v6a5 5 0 0 1-5 5h-1a5 5 0 0 1-5-5zM16 10h1.5a2.5 2.5 0 0 1 0 5H16M8.5 3.5c0 1.2 1 1.2 1 2.5M12.5 3.5c0 1.2 1 1.2 1 2.5'),
  drink: P('M7 7h10l-1.3 13a1.5 1.5 0 0 1-1.5 1.5H9.8a1.5 1.5 0 0 1-1.5-1.5zM12.5 7l1.5-4.5h3M7.5 12h9'),
  wine: P('M7.5 3.5h9l-.8 6a3.7 3.7 0 0 1-7.4 0zM12 13.5v7M8.5 20.5h7'),
  candy: (
    <>
      {C(12, 12, 4)}
      {P('M8.5 10L4 7.5v9L8.5 14M15.5 10L20 7.5v9L15.5 14')}
    </>
  ),
  camera: (
    <>
      {P('M4.5 7.5h3l1.5-2.5h6l1.5 2.5h3a1.5 1.5 0 0 1 1.5 1.5v9a1.5 1.5 0 0 1-1.5 1.5h-15A1.5 1.5 0 0 1 3 18V9a1.5 1.5 0 0 1 1.5-1.5z')}
      {C(12, 13, 3.5)}
    </>
  ),
  phone: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.8" />
      {P('M11 18.5h2')}
    </>
  ),
  phoneOff: (
    <>
      <rect x="6.5" y="2.5" width="11" height="19" rx="2.8" />
      {P('M3.5 3.5l17 17')}
    </>
  ),
  book: P('M12 6.5c-2-1.5-5-2-8.5-1.5v13c3.5-.5 6.5 0 8.5 1.5 2-1.5 5-2 8.5-1.5v-13c-3.5-.5-6.5 0-8.5 1.5zM12 6.5v13'),
  gift: (
    <>
      <rect x="4" y="8.5" width="16" height="4" rx="1" />
      {P('M5.5 12.5v7a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1v-7M12 8.5v12M12 8.5c-1-2.5-4.5-4-5.2-2-.6 1.6 2 2 5.2 2zM12 8.5c1-2.5 4.5-4 5.2-2 .6 1.6-2 2-5.2 2z')}
    </>
  ),
  swords: P('M5 5l10 10M19 5L9 15M12.5 17.5l5-5M6.5 12.5l5 5M16 16l3.5 3.5M8 16l-3.5 3.5'),
  film: (
    <>
      <rect x="3.5" y="4" width="17" height="16" rx="2.5" />
      {P('M7.5 4v16M16.5 4v16M3.5 9h4M3.5 15h4M16.5 9h4M16.5 15h4')}
    </>
  ),
  cart: (
    <>
      {P('M3 4h2.5l2.2 11h10.6l2-8H6.6')}
      {C(9, 19, 1.4)}
      {C(17, 19, 1.4)}
    </>
  ),
  sliders: (
    <>
      {P('M4 7h9M18 7h2M4 17h3M11 17h9')}
      {C(15.5, 7, 2.2)}
      {C(9, 17, 2.2)}
    </>
  ),
  scale: (
    <>
      <rect x="3.5" y="3.5" width="17" height="17" rx="5" />
      {P('M8.5 10a5 5 0 0 1 7 0M12 10l1.2-1.6')}
    </>
  ),
  lotion: P('M9.5 3.5h5M12 3.5v3M8.5 9.5a2.5 2.5 0 0 1 2.5-2.5h2a2.5 2.5 0 0 1 2.5 2.5V19a1.5 1.5 0 0 1-1.5 1.5H10A1.5 1.5 0 0 1 8.5 19zM8.5 13h7'),
  timer: (
    <>
      {C(12, 13.5, 7.5)}
      {P('M12 13.5V9.5M9.5 2.5h5M18.5 6.5l1.5-1.5')}
    </>
  ),
  offline: P('M3.5 3.5l17 17M8.5 16.5a5 5 0 0 1 7 0M5 13a10 10 0 0 1 4-2.5M19 13a10 10 0 0 0-3.6-2.4M2 9.5a15 15 0 0 1 5-3M22 9.5A15 15 0 0 0 11 5.6M12 20h.01'),
  alert: P('M12 4L2.8 19.5h18.4zM12 10v4.5M12 17h.01'),
  dice: (
    <>
      <rect x="4" y="4" width="16" height="16" rx="4" />
      {[[8.5, 8.5], [15.5, 8.5], [12, 12], [8.5, 15.5], [15.5, 15.5]].map(([x, y]) => <circle key={x * 100 + y} cx={x} cy={y} r={1.2} fill="currentColor" stroke="none" />)}
    </>
  ),
  flag: P('M5 21V4M5 4.5c4-2 7 2 14 0v9c-7 2-10-2-14 0'),
  pin: P('M12 21s-6.5-6-6.5-11a6.5 6.5 0 0 1 13 0c0 5-6.5 11-6.5 11zM12 12.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z'),
  repeat: P('M17 3.5l3 3-3 3M4 11.5v-1a4 4 0 0 1 4-4h12M7 20.5l-3-3 3-3M20 12.5v1a4 4 0 0 1-4 4H4'),
  chart: P('M4 20.5h16M7 16.5v-5M12 16.5v-9M17 16.5v-3'),
  lock: (
    <>
      <rect x="5" y="10.5" width="14" height="10" rx="2.5" />
      {P('M8 10.5V8a4 4 0 0 1 8 0v2.5')}
    </>
  ),
  home: P('M4 10.5L12 4l8 6.5V19a1.5 1.5 0 0 1-1.5 1.5h-4v-6h-5v6h-4A1.5 1.5 0 0 1 4 19z'),
  search: (
    <>
      {C(11, 11, 6.5)}
      {P('M16 16l4.5 4.5')}
    </>
  ),
  bolt: P('M13 3L5 13.5h6L10 21l8-10.5h-6z'),
  star: P('M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z'),
  bike: (
    <>
      {C(6, 16, 3.5)}
      {C(18, 16, 3.5)}
      {P('M6 16l4-7h5l3 7M10 9l3 7h-7M13.5 6.5h2.5')}
    </>
  ),
  ball: (
    <>
      {C(12, 12, 8.5)}
      {P('M5 6.5c3 2 3 9 0 11M19 6.5c-3 2-3 9 0 11')}
    </>
  ),
  sofa: P('M5 11V8.5a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 8.5V11M3.5 13a1.5 1.5 0 0 1 3 0v1.5h11V13a1.5 1.5 0 0 1 3 0v4.5h-17zM5.5 17.5v2M18.5 17.5v2'),
  noSmoke: P('M3.5 3.5l17 17M4 14.5h9.5v3H4zM17 14.5h3v3h-3M16 6c0 2 2 2 2 4M19 5c0 2 2 2 2 4'),
  hand: P('M8 12.5V6a1.5 1.5 0 0 1 3 0v5M11 11V4.5a1.5 1.5 0 0 1 3 0V11M14 11V6a1.5 1.5 0 0 1 3 0v7c0 4.5-2.5 7.5-6 7.5-2.5 0-4-1.5-5.5-4L4 13.5a1.5 1.5 0 0 1 2.5-1.5L8 14'),
  arrowRight: P('M4.5 12h15M13.5 6l6 6-6 6'),
  stretch: (
    <>
      {C(12, 4.5, 1.8)}
      {P('M4 8.5l8 1.5 8-1.5M12 10v4.5l-3.5 6M12 14.5l3.5 6')}
    </>
  ),
  spa: P('M12 20.5c-4.5 0-8-3-8-7 2.5 0 5.5 1.5 8 4.5 2.5-3 5.5-4.5 8-4.5 0 4-3.5 7-8 7zM12 18c-2-2.5-2-7 0-10.5 2 3.5 2 8 0 10.5z'),
  diamond: P('M7 4h10l4 5.5-9 11-9-11zM3 9.5h18M12 20.5L9 9.5l3-5.5 3 5.5z'),
  flower: (
    <>
      {C(12, 12, 2.3)}
      {P('M12 9.7c-1.6-1.8-1.6-4.4 0-6.2 1.6 1.8 1.6 4.4 0 6.2zM12 14.3c1.6 1.8 1.6 4.4 0 6.2-1.6-1.8-1.6-4.4 0-6.2zM9.7 12c-1.8 1.6-4.4 1.6-6.2 0 1.8-1.6 4.4-1.6 6.2 0zM14.3 12c1.8-1.6 4.4-1.6 6.2 0-1.8 1.6-4.4 1.6-6.2 0z')}
    </>
  ),
  wind: P('M3.5 9h11a2.5 2.5 0 1 0-2.5-2.5M3.5 15h14a2.5 2.5 0 1 1-2.5 2.5M3.5 12h8'),
  heartbeat: P('M12 20s-7.5-4.6-7.5-10.2A4.3 4.3 0 0 1 12 7a4.3 4.3 0 0 1 7.5 2.8C19.5 15.4 12 20 12 20zM6.5 12.5h3l1.5-2.5 2 4 1.5-1.5h3'),
} satisfies Record<string, ReactNode>;

export type IconName = keyof typeof ICONS;

/** Emoji → Icon. Varianten (FE0E/FE0F, Hautfarben) werden vorher entfernt. */
const EMOJI_ICON: Record<string, IconName> = {
  '💧': 'drop', '✅': 'check', '☑': 'check', '🔥': 'flame', '💪': 'dumbbell', '🏋': 'dumbbell',
  '🎉': 'party', '🥳': 'party', '✨': 'sparkles', '🌟': 'sparkles', '⭐': 'star',
  '👟': 'steps', '🚶': 'steps', '🥾': 'steps', '🏆': 'trophy', '🥇': 'medal', '🏅': 'medal',
  '🔔': 'bell', '🌱': 'sprout', '🌿': 'sprout', '🌳': 'sprout', '🥦': 'salad', '🥗': 'salad',
  '💡': 'bulb', '🏃': 'run', '🤸': 'stretch', '🧘': 'lotus',
  '♥': 'heart', '❤': 'heart', '💛': 'heart', '💚': 'heart', '💞': 'heart', '♡': 'heart',
  '📝': 'note', '✍': 'note', '🎯': 'target', '💊': 'pill', '👫': 'people', '👥': 'people', '🤝': 'people',
  '😴': 'moon', '🌙': 'moon', '🛏': 'bed', '🛌': 'bed',
  '📅': 'calendar', '🗓': 'calendar', '📆': 'calendar',
  '☀': 'sun', '🌞': 'sun', '🌅': 'sunrise', '⏸': 'pause', '▶': 'play', '⏭': 'skip',
  '🙂': 'smile', '😄': 'smile', '😊': 'smile', '😐': 'neutral', '😕': 'frown', '😣': 'frown',
  '⏳': 'hourglass', '⏱': 'timer', '🕒': 'timer',
  '🍽': 'utensils', '🍴': 'utensils', '🍳': 'pan', '🍲': 'bowl', '🥘': 'bowl', '🍛': 'bowl', '🍝': 'bowl', '🥣': 'bowl', '🍜': 'bowl',
  '🐟': 'fish', '🍗': 'drumstick', '🌯': 'wrap', '🥪': 'wrap', '🥞': 'cake', '🍰': 'cake', '🍎': 'apple', '🍠': 'apple',
  '☕': 'cup', '🍵': 'cup', '🧃': 'drink', '🥤': 'drink', '🍷': 'wine', '🍬': 'candy',
  '📷': 'camera', '📲': 'phone', '📱': 'phone', '📵': 'phoneOff', '📖': 'book', '🎁': 'gift', '⚔': 'swords',
  '🎞': 'film', '🛒': 'cart', '⚙': 'sliders', '⚖': 'scale', '🧴': 'lotion',
  '📡': 'offline', '⚠': 'alert', '🎲': 'dice', '🏁': 'flag', '📍': 'pin', '📌': 'pin', '🔁': 'repeat',
  '📊': 'chart', '🔒': 'lock', '🏠': 'home', '🔍': 'search', '⚡': 'bolt', '🚴': 'bike', '🎾': 'ball',
  '🛋': 'sofa', '🚭': 'noSmoke', '👋': 'hand', '🙋': 'hand', '👏': 'hand', '👉': 'arrowRight',
  '🧖': 'spa', '💎': 'diamond', '🌸': 'flower', '🦋': 'flower', '🌪': 'wind', '💓': 'heartbeat',
};

function iconFor(e: string): IconName | undefined {
  return EMOJI_ICON[e.replace(/[\uFE0E\uFE0F]|[\u{1F3FB}-\u{1F3FF}]|\u200D.*$/gu, '').trim()];
}

/** Hat dieses Emoji ein Icon? */
export function hasIcon(e: string | null | undefined): boolean {
  return Boolean(e && iconFor(e));
}

export function Icon({ name, className }: { name: IconName; className?: string }) {
  return (
    <svg
      className={className ? `icon ${className}` : 'icon'}
      viewBox="0 0 24 24"
      width="1em"
      height="1em"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {ICONS[name]}
    </svg>
  );
}

/** Icon für ein Emoji; ohne passendes Icon bleibt das Emoji selbst stehen. */
export function Glyph({ e, className }: { e: string | null | undefined; className?: string }) {
  if (!e) return null;
  const name = iconFor(e);
  if (name) return <Icon name={name} className={className ? `glyph ${className}` : 'glyph'} />;
  return <span className={className ? `glyph-emoji ${className}` : 'glyph-emoji'} aria-hidden="true">{e}</span>;
}
