import { useState } from 'react';
import Sheet from './Sheet';
import { HELP, type HelpTopic } from '../lib/help';

/** Kleiner „i“-Knopf neben einem Fachbegriff; öffnet eine kurze Erklärung. */
export default function InfoButton({ topic }: { topic: HelpTopic }) {
  const [open, setOpen] = useState(false);
  const h = HELP[topic];
  return (
    <>
      <button type="button" className="info-btn" aria-label={`Erklärung: ${h.title}`} onClick={() => setOpen(true)}>
        i
      </button>
      {open && (
        <Sheet title={h.title} onClose={() => setOpen(false)}>
          <p>{h.text}</p>
          <button className="btn" onClick={() => setOpen(false)}>Verstanden</button>
        </Sheet>
      )}
    </>
  );
}
