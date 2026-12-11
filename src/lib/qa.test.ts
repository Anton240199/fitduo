import { afterEach, describe, expect, it, vi } from 'vitest';
import { keepaliveFetch } from './supabase';
import { once } from './inflight';
import { softHyphen } from './format';

describe('QA: Netzwerk-Helfer', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('sendet kleine Schreibzugriffe mit keepalive, Lesen und Uploads normal', async () => {
    const calls: (RequestInit | undefined)[] = [];
    vi.stubGlobal('fetch', (_: unknown, init?: RequestInit) => {
      calls.push(init);
      return Promise.resolve(new Response('[]'));
    });
    await keepaliveFetch('https://x.supabase.co/rest/v1/habit_logs', { method: 'POST', body: '{"done":true}' });
    await keepaliveFetch('https://x.supabase.co/rest/v1/habit_logs?select=*');
    await keepaliveFetch('https://x.supabase.co/rest/v1/notes', { method: 'POST', body: 'x'.repeat(70_000) });
    await keepaliveFetch('https://x.supabase.co/storage/v1/object/photos/a.jpg', { method: 'POST', body: 'jpg' });
    expect(calls.map((c) => c?.keepalive ?? false)).toEqual([true, false, false, false]);
  });

  it('bündelt gleichzeitige gleiche Anfragen, lädt danach wieder frisch', async () => {
    let n = 0;
    const run = () => new Promise<number>((r) => setTimeout(() => r(++n), 5));
    const [a, b] = await Promise.all([once('k', run), once('k', run)]);
    expect([a, b, n]).toEqual([1, 1, 1]);
    expect(await once('k', run)).toBe(2);
  });

  it('weiche Trennstellen nur für bekannte lange Wörter', () => {
    expect(softHyphen('Muskelaufbau')).toBe('Muskel­aufbau');
    expect(softHyphen('Profi')).toBe('Profi');
  });
});
