import { createBattle, Situation, SimBattle, step } from './battle';
import { choose, QUICK, quickChoice, Skill, standing } from './player';

export interface Outcome {
  seed: number;
  /** 1 win, 0 loss, 0.5 draw or unfinished. */
  result: number;
  finished: boolean;
  standing: number;
  turns: number;
  log?: string[];
}
export interface PlayOptions { maxTurns?: number; me?: Skill | 'guess'; opponent?: Skill | 'guess'; log?: boolean }

export function playOut(s: Situation, seed: number, o: PlayOptions = {}): Outcome {
  const b: SimBattle = createBattle(s, seed);
  const pick = (seat: 'p1' | 'p2', skill: Skill | 'guess', n: number) =>
    (skill === 'guess' ? quickChoice(b, seat) : choose(b, seat, skill, seed * 131 + n * 17 + (seat === 'p1' ? 0 : 5)));
  const max = o.maxTurns ?? 12;
  for (let n = 0; !b.ended && b.turn <= max && n < max * 3; n++) {
    const [x, y] = [pick('p1', o.me ?? QUICK, n), pick('p2', o.opponent ?? QUICK, n)];
    step(b, x, y);
  }
  return {
    seed, finished: b.ended, turns: Math.min(b.turn, max), standing: standing(b, 'p1'),
    result: b.ended ? (b.winner === 'me' ? 1 : b.winner === 'opponent' ? 0 : 0.5) : 0.5,
    ...(o.log ? { log: b.log } : {}),
  };
}
