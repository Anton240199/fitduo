import { describe, expect, it } from 'vitest';
import { CATALOG } from './exerciseCatalog';
import { DEMOS, FLOOR, MIN_FRAME_W, VIEW_H, VIEW_W, cycleT, figureAt, frameOf, shapesAt, solveIK } from './exerciseDemo';

describe('Übungs-Skizzen', () => {
  it('gibt es für jede Übung der Übungsliste, mit drei Tipps', () => {
    for (const c of CATALOG) {
      const d = DEMOS[c.id];
      expect(d, c.id).toBeDefined();
      expect(d.tips).toHaveLength(3);
      for (const tip of d.tips) expect(tip.length, c.id).toBeGreaterThan(10);
    }
    // keine Skizzen ohne Übung
    const ids = new Set(CATALOG.map((c) => c.id));
    for (const id of Object.keys(DEMOS)) expect(ids.has(id), id).toBe(true);
  });

  it('bleiben im Bild und liefern nur gültige Zahlen', () => {
    for (const [id, d] of Object.entries(DEMOS)) {
      for (const t of [0, 0.25, 0.5, 0.75, 1]) {
        for (const s of shapesAt(d, t)) {
          const pts = s.t === 'line' ? [s.a, s.b] : s.t === 'circle' ? [s.c0] : [[s.x, s.y] as [number, number]];
          for (const [x, y] of pts) {
            expect(Number.isFinite(x) && Number.isFinite(y), `${id} t=${t}`).toBe(true);
            expect(x, `${id} x t=${t}`).toBeGreaterThanOrEqual(-2);
            expect(x, `${id} x t=${t}`).toBeLessThanOrEqual(VIEW_W + 2);
            expect(y - (s.t === 'circle' ? s.r : 0), `${id} y t=${t}`).toBeGreaterThanOrEqual((d.top ?? 0) - 2);
            expect(y, `${id} y t=${t}`).toBeLessThanOrEqual(VIEW_H + 2);
          }
        }
      }
    }
  });

  it('hält Füße am Boden fest, wenn sie dort stehen sollen', () => {
    for (const [id, d] of Object.entries(DEMOS)) {
      if (d.view === 'front') continue;
      const la = d.a.leg;
      const lb = d.b.leg;
      if (!('to' in la) || !('to' in lb) || la.rel || lb.rel || la.to[1] < FLOOR - 6) continue;
      for (const t of [0, 0.5, 1]) {
        const ankle = figureAt(d, t).leg[1];
        expect(ankle[1], `${id} t=${t}`).toBeGreaterThan(FLOOR - 16);
        expect(ankle[1], `${id} t=${t}`).toBeLessThanOrEqual(FLOOR);
      }
    }
  });

  it('IK erreicht erreichbare Ziele und streckt bei zu weiten', () => {
    const [, end] = solveIK([0, 0], [10, 30], 24, 22, 1);
    expect(end[0]).toBeCloseTo(10, 5);
    expect(end[1]).toBeCloseTo(30, 5);
    const [mid, far] = solveIK([0, 0], [0, 100], 24, 22, 1);
    expect(Math.hypot(far[0], far[1])).toBeCloseTo(46, 0);
    expect(Math.abs(mid[0])).toBeLessThan(2);
  });

  it('läuft in einer weichen Schleife von Start zu Ende und zurück', () => {
    expect(cycleT(0, 3000)).toBe(0);
    expect(cycleT(1600, 3000)).toBe(1);
    expect(cycleT(3000, 3000)).toBe(0);
    const mid = cycleT(900, 3000);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);
  });

  it('Bildausschnitt umschließt die ganze Bewegung und zeigt den Boden', () => {
    for (const [id, d] of Object.entries(DEMOS)) {
      const [x, y, w, h] = frameOf(d);
      expect(w / h, id).toBeCloseTo(VIEW_W / VIEW_H, 1);
      expect(w, id).toBeGreaterThanOrEqual(MIN_FRAME_W - 0.1);
      if (d.floor !== false) expect(y + h, id).toBeGreaterThan(FLOOR);
      for (const t of [0, 0.3, 0.5, 0.8, 1]) {
        for (const s of shapesAt(d, t)) {
          if (s.c === 'floor') continue;
          const pts = s.t === 'line' ? [s.a, s.b] : s.t === 'circle' ? [s.c0] : [[s.x, s.y], [s.x + s.w, s.y + s.h]];
          for (const [px, py] of pts) {
            expect(px, `${id} x`).toBeGreaterThanOrEqual(x);
            expect(px, `${id} x`).toBeLessThanOrEqual(x + w);
            expect(py, `${id} y`).toBeGreaterThanOrEqual(y);
            expect(py, `${id} y`).toBeLessThanOrEqual(y + h);
          }
        }
      }
    }
  });
});