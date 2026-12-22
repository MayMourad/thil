/// <reference lib="webworker" />
import { analyse } from './analysis';
import { optimize } from './optimize';

type Msg =
  | { id: number; kind: 'analyse'; payload: Parameters<typeof analyse>[0] }
  | { id: number; kind: 'optimize'; payload: { sc: Parameters<typeof optimize>[0]; cfg: Parameters<typeof optimize>[1] } };

self.onmessage = (e: MessageEvent<Msg>) => {
  const m = e.data;
  try {
    if (m.kind === 'analyse') {
      const r = analyse(m.payload);
      (self as unknown as Worker).postMessage({ id: m.id, ok: true, result: r });
    } else {
      let last = 0;
      const r = optimize(m.payload.sc, m.payload.cfg, (p) => {
        const now = performance.now();
        if (now - last > 80) {
          last = now;
          (self as unknown as Worker).postMessage({ id: m.id, progress: p });
        }
      });
      (self as unknown as Worker).postMessage({ id: m.id, ok: true, result: r });
    }
  } catch (err) {
    (self as unknown as Worker).postMessage({ id: m.id, ok: false, error: err instanceof Error ? err.message : String(err) });
  }
};
