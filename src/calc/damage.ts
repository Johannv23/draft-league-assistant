import { calculate, Pokemon, Move, Field, Side, Generations } from '@smogon/calc';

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
  isDoublesSpread?: boolean;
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

// Champions mod stat formula (no levelclausemod, fixed level 50)
// Source: smogon/pokemon-showdown data/mods/champions/scripts.ts
function championsCalcStat(
  baseStat: number,
  statPoints: number,
  statKey: string,
  nature: string
): number {
  if (statKey === 'hp') {
    return baseStat + statPoints + 75;
  }
  let stat = baseStat + statPoints + 20;
  const nat = nature.toLowerCase();
  const naturePlus: Record<string, string> = {
    lonely: 'atk', brave: 'atk', adamant: 'atk', naughty: 'atk',
    bold: 'def', relaxed: 'def', impish: 'def', lax: 'def',
    modest: 'spa', mild: 'spa', quiet: 'spa', rash: 'spa',
    calm: 'spd', gentle: 'spd', sassy: 'spd', careful: 'spd',
    timid: 'spe', hasty: 'spe', jolly: 'spe', naive: 'spe',
  };
  const natureMinus: Record<string, string> = {
    lonely: 'def', brave: 'spe', adamant: 'spa', naughty: 'spd',
    bold: 'atk', relaxed: 'spe', impish: 'atk', lax: 'spd',
    modest: 'atk', mild: 'def', quiet: 'spe', rash: 'spd',
    calm: 'atk', gentle: 'def', sassy: 'spe', careful: 'spa',
    timid: 'atk', hasty: 'def', jolly: 'atk', naive: 'spd',
  };
  if (naturePlus[nat] === statKey) {
    stat = Math.trunc(Math.trunc(stat * 110) / 100);
  } else if (natureMinus[nat] === statKey) {
    stat = Math.trunc(Math.trunc(stat * 90) / 100);
  }
  return stat;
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

const gen9 = Generations.get(9);

const CALC_SOURCE =
  '@smogon/calc from smogon/damage-calc@ea00d90f1eef3c0d9a5d0e32d9f422404a5b6626';

function buildPokemon(params: PokemonParams): Pokemon {
  validateStatPoints(params.statPoints ?? {});
  const sp = params.statPoints ?? {};
  const nature = params.nature ?? 'Hardy';

  // Build with EVs=0 to get base stats, then override with Champions formula
  const mon = new Pokemon(gen9, params.species, {
    level: 50,
    nature: nature as any,
    item: params.item as any,
    ability: params.ability as any,
    ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 },
    evs: { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 },
    boosts: params.boosts as any,
  });

  const baseStats = mon.species.baseStats;
  const statKeys: (keyof StatPoints)[] = ['hp', 'atk', 'def', 'spa', 'spd', 'spe'];
  for (const key of statKeys) {
    const val = championsCalcStat(
      baseStats[key],
      sp[key] ?? 0,
      key,
      nature
    );
    (mon.rawStats as any)[key] = val;
    (mon.stats as any)[key] = val;
  }
  // HP is not affected by nature, recalc just HP cleanly
  const hpVal = (mon.species.baseStats.hp) + (sp.hp ?? 0) + 75;
  (mon.rawStats as any).hp = hpVal;
  (mon.stats as any).hp = hpVal;
  mon.originalCurHP = hpVal;

  return mon;
}

export function calcDamage(params: DamageParams): DamageResult {
  const attacker = buildPokemon(params.attacker);
  const defender = buildPokemon(params.defender);
  const move = new Move(gen9, params.move);
  const field = new Field({
    weather: params.field?.weather as any,
    terrain: params.field?.terrain as any,
    gameType: 'Doubles',
  });

  const result = calculate(gen9, attacker, defender, move, field);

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

  let description: string;
  try {
    description = result.desc();
  } catch {
    description = `${params.attacker.species} ${params.move} vs. ${params.defender.species}: 0 damage (immune or no effect)`;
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
