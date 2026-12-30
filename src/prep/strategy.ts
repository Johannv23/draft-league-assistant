// Finds team plans the way a player reasons: pick an anchor the other team struggles
// to break, work out what does break it, then find partners that cover those holes.
// Everything here is computed or looked up. Nothing is a win-rate.
import fs from 'fs';
import path from 'path';
import { calculate, Field, Generations, Move, Pokemon } from '@smogon/calc';
import type Database from 'better-sqlite3';
import { FORMAT } from '../config/format';
import { movesFor, MoveRow } from './analyse';
import type { Mon, Roster } from './roster';

type Stat = 'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe';
interface Build { nature: string; evs: Partial<Record<Stat, number>>; label: string }
interface UsageRow {
  sample: number; abilities: [string, number][]; items: [string, number][]; moves: [string, number][];
  spreads: { nature: string; sp: number[]; share: number }[];
}
interface UsageFile { source: { name: string; url: string; note: string }; pokemon: Record<string, UsageRow> }

export const USAGE = JSON.parse(
  fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'usage.json'), 'utf8')) as UsageFile;

const gen = Generations.get(FORMAT.calcGeneration as any);
const toID = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, '');
const STATS: Stat[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
const LIKELY = 0.15;
/** Survives at least this many of their strongest likely hits, at maximum damage, to count as holding. */
export const HOLD_HITS = 3;

type Weather = 'Sun' | 'Rain' | 'Sand' | 'Snow' | undefined;
const SETS_WEATHER: Record<string, Weather> = { Drizzle: 'Rain', Drought: 'Sun', 'Sand Stream': 'Sand', 'Snow Warning': 'Snow' };

export interface Profile {
  mon: Mon;
  /** Moves they probably carry, or every practical legal move when there are no statistics. */
  moves: MoveRow[];
  status: { id: string; share: number }[];
  ability: string;
  builds: Build[];
  known: boolean;
  speed: number;
  weight: number;
}

const evs = (sp: number[]) => Object.fromEntries(STATS.map((s, i) => [s, sp[i]])) as Record<Stat, number>;

function make(mon: Mon, ability: string, b: Build, boosts?: object): Pokemon {
  return new Pokemon(gen, mon.id, {
    name: mon.name as any, ability: ability as any, nature: b.nature as any, evs: b.evs as any,
    item: (mon.requiredItem ?? undefined) as any, boosts: boosts as any,
  });
}
const speedOf = (mon: Mon, b: Build) => make(mon, mon.abilities[0], b).rawStats.spe;

export function profile(db: Database.Database, mon: Mon, weather?: Weather): Profile {
  const u = USAGE.pokemon[mon.id];
  const all = movesFor(db, mon, { weather }).filter(m => m.usable);
  const share = new Map(u?.moves ?? []);
  const likely = all.filter(m => (share.get(m.id) ?? 0) >= LIKELY);
  const known = !!u && likely.length > 0;
  const physical = mon.base.atk >= mon.base.spa;
  const builds: Build[] = known
    ? u!.spreads.slice(0, 5).map(s => ({ nature: s.nature, evs: evs(s.sp), label: 'common' }))
    : [{ nature: physical ? 'Jolly' : 'Timid', evs: { hp: 2, [physical ? 'atk' : 'spa']: 32, spe: 32 }, label: 'assumed' }];
  return {
    mon, known, builds,
    moves: known ? likely : all.filter(m => (m.category === 'Physical') === physical),
    status: (u?.moves ?? []).filter(([id, s]) => s >= LIKELY && !all.some(m => m.id === id)).map(([id, s]) => ({ id, share: s })),
    ability: mon.abilities.find(a => toID(a) === u?.abilities[0]?.[0]) ?? mon.abilities[0],
    speed: Math.max(...builds.map(b => speedOf(mon, b))),
    weight: mon.usage ? mon.usage.games : 1,
  };
}

function damage(att: Pokemon, def: Pokemon, m: MoveRow, weather?: Weather) {
  const r = calculate(gen, att, def, new Move(gen, m.name, { ability: att.ability, item: att.item } as any),
    new Field({ gameType: FORMAT.gameType, weather }));
  const d = r.damage as any;
  const [lo, hi] = typeof d === 'number' ? [d, d]
    : Array.isArray(d[0]) ? [d.reduce((n: number, h: number[]) => n + h[0], 0), d.reduce((n: number, h: number[]) => n + h[h.length - 1], 0)]
      : [d[0], d[d.length - 1]];
  return { lo, hi, hp: def.maxHP() };
}

/** Maximum-roll hits needed to KO, letting Stamina raise Defense after each one. 9 means "more than 8". */
export function hitsToKO(attacker: Mon, aAbility: string, aBuild: Build, defender: Mon, dAbility: string, dBuild: Build,
  m: MoveRow, weather?: Weather): number {
  let taken = 0;
  for (let n = 1; n <= 8; n++) {
    const boost = dAbility === 'Stamina' ? { def: Math.min(6, n - 1) } : undefined;
    const d = damage(make(attacker, aAbility, aBuild), make(defender, dAbility, dBuild, boost), m, weather);
    if (d.hi === 0) return 9;
    taken += d.hi;
    if (taken >= d.hp) return n;
  }
  return 9;
}

export interface Break { move: MoveRow; hits: number }

/** The fastest any of their likely moves, on any common build, takes this Pokémon down. */
function worstHit(p: Profile, me: Mon, ability: string, build: Build, weather?: Weather): Break | null {
  let worst: Break | null = null;
  for (const m of p.moves) for (const b of p.builds) {
    const hits = hitsToKO(p.mon, p.ability, b, me, ability, build, m, weather);
    if (!worst || hits < worst.hits) worst = { move: m, hits };
  }
  return worst;
}

function myBuilds(me: Mon): Build[] {
  const usage = USAGE.pokemon[me.id]?.spreads.slice(0, 4).map(s => ({ nature: s.nature, evs: evs(s.sp), label: 'common' })) ?? [];
  const physical = me.base.atk >= me.base.spa;
  return [...usage,
    { nature: physical ? 'Impish' : 'Bold', evs: { hp: 32, def: 32, spd: 2 }, label: 'physically bulky' },
    { nature: physical ? 'Careful' : 'Calm', evs: { hp: 32, spd: 32, def: 2 }, label: 'specially bulky' }];
}

/** My fast attacking builds, used when a partner's job is to remove something. */
function attackBuilds(m: MoveRow): Build[] {
  const s = m.category === 'Physical' ? 'atk' : 'spa';
  const [power, fast] = s === 'atk' ? ['Adamant', 'Jolly'] : ['Modest', 'Timid'];
  return [
    { nature: power, evs: { hp: 2, [s]: 32, spe: 32 }, label: 'attacker' },
    { nature: fast, evs: { hp: 2, [s]: 32, spe: 32 }, label: 'fast attacker' },
  ];
}

export interface Removal { move: string; nature: string; low: number; accuracy: number | null; rain: boolean }

/** Outspeeds every common build and KOs all of them even on the lowest roll. */
export function removesFirst(db: Database.Database, me: Mon, p: Profile, weather?: Weather): Removal | null {
  let best: Removal | null = null;
  const ability = mainAbility(me);
  const catchy = ['firstimpression', 'fakeout', 'steelbeam'];
  for (const m of movesFor(db, me, { weather }).filter(x => x.usable && !catchy.includes(x.id) && (x.accuracy ?? 100) >= 80)) {
    for (const b of attackBuilds(m)) {
      if (speedOf(me, b) <= p.speed) continue;
      const low = Math.min(...p.builds.map(t => {
        const d = damage(make(me, ability, b), make(p.mon, p.ability, t), m, weather);
        return (d.lo / d.hp) * 100;
      }));
      if (low < 100 || p.ability === 'Sturdy') continue;
      const r: Removal = { move: m.name, nature: b.nature, low: Math.floor(low), accuracy: m.accuracy, rain: weather === 'Rain' };
      const score = (x: Removal) => (x.accuracy ?? 100) * 1000 + x.low;
      if (!best || score(r) > score(best)) best = r;
    }
  }
  return best;
}

function mainAbility(me: Mon): string {
  const top = USAGE.pokemon[me.id]?.abilities[0]?.[0];
  return me.abilities.find(a => toID(a) === top) ?? me.abilities[0];
}

// ---- Covering a hole ---------------------------------------------------------

export type CoverKind = 'removes' | 'redirects' | 'weakens' | 'holds';
export interface Cover { by: string; id: string; kind: CoverKind; text: string; needsRain: boolean }

const REDIRECT_MOVES = [['ragepowder', 'Rage Powder'], ['followme', 'Follow Me']] as const;
const REDIRECT_ABILITY: Record<string, string> = { 'Lightning Rod': 'Electric', 'Storm Drain': 'Water' };

function covers(db: Database.Database, anchor: Anchor, hole: Hole, partner: Mon): Cover[] {
  const out: Cover[] = [];
  const knows = db.prepare('SELECT 1 FROM learnsets WHERE pokemon_id = ? AND move_id = ?');
  const p = hole.profile;
  const base = { by: partner.name, id: partner.id };
  const dry = removesFirst(db, partner, p);
  const wet = dry ? null : removesFirst(db, partner, p, 'Rain');
  const r = dry ?? wet;
  if (r) {
    out.push({ ...base, kind: 'removes', needsRain: !dry,
      text: `${partner.name} moves first and KOs it with ${r.move}${dry ? '' : ' in rain'} (at least ${r.low}% to every common build${r.accuracy ? `, ${r.accuracy}% accurate` : ''}). Needs ${r.nature}, max Speed and attack.` });
  }
  // Redirection only works on single-target moves, and powder misses Grass-types.
  const breakers = hole.breakers;
  for (const [id, name] of REDIRECT_MOVES) {
    if (!knows.get(partner.id, id) || (id === 'ragepowder' && p.mon.types.includes('Grass'))) continue;
    const single = breakers.filter(m => !m.spread);
    if (!single.length) continue;
    const b = { nature: 'Hardy', evs: {}, label: '' };
    const immune = single.filter(m => p.builds.every(x => damage(make(p.mon, p.ability, x), make(partner, mainAbility(partner), b), m).hi === 0));
    const missed = breakers.filter(m => m.spread).map(m => m.name);
    out.push({ ...base, kind: 'redirects', needsRain: false,
      text: `${partner.name}'s ${name} pulls ${single.map(m => m.name).join(', ')} away${immune.length ? `, and it is immune to ${immune.map(m => m.name).join(', ')}` : ''}.${missed.length ? ` It does not stop ${missed.join(', ')}, which hits both of you.` : ''}` });
  }
  for (const a of partner.abilities) {
    const type = REDIRECT_ABILITY[a];
    const pulled = breakers.filter(m => m.type === type && !m.spread);
    if (type && pulled.length) out.push({ ...base, kind: 'redirects', needsRain: false, text: `${partner.name}'s ${a} pulls in ${pulled.map(m => m.name).join(', ')}.` });
    const w = SETS_WEATHER[a];
    if (w) {
      const after = worstHit(p, anchor.mon, anchor.ability, anchor.build, w);
      if (after && after.hits > hole.hits) {
        out.push({ ...base, kind: 'weakens', needsRain: w === 'Rain',
          text: `${partner.name}'s ${a} means ${anchor.mon.name} survives longer: ${hitWord(after.hits)} instead of ${hitWord(hole.hits)}.` });
      }
    }
  }
  for (const b of myBuilds(partner)) {
    const w = worstHit(p, partner, mainAbility(partner), b);
    if (w && w.hits >= HOLD_HITS) {
      out.push({ ...base, kind: 'holds', needsRain: false, text: `${partner.name} can switch in on it: it takes ${hitWord(w.hits)} to KO (${b.nature}, ${b.label} build).` });
      break;
    }
  }
  return out;
}
const hitWord = (n: number) => (n >= 9 ? 'more than 8 hits' : n === 1 ? '1 hit' : `${n} hits`);

// ---- Anchors and plans ---------------------------------------------------------

interface Hole { profile: Profile; hits: number; breakers: MoveRow[] }
interface Anchor {
  mon: Mon; ability: string; build: Build; score: number;
  holds: { profile: Profile; hits: number; move: string }[]; holes: Hole[];
}

function findAnchor(me: Mon, opp: Profile[]): Anchor {
  const usage = USAGE.pokemon[me.id];
  const abilities = usage ? me.abilities.filter(a => usage.abilities.some(([id]) => id === toID(a))) : me.abilities;
  let best: Anchor | null = null;
  for (const ability of abilities.length ? abilities : me.abilities) for (const build of myBuilds(me)) {
    const a: Anchor = { mon: me, ability, build, score: 0, holds: [], holes: [] };
    for (const p of opp) {
      const w = worstHit(p, me, ability, build);
      if (!w || w.hits >= HOLD_HITS) {
        a.holds.push({ profile: p, hits: w?.hits ?? 9, move: w?.move.name ?? 'nothing' });
        a.score += p.weight;
      } else {
        const breakers = p.moves.filter(m => p.builds.some(b => hitsToKO(p.mon, p.ability, b, me, ability, build, m) < HOLD_HITS));
        a.holes.push({ profile: p, hits: w.hits, breakers });
      }
    }
    if (!best || a.score > best.score) best = a;
  }
  return best!;
}

export function warningsFor(db: Database.Database, team: Mon[], usesRain: boolean): string[] {
  const out: string[] = [];
  const learn = (m: Mon, id: string) => !!db.prepare('SELECT 1 FROM learnsets WHERE pokemon_id = ? AND move_id = ?').get(m.id, id);
  const top = (m: Mon) => mainAbility(m);
  for (const rod of team) {
    const type = REDIRECT_ABILITY[top(rod)];
    if (!type) continue;
    for (const ally of team.filter(x => x !== rod)) {
      const u = USAGE.pokemon[ally.id]?.moves ?? [];
      const hit = movesFor(db, ally, { weather: 'Rain' }).filter(m => m.type === type && !m.spread && u.some(([id, s]) => id === m.id && s >= LIKELY));
      if (hit.length) out.push(`${rod.name}'s ${top(rod)} also pulls in your own ${ally.name}'s ${hit.map(m => m.name).join(', ')}. Don't use them side by side.`);
    }
  }
  const megas = team.filter(m => m.isMega);
  if (megas.length > 1) out.push(`${megas.map(m => m.name).join(' and ')} can't both Mega Evolve in one game.`);
  if (usesRain && !team.some(m => m.abilities.includes('Drizzle')) && !team.some(m => learn(m, 'raindance'))) out.push('This plan needs rain, but nobody here sets it.');
  return out;
}

export interface Plan {
  anchor: { name: string; ability: string; nature: string; spread: string; build: string };
  holds: { name: string; hits: string; move: string }[];
  holes: { name: string; hits: string; moves: string[]; covers: Cover[] }[];
  four: string[]; six: string[]; uncovered: string[]; warnings: string[];
  /** Share of their season appearances (or of their roster) the four has an answer to. */
  covered: number;
}

export interface OpponentPlan { name: string; text: string }

/** What their likely sets are set up to do. */
export function opponentPlans(opp: Profile[]): OpponentPlan[] {
  const has = (p: Profile, id: string) => p.status.find(s => s.id === id) ;
  const out: OpponentPlan[] = [];
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  for (const p of opp) {
    const tr = has(p, 'trickroom');
    if (tr) {
      const slow = opp.filter(o => o !== p && o.known && o.speed <= 90).map(o => o.mon.name);
      out.push({ name: 'Trick Room', text: `${p.mon.name} usually carries it (${pct(tr.share)} of ladder sets).${slow.length ? ` It exists to let ${slow.join(', ')} move first.` : ''}${p.ability === 'Magic Bounce' ? ' Magic Bounce reflects Taunt, so you have to KO it or outlast it.' : ''}` });
    }
    const tw = has(p, 'tailwind');
    if (tw) out.push({ name: 'Tailwind', text: `${p.mon.name} usually carries it (${pct(tw.share)}).${p.ability === 'Gale Wings' ? ' At full HP, Gale Wings makes it go first.' : ''}` });
    const w = SETS_WEATHER[p.ability];
    if (w) out.push({ name: w, text: `${p.mon.name}'s ${p.ability} sets ${w.toLowerCase()} and replaces yours if it comes in later.` });
    if (p.ability === 'Grassy Surge') out.push({ name: 'Grassy Terrain', text: `${p.mon.name} sets it, which gives Grassy Glide priority and weakens Earthquake and Bulldoze.` });
  }
  return out;
}

export function findPlans(db: Database.Database, me: Roster, opp: Roster, count = 3) {
  const profiles = opp.mons.map(m => profile(db, m));
  const total = profiles.reduce((n, p) => n + p.weight, 0) || 1;
  const anchors = me.mons.map(m => findAnchor(m, profiles)).sort((a, b) => b.score - a.score);

  // What each of my Pokémon answers by itself, reused by every plan.
  const removes = new Map(me.mons.map(m => [m.id, new Set(profiles.filter(p => removesFirst(db, m, p)).map(p => p.mon.id))]));
  const removesWet = new Map(me.mons.map(m => [m.id, new Set(profiles.filter(p => removesFirst(db, m, p, 'Rain')).map(p => p.mon.id))]));
  const holds = new Map(anchors.map(a => [a.mon.id, new Set(a.holds.map(h => h.profile.mon.id))]));

  const plans: Plan[] = anchors.slice(0, count).map(a => {
    const partners = me.mons.filter(m => m !== a.mon);
    const holes = a.holes.map(h => ({ hole: h, covers: partners.flatMap(m => covers(db, a, h, m)) }));
    const answers = (team: Mon[], p: Profile) => {
      const rain = team.some(m => mainAbility(m) === 'Drizzle');
      return team.some(m => holds.get(m.id)!.has(p.mon.id) || (rain ? removesWet : removes).get(m.id)!.has(p.mon.id)) ||
        holes.some(x => x.hole.profile === p && x.covers.some(c => c.kind !== 'weakens' && (!c.needsRain || rain) && team.some(m => m.id === c.id)));
    };
    const value = (team: Mon[]) => {
      const rain = team.some(m => mainAbility(m) === 'Drizzle');
      const covered = profiles.reduce((n, p) => n + (answers(team, p) ? p.weight : 0), 0) / total;
      // Second-best goal: more than one way to handle each hole in the anchor.
      const depth = holes.reduce((n, x) => n + Math.min(2, new Set(x.covers.filter(c => (!c.needsRain || rain) && team.some(m => m.id === c.id)).map(c => c.id)).size) * x.hole.profile.weight, 0) / total;
      return covered + 0.25 * depth - 0.15 * warningsFor(db, team, false).length;
    };
    let four: Mon[] = [];
    let bestValue = -Infinity;
    for (let i = 0; i < partners.length; i++) for (let j = i + 1; j < partners.length; j++) for (let k = j + 1; k < partners.length; k++) {
      const team = [a.mon, partners[i], partners[j], partners[k]];
      const v = value(team);
      if (v > bestValue) { bestValue = v; four = team; }
    }
    const six = [...four];
    while (six.length < Math.min(FORMAT.bring, me.mons.length)) {
      const next = me.mons.filter(m => !six.includes(m)).sort((x, y) => value([...six, y]) - value([...six, x]))[0];
      six.push(next);
    }
    const rain = four.some(m => mainAbility(m) === 'Drizzle');
    const order = (c: Cover) => (four.some(m => m.id === c.id) ? 0 : 10) + ['removes', 'redirects', 'holds', 'weakens'].indexOf(c.kind);
    return {
      anchor: { name: a.mon.name, ability: a.ability, nature: a.build.nature, build: a.build.label,
        spread: STATS.filter(s => a.build.evs[s]).map(s => `${a.build.evs[s]} ${s}`).join(' / ') },
      holds: a.holds.sort((x, y) => y.profile.weight - x.profile.weight).map(h => ({ name: h.profile.mon.name, hits: hitWord(h.hits), move: h.move })),
      holes: holes.sort((x, y) => y.hole.profile.weight - x.hole.profile.weight).map(x => ({
        name: x.hole.profile.mon.name, hits: hitWord(x.hole.hits), moves: x.hole.breakers.map(m => m.name),
        covers: x.covers.sort((c, d) => order(c) - order(d)),
      })),
      four: four.map(m => m.name), six: six.map(m => m.name),
      uncovered: profiles.filter(p => !answers(four, p)).map(p => p.mon.name),
      covered: Math.round(profiles.reduce((n, p) => n + (answers(four, p) ? p.weight : 0), 0) / total * 100),
      warnings: warningsFor(db, six, rain),
    };
  });
  return {
    plans, opponent: opponentPlans(profiles), usage: USAGE.source,
    weighted: profiles.some(p => p.mon.usage), noData: profiles.filter(p => !p.known).map(p => p.mon.name),
  };
}
