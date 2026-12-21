import { useState } from 'react';
import { HINTS, hintSeen, markHint, type HintId } from '../lib/help';
import { Glyph } from './Icon';

/**
 * Einmaliger Hinweis an der Stelle, um die es geht. Verschwindet mit „Verstanden“
 * und kommt nicht wieder (außer über Profil → Hilfe → Hinweise wieder anzeigen).
 */
export default function Hint({ id }: { id: HintId }) {
  const [hidden, setHidden] = useState(() => hintSeen(id));
  if (hidden) return null;
  return (
    <div className="hint" role="note">
      <span aria-hidden="true"><Glyph e="💡" /></span>
      <p>{HINTS[id]}</p>
      <button
        className="btn-link"
        onClick={() => {
          markHint(id);
          setHidden(true);
        }}
      >
        Verstanden
      </button>
    </div>
  );
}
