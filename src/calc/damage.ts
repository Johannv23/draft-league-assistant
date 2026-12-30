import { calculate, Pokemon, Move, Field, Generations } from '@smogon/calc';
import { FORMAT } from '../config/format';
import { calcSpecies } from './species';

export interface StatPoints {
  hp?: number;
  atk?: number;
  def?: number;
  spa?: number;
  spd?: number;
  spe?: number;
}

export type BoostTable = {
  atk?: number; def?: number; spa?: number; spd?: number; spe?: number;
};

export interface PokemonParams {
  species: string;
  statPoints?: StatPoints;
  nature?: string;
  item?: string;
  ability?: string;
  boosts?: BoostTable;
  teraType?: string;
}

export interface FieldParams {
  weather?: string;
  terrain?: string;
}

export interface DamageParams {
  attacker: PokemonParams;
  defender: PokemonParams;
  move: string;
  field?: FieldParams;
}

export interface DamageResult {
  low: number;
  high: number;
  rolls: number[];
  percent: { low: string; high: string };
  description: string;
  source: string;
}

function validateStatPoints(sp: StatPoints): void {
  const stats: (keyof StatPoints)[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  for (const s of stats) {
    const v = sp[s] ?? 0;
    if (v > 32) {
      throw new Error(`Stat point violation: ${s} has ${v} points (max 32)`);
    }
    if (v < 0) {
      throw new Error(`Stat point violation: ${s} has ${v} points (min 0)`);
    }
  }
  const total = stats.reduce((sum, s) => sum + (sp[s] ?? 0), 0);
  if (total > 66) {
    throw new Error(`Stat point violation: total is ${total} (max 66)`);
  }
}

const CALC_SOURCE =
  '@smogon/calc from smogon/damage-calc@ea00d90f1eef3c0d9a5d0e32d9f422404a5b6626';

const gen = Generations.get(FORMAT.calcGeneration as any);
const idOf = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

function buildPokemon(params: PokemonParams, attacking = false): Pokemon {
  const id = calcSpecies(params.species, attacking);
  if (!id) throw new Error(`"${params.species}" isn't in this format. Check the spelling.`);
  validateStatPoints(params.statPoints ?? {});
  const sp = params.statPoints ?? {};
  const nature = params.nature ?? 'Hardy';

  // In Champions rules the calculator's "evs" are stat points, and it works out the stats itself.
  return new Pokemon(gen, id, {
    name: params.species as any,
    nature: nature as any,
    item: params.item as any,
    ability: params.ability as any,
    evs: { hp: sp.hp ?? 0, atk: sp.atk ?? 0, def: sp.def ?? 0, spa: sp.spa ?? 0, spd: sp.spd ?? 0, spe: sp.spe ?? 0 },
    boosts: params.boosts as any,
  });
}

export function calcDamage(params: DamageParams): DamageResult {
  const attacker = buildPokemon(params.attacker, true);
  const defender = buildPokemon(params.defender);
  if (!gen.moves.get(idOf(params.move) as any)) throw new Error(`"${params.move}" isn't a move in this format. Check the spelling.`);
  const move = new Move(gen, params.move);
  const field = new Field({
    weather: params.field?.weather as any,
    terrain: params.field?.terrain as any,
    gameType: 'Doubles',
  });

  const result = calculate(gen, attacker, defender, move, field);

  // Multi-hit moves return number[][]; single-hit returns number[].
  let rolls: number[];
  if (Array.isArray(result.damage) && Array.isArray(result.damage[0])) {
    // Sum across hits for each of the 16 roll positions (take min/max as the aggregate range)
    const hitArrays = result.damage as number[][];
    const len = hitArrays[0].length;
    rolls = Array.from({ length: len }, (_, i) =>
      hitArrays.reduce((sum, hit) => sum + hit[i], 0)
    );
  } else if (Array.isArray(result.damage)) {
    rolls = result.damage as number[];
  } else {
    // 0 damage (immunity, no effect) — return 16 zeros for consistent interface
    const dmgVal = result.damage as number;
    rolls = Array.from({ length: 16 }, () => dmgVal);
  }

  const defHP = defender.originalCurHP;
  const low = rolls[0];
  const high = rolls[rolls.length - 1];

  const noDamage = `${params.attacker.species} ${params.move} vs. ${params.defender.species}: 0 damage (immune or no effect)`;
  let description: string;
  try {
    description = high === 0 ? noDamage : result.desc();
  } catch {
    description = noDamage;
  }

  return {
    low,
    high,
    rolls,
    percent: {
      low: ((low / defHP) * 100).toFixed(1) + '%',
      high: ((high / defHP) * 100).toFixed(1) + '%',
    },
    description,
    source: CALC_SOURCE,
  };
}
