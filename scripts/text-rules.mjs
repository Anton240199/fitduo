// Sprachregeln für FitDuo: sammelt alle sichtbaren Texte aus src/ und den
// Edge Functions (JSX-Text, Strings, Template-Strings) per TypeScript-Compiler
// und prüft sie auf typische Fehler. Genutzt von scripts/text-inventory.mjs
// (Bericht) und src/lib/texte.test.ts (Regressionstest).
// Regeln und Glossar: siehe SPRACHPRUEFUNG.md
import ts from 'typescript';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

const NBSP = '\u00a0';

// Strings, die kein Oberflächentext sind (Klassen, Schlüssel, Pfade, SQL-Spalten, SVG …)
const codeLike = (s) =>
  !/[A-Za-zÄÖÜäöüß]/.test(s) ||
  /^[a-z0-9_\-./:#?=&%@*+[\]()]+$/.test(s) || // klassen-/schlüsselartig
  /^(https?:|\/|\.\/|\.\.\/|data:|mailto:)/.test(s) ||
  (/^[\w-]+(\s+[\w-]+)*$/.test(s) && /^[a-z]/.test(s) && !/[äöüß]/.test(s) && s.split(' ').every((w) => /^[a-z0-9-]+$/.test(w))) || // "btn small ghost"
  /^(select|insert|update|delete)\b|\bfrom\b.*\bwhere\b/i.test(s) ||
  /^[A-Z_]+$/.test(s) ||
  /^[a-z]+(\.[a-z]+)+$/.test(s) ||
  /^M-?\d/.test(s); // SVG-Pfad

const NON_UI_CALLS = new Set(['from', 'select', 'eq', 'neq', 'in', 'order', 'rpc', 'getItem', 'setItem', 'removeItem', 'querySelector', 'querySelectorAll', 'addEventListener', 'removeEventListener', 'channel', 'on', 'upsert', 'gte', 'lte', 'lt', 'gt', 'is', 'match', 'contains', 'filter', 'require', 'import', 'createElement', 'getElementById', 'matchMedia', 'postMessage', 'storage', 'createSignedUrl', 'createSignedUrls', 'remove', 'upload', 'like', 'ilike', 'not', 'or', 'limit', 'range', 'single', 'maybeSingle', 'emulateMedia', 'get', 'set', 'has', 'delete', 'toLocaleString', 'toLocaleDateString', 'toLocaleTimeString', 'DateTimeFormat', 'NumberFormat', 'padStart', 'split', 'join', 'replace', 'startsWith', 'endsWith', 'includes', 'test', 'log', 'warn', 'error', 'fetch', 'Error']);
const NON_UI_PROPS = new Set(['className', 'key', 'id', 'type', 'role', 'name', 'htmlFor', 'inputMode', 'autoComplete', 'enterKeyHint', 'mode', 'variant', 'kind', 'status', 'src', 'href', 'rel', 'target', 'd', 'viewBox', 'fill', 'stroke', 'strokeLinecap', 'strokeLinejoin', 'transform', 'xmlns', 'pattern', 'accept', 'capture', 'lang', 'dir', 'loading', 'decoding', 'tabIndex', 'method', 'onConflict', 'ignoreDuplicates', 'preserveAspectRatio', 'textAnchor', 'dominantBaseline', 'fontWeight', 'aria-live', 'aria-hidden', 'aria-current', 'aria-haspopup', 'aria-controls', 'aria-describedby', 'aria-labelledby', 'sizes', 'media', 'as', 'crossOrigin', 'width', 'height', 'step', 'min', 'max', 'value', 'defaultValue', 'color', 'style']);

/** Alle Oberflächentexte als { file, line, text } (Leerraum zusammengefasst, NBSP bleibt erhalten) */
export function collectTexts(root = process.cwd(), dirs = ['src', 'supabase/functions']) {
  const files = [];
  const walk = (d) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(tsx?)$/.test(f) && !/\.test\.ts$/.test(f) && !/\.d\.ts$/.test(f)) files.push(p);
    }
  };
  for (const d of dirs) walk(join(root, d));

  const out = [];
  for (const file of files) {
    const src = readFileSync(file, 'utf8');
    const sf = ts.createSourceFile(file, src, ts.ScriptTarget.Latest, true, file.endsWith('x') ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
    const rel = relative(root, file).replaceAll('\\', '/');
    const add = (node, text) => {
      const t = text.replaceAll('&nbsp;', NBSP).replaceAll('&shy;', '').replace(/[ \t\r\n]+/g, ' ').trim();
      if (!t || codeLike(t)) return;
      const { line } = sf.getLineAndCharacterOfPosition(node.getStart());
      out.push({ file: rel, line: line + 1, text: t });
    };
    const skip = (node) => {
      const p = node.parent;
      if (!p) return false;
      if (ts.isImportDeclaration(p) || ts.isExportDeclaration(p) || ts.isExternalModuleReference(p)) return true;
      if (ts.isLiteralTypeNode(p)) return true; // 'a' | 'b'
      if (ts.isElementAccessExpression(p) && p.argumentExpression === node) return true;
      if (ts.isPropertyAssignment(p) && p.name === node) return true;
      if (ts.isCaseClause(p)) return true;
      if (ts.isBinaryExpression(p) && /^(===|!==|==|!=)$/.test(p.operatorToken.getText())) return true;
      if (ts.isJsxAttribute(p) && NON_UI_PROPS.has(p.name.getText())) return true;
      if (ts.isJsxExpression(p) && p.parent && ts.isJsxAttribute(p.parent) && NON_UI_PROPS.has(p.parent.name.getText())) return true;
      if (ts.isCallExpression(p)) {
        const callee = p.expression;
        const name = ts.isPropertyAccessExpression(callee) ? callee.name.getText() : callee.getText();
        if (NON_UI_CALLS.has(name)) return true;
      }
      if (ts.isPropertyAssignment(p) && /^(className|key|id|type|kind|icon|route|path|table|column|storageKey|tag|unit_key|source|metric|drink|category|area|ring|value|slot)$/.test(p.name.getText())) return true;
      return false;
    };
    const visit = (node) => {
      if (ts.isJsxText(node)) add(node, node.getText());
      else if ((ts.isStringLiteral(node) || ts.isNoSubstitutionTemplateLiteral(node)) && !skip(node)) add(node, node.text);
      else if (ts.isTemplateExpression(node) && !skip(node)) {
        let t = node.head.text;
        for (const span of node.templateSpans) t += '{…}' + span.literal.text;
        add(node, t);
      }
      ts.forEachChild(node, visit);
    };
    visit(sf);
  }
  return out;
}

// ---------- Prüfregeln: [Kategorie, Muster, Meldung] ----------
const UNIT = '(kg|km|km/h|kcal|ml|cm|min|min/km|Min\\.|Std\\.|Sek\\.|Wdh\\.|Uhr|g|l|h|s|%)';
export const RULES = [
  ['Leerzeichen', /\S {2,}\S/, 'doppeltes Leerzeichen'],
  ['Leerzeichen', /\s[,.;:!?](\s|$)/, 'Leerzeichen vor Satzzeichen'],
  ['Leerzeichen', new RegExp(`(\\d|…\\}) ${UNIT}(?![\\wäöüÄÖÜß])`), 'normales Leerzeichen zwischen Zahl und Einheit (NBSP nutzen)'],
  ['Typografie', /"[^"]*"/, 'gerade Anführungszeichen'],
  ['Typografie', /(^|\s)'[^']+'(\s|[.,!?]|$)/, 'einfache gerade Anführungszeichen'],
  ['Typografie', /[A-Za-zäöü]'s\b/, 'gerader Apostroph (’ nutzen)'],
  ['Typografie', /\.\.\./, 'drei Punkte statt …'],
  ['Typografie', /\s-\s/, 'Bindestrich statt Gedankenstrich'],
  ['Typografie', /\bz\.B\.|\bz\. B(?!\.)|\bu\.a\.|\bd\.h\.|\bca(?!\.)\s\d/, 'Abkürzung ohne Leerzeichen/Punkt'],
  ['Typografie', /\d%/, 'Prozent ohne Leerzeichen'],
  ['Einheiten', /(\d|…\})[ \u00a0](Min|Std|Sek)(?![.\wäöü])/, 'Abkürzung ohne Punkt (min, h oder „Min.“/„Std.“)'],
  ['Grammatik', /[a-zäöüß]\((e|n|en|s|er)\)(\s|[.,!?]|$)/, 'Klammer-Plural – Pluralhelfer nutzen'],
  ['Rechtschreibung', /\b(fuer|ueber|koennen|moechte|waehle|Groesse|groesse|Gewaehl|naechst|zurueck|Uebung|uebung|Schluessel|Ruecken|Fruehst|Getraenk|Maenner|Aender|aender|taeglich|Taeglich|haeufig|spaeter|Spaeter|loesch|Loesch|hinzufuegen|Hinzufuegen|ausfuehren|Gemuese|Kaese|Muesli|Huehn)\w*/, 'ae/oe/ue statt Umlaut'],
  ['Englisch', /\b(Loading|Submit|Cancel|Save|Delete|Error|Retry|Close|Settings|Search|Today|Yesterday|Edit|Done|Lorem|TODO|FIXME|Placeholder|Click|click here|Please|Insights?|Taps?)\b/, 'englischer Rest'],
  ['Konsistenz', /\b(Checkin|Check-In|CheckIn|Glowup|Glow-Up|GlowUp|Push-Notification|Benachrichtigung\w*|E-mail|Email\b)/, 'uneinheitliche Schreibweise (Glossar)'],
  ['Konsistenz', /\bSie\b(?! ist| sind| hat| haben| wird| werden| kann| können| bleibt| bleiben| zählt| zählen| steht| stehen| läuft| laufen| gilt| erscheint| erscheinen| kommt| fehlt| füllen)/, '„Sie“-Anrede?'],
  ['Konsistenz', /\b(Konnte nicht|konnte nicht) (speichern|laden|löschen)\b/, 'Fehlertext ohne Subjekt – „… hat nicht geklappt“'],
  ['Kaputt', /\b(undefined|NaN|null)\b|\[object/, 'technischer Platzhalter'],
];

// Bekannte, gewollte Ausnahmen: [Datei, Text-Muster]
export const ALLOW = [
  ['src/components/health/StepsImport.tsx', /^"ok": true$/], // JSON-Antwort der Schnittstelle (Anleitung Kurzbefehle)
  ['src/components/Sheet.tsx', /^button:not/], // CSS-Selektor
  ['src/lib/storyImage.ts', /px .*sans-serif$/], // Canvas-Schriftangabe
  ['src/pages/PartnerPage.tsx', /\{…\} : \{…\}/], // Spielstand „3 : 2“
];

/** Befunde für eine Textliste: { file, line, text, cat, msg } */
export function findIssues(texts) {
  const findings = [];
  for (const o of texts) {
    if (ALLOW.some(([f, re]) => o.file === f && re.test(o.text))) continue;
    for (const [cat, re, msg] of RULES) if (re.test(o.text)) findings.push({ ...o, cat, msg });
  }
  return findings;
}
