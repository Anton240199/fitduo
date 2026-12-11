// Gleiche Anfragen, die gleichzeitig laufen, nur einmal senden.
// Kein Cache: Sobald die Antwort da ist, lädt der nächste Aufruf wieder frisch.
const running = new Map<string, Promise<unknown>>();

export function once<T>(key: string, run: () => PromiseLike<T>): Promise<T> {
  const hit = running.get(key) as Promise<T> | undefined;
  if (hit) return hit;
  const p = Promise.resolve(run()).finally(() => running.delete(key));
  running.set(key, p);
  return p;
}
