// Spreads battles over a few processor cores.
import path from 'path';
import { isMainThread, parentPort, Worker } from 'worker_threads';
import type { Situation } from './battle';
import type { Outcome, PlayOptions } from './play';

export const CORES = 4;
interface Job { id: number; situation: Situation; seed: number; options: PlayOptions }

export class Lab {
  private workers: Worker[] = [];
  private idle: Worker[] = [];
  private queue: { job: Job; done: (o: Outcome) => void; fail: (e: Error) => void }[] = [];
  private running = new Map<Worker, { done: (o: Outcome) => void; fail: (e: Error) => void }>();
  private next = 0;

  constructor(cores = CORES) {
    for (let i = 0; i < cores; i++) {
      const w = new Worker(path.join(__dirname, 'worker.mjs'));
      w.on('message', (m: { ok: boolean; value: any }) => {
        const r = this.running.get(w)!;
        this.running.delete(w);
        this.idle.push(w);
        m.ok ? r.done(m.value) : r.fail(new Error(m.value));
        this.feed();
      });
      w.on('error', e => { this.running.get(w)?.fail(e as Error); this.running.delete(w); });
      this.workers.push(w);
      this.idle.push(w);
    }
  }
  private feed() {
    while (this.idle.length && this.queue.length) {
      const w = this.idle.pop()!;
      const { job, done, fail } = this.queue.shift()!;
      this.running.set(w, { done, fail });
      w.postMessage(job);
    }
  }
  play(situation: Situation, battles: number, options: PlayOptions = {}, firstSeed = 1): Promise<Outcome[]> {
    const all = Array.from({ length: battles }, (_, i) => new Promise<Outcome>((done, fail) => {
      this.queue.push({ job: { id: this.next++, situation, seed: firstSeed + i, options }, done, fail });
    }));
    this.feed();
    return Promise.all(all);
  }
  close() { return Promise.all(this.workers.map(w => w.terminate())); }
}

if (!isMainThread && parentPort) {
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { playOut } = require('./play') as typeof import('./play');
  parentPort.on('message', (j: Job) => {
    try { parentPort!.postMessage({ ok: true, value: playOut(j.situation, j.seed, j.options) }); }
    catch (e) { parentPort!.postMessage({ ok: false, value: (e as Error).message }); }
  });
}
