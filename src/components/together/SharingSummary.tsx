import { Glyph } from '../Icon';

/**
 * Übersicht, was die andere Person in FitDuo sieht und was privat bleibt.
 * Gleicher Text in der Einrichtung und unter Profil → Gemeinsames.
 */
export default function SharingSummary({ name }: { name: string }) {
  return (
    <div className="stack">
      <p className="share-head">Sichtbar für {name}</p>
      <ul className="share-list">
        <li><Glyph e="✅" /> <span>Wie viele deiner Ringe zu sind: Schritte, Wasser, Training und wie viele Gewohnheiten du heute geschafft hast</span></li>
        <li><Glyph e="✅" /> <span>Aktivitäten, Workouts und euren gemeinsamen Kalender</span></li>
        <li><Glyph e="✅" /> <span>Eigene Rezepte, deinen Wochenplan und die gemeinsame Einkaufsliste</span></li>
        <li><Glyph e="✅" /> <span>Gewohnheiten und Fotos, die du ausdrücklich freigibst</span></li>
        <li><Glyph e="✅" /> <span>Deine Gewichtsveränderung nur in Prozent, nie in Kilo</span></li>
      </ul>
      <p className="share-head">Bleibt privat</p>
      <ul className="share-list">
        <li className="private"><Glyph e="🔒" /> <span>Gewicht in Kilo, Körpermaße und Check-ins</span></li>
        <li className="private"><Glyph e="🔒" /> <span>Fotos, die du nicht freigibst, und die Namen nicht freigegebener Gewohnheiten</span></li>
        <li className="private"><Glyph e="🔒" /> <span>Dein „Nein“ beim Rezept-Matching – nur gemeinsame Herzen werden zum Match</span></li>
      </ul>
    </div>
  );
}
