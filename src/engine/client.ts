import { analyse, type AnalysisResult } from './analysis';
import { optimize, type OptimizeConfig, type OptimizeResult } from './optimize';
import type { Scenario } from './types';

/** Thin promise wrapper around the engine Web Worker (falls back to the main thread). */
let worker: Worker | null = null;
let seq = 0;
const pending = new Map<number, { resolve: (v: unknown) => void; reject: (e: Error) => void; progress?: (p: number) => void }>();

function getWorker(): Worker | null {
  if (worker) return worker;
  if (typeof Worker === 'undefined') return null;
  try {
    worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
    worker.onmessage = (e: MessageEvent) => {
      const d = e.data as { id: number; ok?: boolean; result?: unknown; error?: string; progress?: number };
      const p = pending.get(d.id);
      if (!p) return;
      if (d.progress !== undefined) { p.progress?.(d.progress); return; }
      pending.delete(d.id);
      if (d.ok) p.resolve(d.result);
      else p.reject(new Error(d.error ?? 'Engine error'));
    };
    worker.onerror = () => {
      for (const [, p] of pending) p.reject(new Error('Engine worker failed'));
      pending.clear();
      worker = null;
    };
    return worker;
  } catch {
    return null;
  }
}

function call<T>(kind: 'analyse' | 'optimize', payload: unknown, progress?: (p: number) => void): Promise<T> {
  const w = getWorker();
  if (!w) {
    // main-thread fallback
    return new Promise((resolve, reject) =>
      setTimeout(() => {
        try {
          if (kind === 'analyse') resolve(analyse(payload as Scenario) as T);
          else {
            const { sc, cfg } = payload as { sc: Scenario; cfg: OptimizeConfig };
            resolve(optimize(sc, cfg, progress) as T);
          }
        } catch (e) {
          reject(e as Error);
        }
      }, 0),
    );
  }
  const id = ++seq;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, { resolve: resolve as (v: unknown) => void, reject, progress });
    w.postMessage({ id, kind, payload: JSON.parse(JSON.stringify(payload)) });
  });
}

export const engine = {
  analyse: (sc: Scenario) => call<AnalysisResult>('analyse', sc),
  optimize: (sc: Scenario, cfg: OptimizeConfig, progress?: (p: number) => void) => call<OptimizeResult>('optimize', { sc, cfg }, progress),
};
