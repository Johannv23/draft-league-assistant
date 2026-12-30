import { calculate, Field, Generations, Move, Pokemon } from '@smogon/calc';
import type Database from 'better-sqlite3';
import { calcSpecies } from '../calc/species';
import { FORMAT } from '../config/format';
import type { Mon, Roster } from './roster';

export interface Conditions {
  weather?: 'Sun' | 'Rain' | 'Sand' | 'Snow';
  terrain?: 'Electric' | 'Grassy' | 'Misty' | 'Psychic';
  myTailwind?: boolean;
  theirTailwind?: boolean;
  trickRoom?: boolean;
  /** Held item assumed on non-Mega attackers. Megas are holding their stone. */
  item?: string;
}

export interface MoveRow {
  id: string; name: string; type: string; category: string; accuracy: number | null; priority: number;
  spread: boolean; notes: string[]; usable: boolean;
}

export interface Hit {
  move: string; type: string; accuracy: number | null; spread: boolean; priority: number;
  /** % of HP: lowest roll into the bulkiest legal target, highest roll into the frailest. */
  low: number; high: number;
  notes: string[]; usable: boolean;
  /** Would KO on damage alone, but Sturdy can leave the target on 1 HP. */
  sturdy: boolean;
  /** The calculator's own sentence for each end of the range. */
  lowText: string; highText: string;
}

export type Tier = 'always' | 'can' | 'two' | 'weak' | 'none';
export interface Cell { tier: Tier; best: Hit | null }

const gen = Generations.get(FORMAT.calcGeneration as any);
type Spread = { nature: string; evs: Record<string, number> };

// ---- Moves -----------------------------------------------------------------

// The calculator can't see these conditions, so its number is only a starting point.
const VARIES: Record<string, string> = {
  acrobatics: 'doubled with no item', assurance: 'stronger if the target was already hit',
  avalanche: 'stronger if hit first', payback: 'stronger if moving second', hex: 'stronger into a status condition',
  infernalparade: 'stronger into a status condition', facade: 'stronger when statused', lastrespects: 'grows as allies faint',
  ragefist: 'grows each time it is hit', storedpower: 'grows with boosts', powertrip: 'grows with boosts',
  reversal: 'stronger at low HP', flail: 'stronger at low HP', stompingtantrum: 'stronger after a failed move',
  temperflare: 'stronger after a failed move', eruption: 'weaker as HP drops', waterspout: 'weaker as HP drops',
  gyroball: 'depends on Speed', electroball: 'depends on Speed', fling: 'depends on the item',
  suckerpunch: 'only works if the target attacks', upperhand: 'only works against priority moves',
  fakeout: 'first turn only', firstimpression: 'first turn only', poltergeist: 'fails if the target has no item',
  burnup: 'once only', lashout: 'doubled if its stats were lowered this turn',
};
const NOT_PRACTICAL: Record<string, string> = {
  lastresort: 'needs every other move used first', belch: 'needs a Berry eaten first',
  focuspunch: 'fails if hit first', dreameater: 'target must be asleep', finalgambit: 'user faints',
  spitup: 'needs Stockpile', synchronoise: 'needs a shared type', steelroller: 'needs a terrain',
};
const TAG_NOTES: Record<string, string> = {
  recharge: 'must recharge next turn', charge: 'takes a turn to charge', selfdestruct: 'user faints',
  future: 'lands two turns later', asleep: 'user must be asleep', ohko: 'one-hit KO move: ignores damage, only its accuracy matters',
};

export function movesFor(db: Database.Database, mon: Mon, c: Conditions): MoveRow[] {
  const rows = db.prepare(`SELECT m.* FROM learnsets l JOIN moves m ON m.id = l.move_id
    WHERE l.pokemon_id = ? AND m.category != 'Status'`).all(mon.id) as any[];
  return rows.map(r => {
    const tags: string[] = JSON.parse(r.tags);
    const instant =
      (r.id === 'electroshot' && c.weather === 'Rain') ||
      ((r.id === 'solarbeam' || r.id === 'solarblade') && (c.weather === 'Sun' || mon.abilities.includes('Mega Sol')));
    const blocking = tags.filter(t => !(t === 'charge' && instant)).map(t => TAG_NOTES[t]);
    if (NOT_PRACTICAL[r.id] && !(r.id === 'steelroller' && c.terrain)) blocking.push(NOT_PRACTICAL[r.id]);
    const priority = r.priority + (r.id === 'grassyglide' && c.terrain === 'Grassy' ? 1 : 0);
    return {
      id: r.id, name: r.name, type: r.type, category: r.category, accuracy: r.accuracy, priority,
      spread: r.target === 'allAdjacent' || r.target === 'allAdjacentFoes',
      notes: [...blocking, ...(VARIES[r.id] ? [VARIES[r.id]] : [])],
      usable: blocking.length === 0,
    };
  });
}

// ---- Damage ----------------------------------------------------------------

const MAX = FORMAT.maxPerStat;

/** Attacker with full investment in whatever stat the move uses. */
function attackerSpread(m: MoveRow): Spread {
  if (m.id === 'bodypress') return { nature: 'Impish', evs: { def: MAX } };
  if (m.id === 'gyroball') return { nature: 'Brave', evs: { atk: MAX } };
  if (m.id === 'electroball') return { nature: 'Modest', evs: { spa: MAX, spe: MAX } };
  return m.category === 'Physical'
    ? { nature: 'Adamant', evs: { atk: MAX } }
    : { nature: 'Modest', evs: { spa: MAX } };
}

/** The two legal extremes a defender can be built to, for this move. */
function defenderSpreads(m: MoveRow, hitsDef: boolean): { bulky: Spread; frail: Spread } {
  if (m.id === 'foulplay') {
    return { bulky: { nature: 'Bold', evs: { hp: MAX, def: MAX } }, frail: { nature: 'Lonely', evs: { atk: MAX } } };
  }
  if (m.id === 'gyroball') {
    return { bulky: { nature: 'Relaxed', evs: { hp: MAX, def: MAX } }, frail: { nature: 'Hasty', evs: { spe: MAX } } };
  }
  return hitsDef
    ? { bulky: { nature: 'Bold', evs: { hp: MAX, def: MAX } }, frail: { nature: 'Lonely', evs: {} } }
    : { bulky: { nature: 'Calm', evs: { hp: MAX, spd: MAX } }, frail: { nature: 'Naughty', evs: {} } };
}

const monCache = new Map<string, Pokemon>();
function build(mon: Mon, ability: string, s: Spread, item?: string, attacking = false): Pokemon {
  const held = mon.requiredItem ?? item;
  const key = [mon.id, ability, s.nature, JSON.stringify(s.evs), held, attacking].join('|');
  let p = monCache.get(key);
  if (!p) {
    p = new Pokemon(gen, calcSpecies(mon.id, attacking) ?? mon.id, {
      name: mon.name as any, ability: ability as any, nature: s.nature as any, evs: s.evs as any, item: held as any,
    });
    monCache.set(key, p);
  }
  return p;
}

/** Lowest and highest total across the 16 rolls; multi-hit moves arrive as one list per hit. */
function totals(damage: any): [number, number] {
  if (typeof damage === 'number') return [damage, damage];
  if (Array.isArray(damage[0])) {
    return [damage.reduce((n: number, h: number[]) => n + h[0], 0), damage.reduce((n: number, h: number[]) => n + h[h.length - 1], 0)];
  }
  return [damage[0], damage[damage.length - 1]];
}

function run(att: Pokemon, def: Pokemon, m: MoveRow, c: Conditions, hits?: number) {
  // Full name, not id: the calculator only recognises Weather Ball by its name.
  const move = new Move(gen, m.name, { ability: att.ability, item: att.item, ...(hits ? { hits } : {}) } as any);
  const field = new Field({ gameType: FORMAT.gameType, weather: c.weather, terrain: c.terrain });
  const result = calculate(gen, att, def, move, field);
  const [lo, hi] = totals(result.damage);
  const hp = def.maxHP();
  return { lo: (lo / hp) * 100, hi: (hi / hp) * 100, result };
}

const text = (r: ReturnType<typeof run>) => {
  if (r.hi === 0) return 'No damage (immune, or the move fails).';
  try { return r.result.fullDesc('%', false); } catch { return 'No damage (immune, or the move fails).'; }
};
const round = (n: number) => Math.floor(n * 10) / 10;

/** Every legal damaging move from one Pokémon into another, best first. */
export function hitsBetween(moves: MoveRow[], att: Mon, def: Mon, c: Conditions): Hit[] {
  const out: Hit[] = [];
  for (const m of moves) {
    const data = gen.moves.get(m.id as any);
    if (!data || m.notes.includes(TAG_NOTES.ohko)) continue;
    const hitsDef = data.overrideDefensiveStat ? data.overrideDefensiveStat === 'def' : m.category === 'Physical';
    const as = attackerSpread(m);
    const ds = defenderSpreads(m, hitsDef);
    // Poltergeist needs a target holding something; Leftovers doesn't change damage.
    const held = m.id === 'poltergeist' ? 'Leftovers' : undefined;
    const range = Array.isArray(data.multihit) ? data.multihit : undefined;
    let low: ReturnType<typeof run> | null = null;
    let high: ReturnType<typeof run> | null = null;
    // Abilities are hidden too, so take the extremes over every legal pairing.
    for (const aa of att.abilities) {
      const a = build(att, aa, as, c.item, true);
      const minHits = range ? (aa === 'Skill Link' ? range[1] : range[0]) : undefined;
      for (const da of def.abilities) {
        const l = run(a, build(def, da, ds.bulky, held), m, c, minHits);
        const h = run(a, build(def, da, ds.frail, held), m, c, range?.[1]);
        if (!low || l.lo < low.lo) low = l;
        if (!high || h.hi > high.hi) high = h;
      }
    }
    if (!low || !high || high.hi === 0) continue;
    const notes = [...m.notes];
    if (low.lo === 0) notes.push(`blocked if it has ${low.result.defender.ability}`);
    const multi = (gen.moves.get(m.id as any)?.multihit ?? 1) !== 1;
    const sturdy = high.hi >= 100 && !multi && def.abilities.includes('Sturdy') && !att.abilities.every(a => a === 'Mold Breaker');
    if (sturdy) notes.push('Sturdy survives this from full HP');
    if (att.abilities.includes('Hustle') && m.category === 'Physical') notes.push('less accurate with Hustle');
    out.push({
      move: m.name, type: high.result.move.type, accuracy: m.accuracy, spread: m.spread, priority: m.priority,
      low: round(low.lo), high: round(high.hi), notes, usable: m.usable, sturdy, lowText: text(low), highText: text(high),
    });
  }
  return out.sort((x, y) => rank(y) - rank(x));
}

const TIER_ORDER: Record<Tier, number> = { always: 4, can: 3, two: 2, weak: 1, none: 0 };
export function tierOf(h: Hit): Tier {
  if (h.low >= 100 && !h.sturdy) return 'always';
  if (h.high >= 100) return 'can';
  if (h.high >= 50) return 'two';
  return 'weak';
}
function rank(h: Hit): number {
  const average = ((h.low + h.high) / 2) * ((h.accuracy ?? 100) / 100);
  return (h.usable ? 1e6 : 0) + TIER_ORDER[tierOf(h)] * 1e4 + average;
}

function cell(hits: Hit[]): Cell {
  const best = hits.find(h => h.usable) ?? null;
  return { best, tier: best ? tierOf(best) : 'none' };
}

// ---- Speed -----------------------------------------------------------------

const SPEED_ABILITY: Record<string, (c: Conditions) => boolean> = {
  'Swift Swim': c => c.weather === 'Rain', Chlorophyll: c => c.weather === 'Sun',
  'Sand Rush': c => c.weather === 'Sand', 'Slush Rush': c => c.weather === 'Snow',
  'Surge Surfer': c => c.terrain === 'Electric',
};

function speedStat(mon: Mon, sp: number, nature: 'plus' | 'neutral' | 'minus'): number {
  const n = nature === 'plus' ? 'Timid' : nature === 'minus' ? 'Brave' : 'Hardy';
  return new Pokemon(gen, calcSpecies(mon.id) ?? mon.id, { nature: n as any, evs: { spe: sp } }).rawStats.spe;
}

export interface SpeedRow {
  id: string; name: string; side: 'me' | 'opponent'; min: number; neutralMax: number; max: number; scarf: number | null;
}

export function speedRow(mon: Mon, side: 'me' | 'opponent', c: Conditions): SpeedRow {
  const tailwind = (side === 'me' ? c.myTailwind : c.theirTailwind) ? 2 : 1;
  const boosted = mon.abilities.filter(a => SPEED_ABILITY[a]?.(c));
  const best = tailwind * (boosted.length ? 2 : 1);
  const worst = tailwind * (boosted.length === mon.abilities.length ? 2 : 1);
  const max = speedStat(mon, MAX, 'plus');
  return {
    id: mon.id, name: mon.name, side,
    min: speedStat(mon, 0, 'minus') * worst,
    neutralMax: speedStat(mon, MAX, 'neutral') * best,
    max: max * best,
    scarf: mon.isMega ? null : Math.floor(max * 1.5) * best,
  };
}

export interface SpeedCell {
  verdict: 'always' | 'invest' | 'tie' | 'never';
  /** Fewest Speed points (boosting nature) that beat their fastest non-Scarf build. */
  points: number | null;
}

/** Can I outspeed their fastest non-Choice Scarf build, and what does it cost? */
export function speedCell(mine: Mon, theirs: Mon, c: Conditions): SpeedCell {
  const me = speedRow(mine, 'me', c);
  const them = speedRow(theirs, 'opponent', c);
  if (me.min > them.max) return { verdict: 'always', points: 0 };
  if (me.max < them.max) return { verdict: 'never', points: null };
  if (me.max === them.max) return { verdict: 'tie', points: null };
  const mult = me.max / speedStat(mine, MAX, 'plus');
  for (let sp = 0; sp <= MAX; sp++) {
    if (speedStat(mine, sp, 'plus') * mult > them.max) return { verdict: 'invest', points: sp };
  }
  return { verdict: 'never', points: null };
}

// ---- Whole matchup ---------------------------------------------------------

const SPEED_CONTROL = ['tailwind', 'trickroom', 'icywind', 'electroweb', 'thunderwave', 'scaryface', 'bulldoze', 'stringshot', 'cottonspore', 'nuzzle'];

function teamTools(db: Database.Database, mons: Mon[]) {
  const q = db.prepare('SELECT 1 FROM learnsets WHERE pokemon_id = ? AND move_id = ?');
  const name = db.prepare('SELECT name FROM moves WHERE id = ?');
  return SPEED_CONTROL.map(id => ({
    move: (name.get(id) as { name: string } | undefined)?.name,
    users: mons.filter(m => q.get(m.id, id)).map(m => m.name),
  })).filter((t): t is { move: string; users: string[] } => !!t.move && t.users.length > 0);
}

export function analyse(db: Database.Database, me: Roster, opp: Roster, c: Conditions) {
  const moveMap = new Map([...me.mons, ...opp.mons].map(m => [m.id, movesFor(db, m, c)]));
  const mine = me.mons.map(a => opp.mons.map(d => cell(hitsBetween(moveMap.get(a.id)!, a, d, c))));
  const theirs = opp.mons.map(a => me.mons.map(d => cell(hitsBetween(moveMap.get(a.id)!, a, d, c))));
  const speed = me.mons.map(m => opp.mons.map(o => speedCell(m, o, c)));

  const threats = opp.mons.map((o, i) => {
    const koes = me.mons.filter((_, j) => TIER_ORDER[theirs[i][j].tier] >= 3).map(m => m.name);
    const sureKoes = me.mons.filter((_, j) => theirs[i][j].tier === 'always').map(m => m.name);
    const faster = me.mons.filter((_, j) => {
      const v = speed[j][i].verdict;
      return c.trickRoom ? v !== 'never' : v === 'never';
    }).map(m => m.name);
    const answers = me.mons.map((m, j) => ({ name: m.name, cell: mine[j][i] }))
      .filter(a => TIER_ORDER[a.cell.tier] >= 3)
      .sort((a, b) => rank(b.cell.best!) - rank(a.cell.best!))
      .map(a => ({ name: a.name, move: a.cell.best!.move, low: a.cell.best!.low, high: a.cell.best!.high }));
    const priority = moveMap.get(o.id)!.filter(m => m.usable && (m.priority > 0 || (m.type === 'Flying' && o.abilities.includes('Gale Wings'))))
      .map(m => m.name + (m.type === 'Flying' && m.priority <= 0 ? ' (Gale Wings, full HP)' : ''));
    const ohkoMoves = moveMap.get(o.id)!.filter(m => m.notes.includes(TAG_NOTES.ohko)).map(m => m.name);
    return { id: o.id, name: o.name, types: o.types, abilities: o.abilities, usage: o.usage, koes, sureKoes, faster, answers, priority, ohkoMoves };
  }).sort((a, b) => b.koes.length - a.koes.length || b.sureKoes.length - a.sureKoes.length || b.faster.length - a.faster.length);

  const speeds = [
    ...me.mons.map(m => speedRow(m, 'me', c)), ...opp.mons.map(m => speedRow(m, 'opponent', c)),
  ].sort((a, b) => (c.trickRoom ? a.min - b.min : b.max - a.max));

  return {
    me: { name: me.name, mons: me.mons }, opponent: { name: opp.name, mons: opp.mons },
    conditions: c, mine, theirs, speed, speeds, threats,
    tools: { me: teamTools(db, me.mons), opponent: teamTools(db, opp.mons) },
  };
}
