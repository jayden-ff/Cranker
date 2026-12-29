import { pixels } from './surfaces';

self.onmessage = (e: MessageEvent) => {
  const { id, mat, size, detail } = e.data, p = pixels(mat, size, detail);
  (self as unknown as { postMessage(m: unknown, t: Transferable[]): void }).postMessage({ id, p }, [p.col, p.nm, p.ro].filter((a) => a !== null).map((a) => a.buffer as ArrayBuffer));
};
