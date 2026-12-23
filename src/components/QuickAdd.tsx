import { useEffect, useState } from 'react';
import Sheet from './Sheet';
import { PRIMARY_COUNT, loadUsage, rankActions, recordUse, type QuickActionId } from '../lib/quickadd';
import { Glyph } from './Icon';

/**
 * „+“ unten rechts (über der Tab-Leiste, mit dem Daumen erreichbar) und das
 * Sheet mit den häufigsten Eingaben. Die Seite des Ziel-Tabs führt die Aktion
 * aus (siehe intent in App.tsx).
 */
export default function QuickAdd({ onAction }: { onAction: (id: QuickActionId) => void }) {
  const [open, setOpen] = useState(false);
  // Beim Öffnen frisch lesen, damit häufig Genutztes sofort nach vorn rückt
  const [usage, setUsage] = useState(loadUsage);
  const ranked = rankActions(usage);
  const primary = ranked.slice(0, PRIMARY_COUNT);
  const rest = ranked.slice(PRIMARY_COUNT);
  const tucked = useTuckOnScroll();

  function pick(id: QuickActionId) {
    recordUse(id);
    setOpen(false);
    onAction(id);
  }

  return (
    <>
      <button className={`fab${tucked ? ' fab-tucked' : ''}`} aria-label="Schnell eintragen" aria-haspopup="dialog" onClick={() => {
          setUsage(loadUsage());
          setOpen(true);
        }}>
        <span aria-hidden="true">+</span>
      </button>
      {open && (
        <Sheet title="Schnell eintragen" onClose={() => setOpen(false)}>
          <div className="quick-grid">
            {primary.map((a) => (
              <button key={a.id} className="quick-tile" onClick={() => pick(a.id)}>
                <span className="quick-emoji" aria-hidden="true"><Glyph e={a.emoji} /></span>
                <span>{a.label}</span>
              </button>
            ))}
          </div>
          <p className="quick-label" id="quick-more-label">Weitere</p>
          <div className="chips quick-more" role="group" aria-labelledby="quick-more-label">
            {rest.map((a) => (
              <button key={a.id} className="chip" onClick={() => pick(a.id)}>
                <span aria-hidden="true"><Glyph e={a.emoji} /></span> {a.label}
              </button>
            ))}
          </div>
          <p className="muted small">Was du oft nutzt, rückt automatisch nach oben.</p>
        </Sheet>
      )}
    </>
  );
}

/**
 * Beim Herunterscrollen rückt das „+“ aus dem Weg, damit es keine Listen
 * verdeckt. Es kommt zurück beim Hochscrollen, oben und am Seitenende.
 */
function useTuckOnScroll() {
  const [tucked, setTucked] = useState(false);
  useEffect(() => {
    let last = window.scrollY;
    let raf = 0;
    const check = () => {
      raf = 0;
      const y = window.scrollY;
      const atEnd = window.innerHeight + y >= document.documentElement.scrollHeight - 96;
      if (y < 80 || atEnd) setTucked(false);
      else if (y > last + 8) setTucked(true);
      else if (y < last - 8) setTucked(false);
      if (Math.abs(y - last) > 8) last = y;
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(check);
    };
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      cancelAnimationFrame(raf);
    };
  }, []);
  return tucked;
}