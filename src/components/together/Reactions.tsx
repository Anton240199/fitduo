import { useCallback, useEffect, useState } from 'react';
import { errorText, supabase } from '../../lib/supabase';
import { REACTIONS, reactionAction, type Reaction } from '../../lib/together';

export interface ReactionRow {
  id: string;
  user_id: string;
  target_key: string;
  target_owner: string;
  emoji: Reaction;
}

/** Reaktionen laden und per Tipp setzen/ändern/entfernen (optimistisch) */
export function useReactions(userId: string) {
  const [rows, setRows] = useState<ReactionRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [available, setAvailable] = useState(true);

  const load = useCallback(async () => {
    const { data, error } = await supabase.from('feed_reactions').select('id, user_id, target_key, target_owner, emoji').order('created_at', { ascending: false }).limit(500);
    if (error) {
      setAvailable(false);
      return;
    }
    setAvailable(true);
    setRows(data as ReactionRow[]);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const react = useCallback(
    async (targetKey: string, owner: string, emoji: Reaction) => {
      setError(null);
      const mine = rows.find((r) => r.user_id === userId && r.target_key === targetKey) ?? null;
      if (mine?.id.startsWith('tmp-')) return; // vorherige Reaktion wird noch gespeichert
      const action = reactionAction(mine?.emoji ?? null, emoji);
      const before = rows;
      // optimistisch
      if (action === 'delete') setRows((rs) => rs.filter((r) => r !== mine));
      else if (action === 'update') setRows((rs) => rs.map((r) => (r === mine ? { ...r, emoji } : r)));
      else setRows((rs) => [{ id: `tmp-${targetKey}`, user_id: userId, target_key: targetKey, target_owner: owner, emoji }, ...rs]);

      const res =
        action === 'delete'
          ? await supabase.from('feed_reactions').delete().eq('id', mine!.id)
          : action === 'update'
            ? await supabase.from('feed_reactions').update({ emoji }).eq('id', mine!.id)
            : await supabase.from('feed_reactions').insert({ user_id: userId, target_key: targetKey, target_owner: owner, emoji });
      if (res.error) {
        setRows(before);
        setError(`Reaktion nicht gespeichert: ${errorText(res.error)}`);
        return;
      }
      if (action === 'insert') load();
    },
    [rows, userId, load],
  );

  return { rows, react, error, available };
}

/** Reaktionsleiste unter einem Feed-Eintrag */
export function ReactionBar({
  targetKey,
  owner,
  userId,
  rows,
  onReact,
  partnerName,
}: {
  targetKey: string;
  owner: string;
  userId: string;
  rows: ReactionRow[];
  onReact: (key: string, owner: string, emoji: Reaction) => void;
  partnerName: string;
}) {
  const here = rows.filter((r) => r.target_key === targetKey);
  if (owner === userId) {
    // Eigener Eintrag: nur anzeigen, was der Partner geschickt hat
    if (here.length === 0) return null;
    return (
      <span className="reaction-received small" aria-label={`${partnerName} hat mit ${here.map((r) => r.emoji).join(' ')} reagiert`}>
        {here.map((r) => r.emoji).join(' ')} von {partnerName}
      </span>
    );
  }
  const mine = here.find((r) => r.user_id === userId)?.emoji ?? null;
  return (
    <div className="reaction-bar" role="group" aria-label="Reagieren">
      {REACTIONS.map((e) => (
        <button key={e} className={mine === e ? 'reaction active' : 'reaction'} aria-pressed={mine === e} onClick={() => onReact(targetKey, owner, e)} aria-label={mine === e ? `Reaktion ${e} entfernen` : `Mit ${e} reagieren`}>
          {e}
        </button>
      ))}
    </div>
  );
}
