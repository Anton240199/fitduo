import { useCallback, useEffect, useState } from 'react';
import { supabase, errorText, publicAnonKey, publicSupabaseUrl } from '../../lib/supabase';
import { relativeTime } from '../../lib/format';
import { isMissingTable } from '../../lib/habits';
import type { ImportToken } from '../../lib/types';
import { Glyph } from '../Icon';

/**
 * Import-Schlüssel für den iPhone-Kurzbefehl verwalten und die Einrichtung
 * erklären. Der Schlüssel wird nur einmal im Klartext gezeigt; gespeichert
 * ist nur sein Hash.
 */
export default function StepsImport({ userId }: { userId: string }) {
  const [tokens, setTokens] = useState<ImportToken[] | null>(null);
  const [fresh, setFresh] = useState<string | null>(null);
  const [label, setLabel] = useState('iPhone');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [confirmRevoke, setConfirmRevoke] = useState<string | null>(null);

  const load = useCallback(async () => {
    const { data, error } = await supabase
      .from('import_tokens')
      .select('id, label, token_hint, created_at, last_used_at, revoked_at')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });
    if (error) {
      if (isMissingTable(error.code)) return setMissing(true);
      return setMsg(errorText(error));
    }
    setTokens(data as ImportToken[]);
  }, [userId]);

  useEffect(() => {
    load();
  }, [load]);

  async function create() {
    setBusy(true);
    setMsg(null);
    const { data, error } = await supabase.rpc('create_import_token', { p_label: label.trim() || 'iPhone' });
    setBusy(false);
    if (error) return setMsg(errorText(error));
    setFresh(String(data));
    load();
  }

  async function revoke(id: string) {
    setBusy(true);
    const { error } = await supabase.rpc('revoke_import_token', { p_id: id });
    setBusy(false);
    setConfirmRevoke(null);
    if (error) return setMsg(errorText(error));
    load();
  }

  async function copy(text: string, what: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(what);
      window.setTimeout(() => setCopied((c) => (c === what ? null : c)), 2000);
    } catch {
      setMsg('Kopieren ging nicht – bitte den Text gedrückt halten und manuell kopieren.');
    }
  }

  if (missing) return <p className="muted small">Der Import per Kurzbefehl braucht Migration 007 (siehe README).</p>;

  const endpoint = `${publicSupabaseUrl}/rest/v1/rpc/import_steps`;
  const active = tokens?.filter((t) => !t.revoked_at) ?? [];

  return (
    <div className="stack">
      <div className="card-title"><Glyph e="📲" /> Automatisch vom iPhone</div>
      <p className="muted small">
        Ein Kurzbefehl liest deine Schritte aus der Health-App und schickt den Tageswert an FitDuo. Dafür brauchst du einen persönlichen Import-Schlüssel. Er kann nur Schritte eintragen, sonst nichts, und du kannst ihn jederzeit widerrufen.
      </p>

      {fresh && (
        <div className="token-box stack" role="status">
          <strong>Dein neuer Schlüssel – nur jetzt sichtbar:</strong>
          <code className="token-code">{fresh}</code>
          <button className="btn small" onClick={() => copy(fresh, 'token')}>{copied === 'token' ? 'Kopiert ✓' : 'Schlüssel kopieren'}</button>
          <p className="muted small">Füge ihn gleich im Kurzbefehl ein. Danach zeigt FitDuo nur noch die letzten 4 Zeichen. Geht er verloren, widerrufe ihn und erstelle einen neuen.</p>
          <button className="btn-link align-start" onClick={() => setFresh(null)}>Ausblenden</button>
        </div>
      )}

      {tokens && active.length > 0 && (
        <ul className="plain">
          {active.map((t) => (
            <li key={t.id} className="token-row">
              <span className="token-info">
                <span>{t.label} <span className="muted small">…{t.token_hint}</span></span>
                <span className="muted small">{t.last_used_at ? `zuletzt genutzt ${relativeTime(t.last_used_at)}` : 'noch nicht genutzt'}</span>
              </span>
              {confirmRevoke === t.id ? (
                <span className="token-actions">
                  <button className="btn small danger" disabled={busy} onClick={() => revoke(t.id)}>Widerrufen</button>
                  <button className="btn-link" onClick={() => setConfirmRevoke(null)}>Abbrechen</button>
                </span>
              ) : (
                <button className="btn-link danger-text" onClick={() => setConfirmRevoke(t.id)}>Widerrufen</button>
              )}
            </li>
          ))}
        </ul>
      )}

      {tokens && active.length < 5 && (
        <div className="row align-end">
          <label>
            Gerät
            <input value={label} maxLength={40} onChange={(e) => setLabel(e.target.value)} />
          </label>
          <button className="btn secondary small" disabled={busy} onClick={create}>{busy ? '…' : 'Schlüssel erstellen'}</button>
        </div>
      )}

      <details className="howto">
        <summary>So richtest du den Kurzbefehl ein</summary>
        <ol className="howto-steps">
          <li>Öffne die App <strong>Kurzbefehle</strong> und tippe auf <strong>+</strong>.</li>
          <li>
            Aktion <strong>„Health-Samples suchen“</strong>: Typ <em>Schritte</em>, Startdatum <em>ist heute</em>, <em>Gruppieren nach: Tag</em>. (Beim ersten Mal fragt das iPhone, ob der Kurzbefehl Schritte lesen darf.)
          </li>
          <li>Aktion <strong>„Statistik berechnen“</strong> bzw. <strong>„Summe berechnen“</strong> auf das Ergebnis, damit ein einziger Tageswert entsteht.</li>
          <li>
            Aktion <strong>„Inhalte von URL abrufen“</strong> mit dieser URL:
            <code className="token-code">{endpoint}</code>
            <button className="btn-link" onClick={() => copy(endpoint, 'url')}>{copied === 'url' ? 'Kopiert ✓' : 'URL kopieren'}</button>
          </li>
          <li>
            Dort auf <strong>„Mehr anzeigen“</strong>: Methode <em>POST</em>. Zwei Header hinzufügen:
            <br />
            <em>apikey</em> = der öffentliche App-Schlüssel{' '}
            <button className="btn-link" onClick={() => copy(publicAnonKey, 'key')}>{copied === 'key' ? 'Kopiert ✓' : 'kopieren'}</button>
            <br />
            <em>Content-Type</em> = <code>application/json</code>
          </li>
          <li>
            Anfragetext <em>JSON</em> mit zwei Feldern: <code>p_token</code> (Text) = dein Import-Schlüssel, <code>p_steps</code> (Zahl) = das Ergebnis aus Schritt 3.
          </li>
          <li>Kurzbefehl einmal antippen. Kommt <code>"ok": true</code> zurück, steht der Wert in FitDuo.</li>
          <li>
            Automatisch: Tab <strong>Automation</strong> → <strong>Tageszeit</strong> (z. B. 21:30, täglich) → den Kurzbefehl wählen → <strong>Sofort ausführen</strong>.
          </li>
        </ol>
        <p className="muted small">
          Der Wert ersetzt den Tageswert (er wird nicht addiert), mehrmals am Tag senden ist also kein Problem. Optional kannst du mit <code>p_day</code> (Datum, z. B. 2026-12-09) bis zu 7 Tage nachtragen. Die Bezeichnungen der Aktionen können je nach iOS-Version leicht abweichen. Weicht der Wert von der Health-App ab, prüfe die Gruppierung nach Tag.
        </p>
        <p className="muted small">
          Der „apikey“ ist der öffentliche Schlüssel, der ohnehin in der App steckt. Geheim ist nur dein Import-Schlüssel.
        </p>
      </details>

      {msg && <p className="error small">{msg}</p>}
    </div>
  );
}
