// "What if" test: replay the same battles with one thing removed and measure the difference.
import type { SetSpec, Situation } from './battle';
import type { Outcome } from './play';

export type Removal =
  | { kind: 'ability' | 'item'; team: 'me' | 'opponent'; index: number }
  | { kind: 'move'; team: 'me' | 'opponent'; index: number; move: string }
  | { kind: 'partner'; team: 'me' | 'opponent'; index: number; replacement: SetSpec };

export function without(s: Situation, r: Removal): Situation {
  const team = s[r.team].map(x => ({ ...x }));
  const mon = team[r.index];
  if (!mon) throw new Error('There is no Pokémon in that position.');
  if (r.kind === 'ability') mon.withoutAbility = true;
  if (r.kind === 'item') {
    if (/-Mega/.test(mon.species)) throw new Error('A Mega needs its stone.');
    mon.item = undefined;
  }
  if (r.kind === 'move') {
    mon.moves = mon.moves.filter(m => m !== r.move);
    if (!mon.moves.length) throw new Error('A Pokémon needs at least one move.');
  }
  if (r.kind === 'partner') team[r.index] = r.replacement;
  return { ...s, [r.team]: team };
}

export interface Difference {
  /** Average change in standing when it is removed. Negative means it was helping me. */
  change: number;
  /** 95% margin of error on that change. */
  margin: number;
  matters: boolean;
  winsWith: number;
  winsWithout: number;
  battles: number;
}

/** Compares battles pairwise by seed. */
export function compare(withIt: Outcome[], withoutIt: Outcome[]): Difference {
  const n = Math.min(withIt.length, withoutIt.length);
  const d = Array.from({ length: n }, (_, i) => withoutIt[i].standing - withIt[i].standing);
  const mean = d.reduce((a, b) => a + b, 0) / n;
  const sd = Math.sqrt(d.reduce((a, x) => a + (x - mean) ** 2, 0) / Math.max(1, n - 1));
  const margin = 1.96 * sd / Math.sqrt(n);
  const avg = (o: Outcome[]) => o.slice(0, n).reduce((a, x) => a + x.result, 0) / n;
  return { change: mean, margin, matters: Math.abs(mean) > margin, winsWith: avg(withIt), winsWithout: avg(withoutIt), battles: n };
}
