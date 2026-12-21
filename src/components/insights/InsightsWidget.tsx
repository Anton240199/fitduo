import { useMemo } from 'react';
import { insights } from '../../lib/insights';
import { useDismissed, useRecentDataset } from '../../lib/useInsights';
import type { Profile } from '../../lib/types';
import { InsightList, useUndoDismiss } from './parts';
import { Glyph } from '../Icon';

/** Höchstens 3 Insights auf „Heute“; ohne passende Insights kein Platzhalter */
export default function InsightsWidget({ profile, onOpen }: { profile: Profile; onOpen: () => void }) {
  const { status, data } = useRecentDataset(profile);
  const { dismissed, dismiss, restore } = useDismissed();
  const { hide, toast } = useUndoDismiss(dismiss, restore);
  const list = useMemo(() => (data ? insights(data.ds, dismissed).slice(0, 3) : []), [data, dismissed]);

  if (status !== 'ready' || (!list.length && !toast)) return null;
  return (
    <div className="card stack">
      <div className="card-head">
        <div className="card-title"><Glyph e="💡" /> Für dich entdeckt</div>
        <button className="btn-link" onClick={onOpen}>Wochenreport</button>
      </div>
      {list.length > 0 && <InsightList items={list} onDismiss={hide} />}
      {toast}
    </div>
  );
}
