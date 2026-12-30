// Runs battles in Showdown's own simulator, so every ability, move and item acts at the
// moment it really would. Nothing in here knows any Pokémon, move or ability by name.
import path from 'path';

const SIM = path.join(__dirname, '..', '..', 'vendor', 'showdown', 'sim');
/* eslint-disable @typescript-eslint/no-var-requires */
const { Battle } = require(path.join(SIM, 'battle')) as { Battle: any };
const { State } = require(path.join(SIM, 'state')) as { State: any };
const { Dex } = require(path.join(SIM, 'dex')) as { Dex: any };
const { PRNG } = require(path.join(SIM, 'prng')) as { PRNG: any };
const { Pokemon } = require(path.join(SIM, 'pokemon')) as { Pokemon: any };

export const dex: any = Dex.mod('champions');
export type SimBattle = any;
export type Seat = 'p1' | 'p2';
const NO_ABILITY = 'No Ability';

export interface SetSpec {
  species: string;
  ability?: string;
  item?: string;
  moves: string[];
  nature?: string;
  /** Champions stat points. */
  points?: Partial<Record<'hp' | 'atk' | 'def' | 'spa' | 'spd' | 'spe', number>>;
  /** Starting condition. */
  hp?: number;
  status?: string;
  boosts?: Record<string, number>;
  /** Used by the "what if" test: the ability does nothing, even after Mega Evolving. */
  withoutAbility?: boolean;
}

export interface Situation {
  /** The first two of each team start on the field. */
  me: SetSpec[];
  opponent: SetSpec[];
  weather?: string;
  terrain?: string;
  /** For example "Trick Room". */
  rooms?: string[];
  mySide?: string[];
  theirSide?: string[];
}

// Mega Evolution hands out a new ability, so a switched-off ability has to stay off there too.
const setAbility = Pokemon.prototype.setAbility;
Pokemon.prototype.setAbility = function (this: any, ability: any, ...rest: any[]) {
  return setAbility.call(this, this.set?.withoutAbility ? NO_ABILITY : ability, ...rest);
};

function known(kind: 'species' | 'moves' | 'items' | 'abilities' | 'natures' | 'conditions', name: string): any {
  const found = dex[kind].get(name);
  if (!found.exists) throw new Error(`I don't know "${name}" (${kind}).`);
  if (kind !== 'conditions' && kind !== 'natures' && found.isNonstandard) throw new Error(`${found.name} isn't legal in Champions.`);
  return found;
}

function toSet(s: SetSpec) {
  let species = known('species', s.species);
  let item = s.item ? known('items', s.item).name : '';
  let ability = s.ability;
  if (species.isMega) {
    // Megas start in their base form holding their stone, and Mega Evolve in battle.
    if (item && item !== species.requiredItem) throw new Error(`${species.name} can only hold ${species.requiredItem}.`);
    item = species.requiredItem;
    if (ability && Object.values(species.abilities).includes(ability)) ability = undefined;
    species = known('species', species.baseSpecies);
  }
  const abilities = Object.values(species.abilities) as string[];
  const p = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0, ...s.points };
  const total = Object.values(p).reduce((a, b) => a + b, 0);
  if (total > 66 || Object.values(p).some(v => v < 0 || v > 32)) throw new Error(`${s.species}: stat points must be 0-32 each and 66 at most in total.`);
  if (!s.moves.length || s.moves.length > 4) throw new Error(`${s.species} needs 1 to 4 moves.`);
  return {
    name: species.name, species: species.name, item, nature: known('natures', s.nature ?? 'Hardy').name,
    ability: s.withoutAbility ? NO_ABILITY : ability ? known('abilities', ability).name : abilities[0],
    moves: s.moves.map(m => known('moves', m).id), evs: p, level: 50, withoutAbility: s.withoutAbility,
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
  };
}

export const seedOf = (n: number) => [n & 0xffff, (n >>> 16) & 0xffff, 0x1234, 0x5678];

export function createBattle(s: Situation, seed: number): SimBattle {
  const b = new Battle({
    formatid: 'gen9championslab', seed: seedOf(seed),
    p1: { name: 'me', team: s.me.map(toSet) }, p2: { name: 'opponent', team: s.opponent.map(toSet) },
  });
  if (b.requestState === 'teampreview') b.makeChoices('default', 'default');
  [s.me, s.opponent].forEach((team, i) => team.forEach((spec, j) => {
    const mon = b.sides[i].pokemon[j];
    if (!mon) return;
    if (spec.hp !== undefined) mon.hp = Math.max(1, Math.min(mon.maxhp, Math.round(mon.maxhp * spec.hp / 100)));
    if (spec.status) { mon.setStatus(known('conditions', spec.status).id, null, null, true); }
    if (spec.boosts) mon.setBoost(spec.boosts);
  }));
  const src = b.sides[0].active[0];
  if (s.weather) b.field.setWeather(known('conditions', s.weather).id, src);
  if (s.terrain) b.field.setTerrain(known('conditions', s.terrain).id, src);
  for (const r of s.rooms ?? []) b.field.addPseudoWeather(known('conditions', r).id, src);
  for (const c of s.mySide ?? []) b.sides[0].addSideCondition(known('conditions', c).id, src);
  for (const c of s.theirSide ?? []) b.sides[1].addSideCondition(known('conditions', c).id, b.sides[1].active[0]);
  b.makeRequest?.('move');
  return b;
}

/** A saved position. Each copy gets its own dice, so looking ahead can't reveal real rolls. */
export function snapshot(b: SimBattle): string {
  const { log, inputLog, messageLog } = b;
  b.log = []; b.inputLog = []; b.messageLog = [];
  try { return JSON.stringify(State.serializeBattle(b)); } finally { b.log = log; b.inputLog = inputLog; b.messageLog = messageLog; }
}
export function restore(saved: string, seed: number): SimBattle {
  const b = State.deserializeBattle(saved);
  b.prng = new PRNG(seedOf(seed));
  b.sentLogPos = 0;
  return b;
}

// ---- Choices ------------------------------------------------------------------

export interface Act {
  text: string;
  kind: 'move' | 'switch' | 'pass';
  /** Position of the move or the bench Pokémon. */
  index: number;
  move?: string;
  target?: number;
  mega?: boolean;
}

const PICK_TARGET = new Set(['normal', 'any', 'adjacentFoe']);

/** Everything each active slot could legally try. */
export function actionsFor(b: SimBattle, seat: Seat): Act[][] {
  const side = b[seat];
  const req = side.activeRequest;
  if (!req || req.wait) return [];
  const bench = side.pokemon.map((m: any, i: number) => ({ m, i })).filter(({ m }: any) => !m.fainted && !m.isActive);
  const switches: Act[] = bench.map(({ i }: any) => ({ text: `switch ${i + 1}`, kind: 'switch', index: i }));
  const pass: Act = { text: 'pass', kind: 'pass', index: -1 };
  if (req.forceSwitch) {
    const needed = req.forceSwitch.filter(Boolean).length;
    return req.forceSwitch.map((f: boolean) => (!f ? [pass] : needed > switches.length ? [...switches, pass] : switches));
  }
  const foes = b[seat === 'p1' ? 'p2' : 'p1'].active;
  return side.active.map((mon: any, slot: number) => {
    if (!mon || mon.fainted) return [pass];
    const r = req.active[slot];
    const out: Act[] = [];
    r.moves.forEach((m: any, i: number) => {
      if (m.disabled) return;
      let targets: (number | undefined)[] = [undefined];
      if (PICK_TARGET.has(m.target)) targets = foes.map((f: any, k: number) => (f && !f.fainted ? k + 1 : 0)).filter(Boolean);
      else if (m.target === 'adjacentAlly') targets = side.active[1 - slot] && !side.active[1 - slot].fainted ? [-(2 - slot)] : [];
      else if (m.target === 'adjacentAllyOrSelf') targets = [-(slot + 1), ...(side.active[1 - slot] && !side.active[1 - slot].fainted ? [-(2 - slot)] : [])];
      if (r.moves.length === 1 && !targets.length) targets = [undefined];
      for (const t of targets) {
        const mega = !!r.canMegaEvo;
        out.push({ text: `move ${i + 1}${t ? ` ${t}` : ''}${mega ? ' mega' : ''}`, kind: 'move', index: i, move: m.id, target: t, mega });
      }
    });
    if (!r.trapped) out.push(...switches);
    return out.length ? out : [{ text: 'move 1', kind: 'move', index: 0 } as Act];
  });
}

/** Joins two slots into one order, or null if they clash. */
export function join(acts: Act[]): string | null {
  const sw = acts.filter(a => a.kind === 'switch').map(a => a.index);
  if (new Set(sw).size !== sw.length) return null;
  let megaUsed = false;
  return acts.map(a => {
    if (!a.mega) return a.text;
    if (megaUsed) return a.text.replace(' mega', '');
    megaUsed = true;
    return a.text;
  }).join(', ');
}

/** Sends both orders. Anything the simulator refuses becomes its own default choice. */
export function step(b: SimBattle, me: string | null, opponent: string | null): number {
  let refused = 0;
  for (const [seat, order] of [['p1', me], ['p2', opponent]] as const) {
    const side = b[seat];
    if (side.isChoiceDone() || !side.activeRequest || side.activeRequest.wait) continue;
    if (!order || !side.choose(order) || !side.isChoiceDone()) {
      if (order) refused++;
      side.clearChoice();
      side.autoChoose();
    }
  }
  b.commitChoices();
  return refused;
}
