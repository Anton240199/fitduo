// Story-Seite als Bild (1080 × 1350) – gezeichnet mit Canvas in den App-Farben,
// ohne externe Bibliothek. Teilen per Web Share (iPhone: „Bild sichern“), sonst Download.
import type { StoryPage } from './story';

const css = (name: string, fallback: string) => getComputedStyle(document.documentElement).getPropertyValue(name).trim() || fallback;

function wrap(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(' ');
  const lines: string[] = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (ctx.measureText(test).width > maxWidth && line) {
      lines.push(line);
      line = w;
    } else line = test;
  }
  if (line) lines.push(line);
  return lines;
}

/** Schriftgröße so wählen, dass der Text in höchstens maxLines Zeilen passt */
function fit(ctx: CanvasRenderingContext2D, text: string, start: number, min: number, maxWidth: number, maxLines: number, weight = 700) {
  for (let size = start; size >= min; size -= 4) {
    ctx.font = `${weight} ${size}px system-ui, -apple-system, "Segoe UI", sans-serif`;
    const lines = wrap(ctx, text, maxWidth);
    if (lines.length <= maxLines) return { size, lines };
  }
  ctx.font = `${weight} ${min}px system-ui, -apple-system, "Segoe UI", sans-serif`;
  return { size: min, lines: wrap(ctx, text, maxWidth).slice(0, maxLines) };
}

export function drawStoryPage(page: StoryPage, index: number, total: number, footer: string): HTMLCanvasElement {
  const W = 1080;
  const H = 1350;
  const c = document.createElement('canvas');
  c.width = W;
  c.height = H;
  const ctx = c.getContext('2d')!;
  const bg = css('--bg', '#F5EFE6');
  const card = css('--card', '#FBF7F0');
  const text = css('--text', '#3B332B');
  const muted = css('--muted', '#6F6355');
  const accent = css('--accent-strong', '#5F6E43');
  const soft = css('--accent-soft', '#E6EAD9');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  // Karte
  ctx.fillStyle = card;
  ctx.beginPath();
  ctx.roundRect(60, 60, W - 120, H - 120, 48);
  ctx.fill();
  // Fortschritt
  const gap = 10;
  const barW = (W - 240 - gap * (total - 1)) / total;
  for (let i = 0; i < total; i++) {
    ctx.fillStyle = i <= index ? accent : soft;
    ctx.beginPath();
    ctx.roundRect(120 + i * (barW + gap), 120, barW, 10, 5);
    ctx.fill();
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  // Emoji
  ctx.font = '150px "Apple Color Emoji", "Segoe UI Emoji", "Noto Color Emoji", sans-serif';
  ctx.fillText(page.emoji, W / 2, 400);
  // Titel
  ctx.fillStyle = muted;
  ctx.font = '600 48px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(page.title, W / 2, 500);
  // Große Zahl / Aussage
  ctx.fillStyle = accent;
  const big = fit(ctx, page.big, 150, 64, W - 260, 3);
  let y = 520 + big.size;
  for (const l of big.lines) {
    ctx.fillText(l, W / 2, y);
    y += big.size * 1.1;
  }
  // Untertitel und Zeilen
  ctx.fillStyle = text;
  y += 20;
  if (page.sub) {
    const sub = fit(ctx, page.sub, 46, 34, W - 260, 3, 500);
    for (const l of sub.lines) {
      ctx.fillText(l, W / 2, y);
      y += sub.size * 1.3;
    }
  }
  ctx.fillStyle = muted;
  for (const line of page.lines ?? []) {
    const s = fit(ctx, line, 40, 30, W - 260, 2, 500);
    y += 14;
    for (const l of s.lines) {
      if (y > H - 220) break;
      ctx.fillText(l, W / 2, y);
      y += s.size * 1.3;
    }
  }
  // Fußzeile
  ctx.fillStyle = accent;
  ctx.font = '700 40px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText('FitDuo', W / 2, H - 150);
  ctx.fillStyle = muted;
  ctx.font = '500 32px system-ui, -apple-system, "Segoe UI", sans-serif';
  ctx.fillText(footer, W / 2, H - 105);
  return c;
}

/** Teilen (wenn möglich) oder herunterladen. Gibt zurück, was passiert ist. */
export async function exportStoryPage(page: StoryPage, index: number, total: number, footer: string, fileName: string): Promise<'geteilt' | 'gespeichert' | 'abgebrochen'> {
  const canvas = drawStoryPage(page, index, total, footer);
  const blob = await new Promise<Blob | null>((res) => canvas.toBlob(res, 'image/png'));
  if (!blob) throw new Error('Bild konnte nicht erstellt werden.');
  const file = new File([blob], fileName, { type: 'image/png' });
  const nav = navigator as Navigator & { canShare?: (d: ShareData) => boolean };
  if (nav.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'FitDuo Rückblick' });
      return 'geteilt';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'abgebrochen';
      // sonst unten herunterladen
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'gespeichert';
}
