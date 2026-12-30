// Chooses moves by trying them in copies of the battle and seeing what happens.
import { Act, actionsFor, dex, join, restore, Seat, SimBattle, snapshot, step } from './battle';

export interface Skill {
  /** Turns played out after each option, using quick guesses. */
  depth: number;
  /** Opponent replies each option is tried against. */
  replies: number;
  /** Options per slot that survive a fast one-turn check. Leave out to test every option fully. */
  keep?: number;
}
export const FULL: Skill = { depth: 2, replies: 2 };
export const QUICK: Skill = { depth: 1, replies: 2, keep: 4 };

const other = (s: Seat): Seat => (s === 'p1' ? 'p2' : 'p1');

/** How well a side is doing: Pokémon left and health left, from -4 to 4, plus a bonus for winning. */
export function standing(b: SimBattle, seat: Seat): number {
  const sum = (s: any) => s.pokemon.reduce((n: number, m: any) => n + (m.fainted ? 0 : 0.5 + 0.5 * (m.hp / m.maxhp)), 0);
  const mine = sum(b[seat]);
  const theirs = sum(b[other(seat)]);
  return mine - theirs + (theirs === 0 ? 3 : 0) - (mine === 0 ? 3 : 0);
}

/** A rough guess at an attack's worth. It only orders options; results always come from the simulator. */
function guess(b: SimBattle, seat: Seat, slot: number, a: Act): number {
  if (a.kind !== 'move' || !a.move) return -1;
  const user = b[seat].active[slot];
  const m = dex.moves.get(a.move);
  if (m.category === 'Status') return 0.05;
  const foes = b[other(seat)].active;
  const hit = (t: any) => {
    if (!t || t.fainted || !dex.getImmunity(m.type, t.types)) return 0;
    const [atk, def] = m.category === 'Physical' ? ['Atk', 'Def'] : ['SpA', 'SpD'];
    // Some abilities only power up certain moves, so the simulator has to be told which move this is.
    const active = dex.getActiveMove(m);
    const attack = b.runEvent(`Modify${atk}`, user, t, active, user.getStat(atk, false, true));
    const defence = b.runEvent(`Modify${def}`, t, user, active, t.getStat(def, false, true));
    const power = (m.basePower || 60) * (Array.isArray(m.multihit) ? 3 : m.multihit || 1);
    const dmg = 22 * power * attack / defence / 50 *
      2 ** dex.getEffectiveness(m.type, t.types) * (user.types.includes(m.type) ? 1.5 : 1) * ((m.accuracy === true ? 100 : m.accuracy) / 100);
    return Math.min(1.2, dmg / t.hp) * (0.4 + 0.6 * t.hp / t.maxhp);
  };
  if (a.target && a.target > 0) return hit(foes[a.target - 1]);
  return 0.75 * foes.reduce((n: number, t: any) => n + hit(t), 0);
}

const pass: Act = { text: 'pass', kind: 'pass', index: -1 };
function ranked(b: SimBattle, seat: Seat, acts: Act[][]): Act[][] {
  return acts.map((list, slot) => list.map(a => ({ a, g: guess(b, seat, slot, a) })).sort((x, y) => y.g - x.g).map(x => x.a));
}
/** Instant choice: the strongest-looking attack in each slot. */
export function quickChoice(b: SimBattle, seat: Seat): string | null {
  const r = ranked(b, seat, actionsFor(b, seat));
  if (!r.length) return null;
  const first = r[0][0] ?? pass;
  for (const second of r[1] ?? [pass]) {
    const j = r.length > 1 ? join([first, second]) : join([first]);
    if (j) return j;
  }
  return null;
}

function replies(b: SimBattle, seat: Seat, n: number): (string | null)[] {
  const r = ranked(b, seat, actionsFor(b, seat));
  if (!r.length) return [null];
  const out: string[] = [];
  for (let i = 0; i < 3 && out.length < n; i++) for (let k = 0; k <= i && out.length < n; k++) {
    const j = join([r[0][Math.min(i - k, r[0].length - 1)], ...(r[1] ? [r[1][Math.min(k, r[1].length - 1)]] : [])]);
    if (j && !out.includes(j)) out.push(j);
  }
  return out.length ? out : [null];
}

/** Tries every option in one slot while the other holds still, then swaps. */
export function choose(b: SimBattle, seat: Seat, skill: Skill, seed: number): string | null {
  const acts = actionsFor(b, seat);
  if (!acts.length) return null;
  if (acts.every(a => a.length === 1)) return join(acts.map(a => a[0]));
  const saved = snapshot(b);
  const foe = other(seat);
  const answers = replies(b, foe, skill.replies);
  const seen = new Map<string, number>();
  const value = (order: string, fast = false): number => {
    const key = (fast ? 'fast ' : '') + order;
    const old = seen.get(key);
    if (old !== undefined) return old;
    const scores = (fast ? answers.slice(0, 1) : answers).map((ans, i) => {
      const c = restore(saved, seed + i * 7919);
      seat === 'p1' ? step(c, order, ans) : step(c, ans, order);
      for (let d = 0; d < (fast ? 0 : skill.depth) && !c.ended; ) {
        if (c.requestState === 'move') d++;
        step(c, quickChoice(c, 'p1'), quickChoice(c, 'p2'));
      }
      return standing(c, seat);
    });
    const v = 0.6 * scores.reduce((x, y) => x + y, 0) / scores.length + 0.4 * Math.min(...scores);
    seen.set(key, v);
    return v;
  };
  const r = ranked(b, seat, acts);
  let best: Act[] = r.map(x => x[0]);
  if (!join(best)) best = [r[0][0], r[1].find(a => join([r[0][0], a])) ?? pass];
  let bestValue = value(join(best)!);
  for (let slot = 0; slot < r.length; slot++) {
    let trials = r[slot].map(a => best.map((x, i) => (i === slot ? a : x)))
      .map(t => ({ t, j: join(t) })).filter((x): x is { t: Act[]; j: string } => !!x.j);
    if (skill.keep && trials.length > skill.keep) {
      const score = new Map(trials.map(x => [x.j, value(x.j, true)]));
      const sorted = [...trials].sort((x, y) => score.get(y.j)! - score.get(x.j)!);
      // Status moves rarely pay off within one turn, so the best few always get a full look.
      const status = sorted.filter(x => x.t[slot].kind === 'move' && dex.moves.get(x.t[slot].move).category === 'Status').slice(0, 2);
      trials = [...new Set([...sorted.slice(0, skill.keep), ...status])];
    }
    for (const { t, j } of trials) {
      const v = value(j);
      if (v > bestValue + 1e-9) { bestValue = v; best = t; }
    }
  }
  return join(best);
}
