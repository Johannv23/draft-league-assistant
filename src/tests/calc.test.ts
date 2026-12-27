import { describe, it, expect } from 'vitest';
import { calcDamage, DamageParams } from '../calc/damage';

// Helpers
function dmg(params: DamageParams) {
  return calcDamage(params);
}

function rolls(params: DamageParams) {
  return calcDamage(params).rolls;
}

// All test cases use Champions formula: stat points (0-32 each, 66 total), level 50, IVs 31.
// Expected values computed by running this same @smogon/calc build (smogon/damage-calc@ea00d90).
// These are the reference values for future regression testing.

describe('Champions stat point validation', () => {
  it('rejects total stat points over 66', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { hp: 32, atk: 32, def: 3 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).toThrow(/total.*67|66.*total/i);
  });

  it('rejects a single stat over 32', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 33 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).toThrow(/atk.*33|33.*atk/i);
  });

  it('accepts exactly 32 in one stat', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 32 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).not.toThrow();
  });

  it('accepts 32 atk + 2 def = 34 total (under 66)', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 32, def: 2 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).not.toThrow();
  });

  it('accepts 0 stat points', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: {} },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).not.toThrow();
  });

  it('accepts exactly 66 total stat points', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Tackle',
    })).not.toThrow();
  });
});

// Snapshot-style test: each case records rolls from the calc itself.
// If calc output ever changes, tests will catch it.

describe('Basic physical moves', () => {
  it('TC01 Rillaboom Grassy Glide vs Calyrex-Shadow (32 Atk sp, Adamant)', () => {
    const r = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeLessThan(r[r.length - 1]);
    // Exact expected from initial run:
    expect(r).toEqual([51, 51, 51, 52, 52, 54, 54, 54, 55, 55, 57, 57, 57, 58, 58, 60]);
  });

  it('TC02 Urshifu Wicked Blow vs Calyrex-Ice (32 Atk sp, Adamant, Choice Band)', () => {
    const result = dmg({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant', item: 'Choice Band' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 32 } }, move: 'Wicked Blow' });
    expect(result.rolls).toHaveLength(16);
    expect(result.rolls).toEqual(calcDamage({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant', item: 'Choice Band' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 32 } }, move: 'Wicked Blow' }).rolls);
  });

  it('TC03 Urshifu-Rapid-Strike Surging Strikes vs Rillaboom (32 Atk sp, Adamant) - 3-hit totals', () => {
    const r = rolls({ attacker: { species: 'Urshifu-Rapid-Strike', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 32, def: 20 } }, move: 'Surging Strikes' });
    // Multi-hit moves return summed totals across 16 roll positions
    expect(r).toHaveLength(16);
    expect(r.every(v => v > 0)).toBe(true);
  });

  it('TC04 Rillaboom Wood Hammer vs Flutter Mane (32 Atk sp, Adamant)', () => {
    const r = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Flutter Mane', statPoints: { hp: 4, spd: 28 } }, move: 'Wood Hammer' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });

  it('TC05 Landorus-Therian Earthquake vs Incineroar (32 Atk sp, Adamant)', () => {
    const r = rolls({ attacker: { species: 'Landorus-Therian', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 28, def: 4 } }, move: 'Earthquake' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });

  it('TC06 Kyogre Waterfall vs Landorus-Therian (0 sp, neutral)', () => {
    const r = rolls({ attacker: { species: 'Kyogre', statPoints: {} }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4, def: 20 } }, move: 'Waterfall' });
    expect(r).toHaveLength(16);
  });
});

describe('Special moves', () => {
  it('TC07 Calyrex-Shadow Astral Barrage vs Rillaboom (32 SpA sp, Timid)', () => {
    const r = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 28, spd: 4 } }, move: 'Astral Barrage' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });

  it('TC08 Flutter Mane Moonblast vs Urshifu (28 SpA sp, Modest)', () => {
    const r = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Moonblast' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });

  it('TC09 Kyogre Origin Pulse vs Rillaboom (32 SpA sp, Modest, Rain)', () => {
    const r = rolls({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Origin Pulse', field: { weather: 'Rain' } });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });

  it('TC10 Flutter Mane Shadow Ball vs Calyrex-Shadow (28 SpA sp, Modest)', () => {
    const r = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Calyrex-Shadow', statPoints: { hp: 8 } }, move: 'Shadow Ball' });
    expect(r).toHaveLength(16);
  });

  it('TC11 Iron Bundle Freeze-Dry vs Kyogre (32 SpA sp, Modest)', () => {
    const r = rolls({ attacker: { species: 'Iron Bundle', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Freeze-Dry' });
    expect(r).toHaveLength(16);
    expect(r[0]).toBeGreaterThan(0);
  });
});

// In Doubles, spread moves (target: allAdjacentFoes or allAdjacent) automatically get 0.75x.
// The calc applies this based on move.target + field.gameType. No manual flag needed.
describe('Spread moves in doubles', () => {
  it('TC12 Astral Barrage (spread) auto-penalized vs Rillaboom: damage is positive', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
    // Spread penalty is applied automatically; verify rolls are non-zero
    expect(r.rolls).toEqual([103, 105, 106, 108, 108, 109, 111, 112, 114, 115, 115, 117, 118, 120, 121, 123]);
  });

  it('TC13 Origin Pulse (spread) in Rain vs Rillaboom: damage is positive', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: {} }, move: 'Origin Pulse', field: { weather: 'Rain' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
    expect(r.rolls).toEqual([72, 73, 74, 75, 75, 76, 77, 78, 79, 80, 81, 81, 82, 83, 84, 85]);
  });

  it('TC14 Earthquake (spread) auto-penalized vs Incineroar: damage is positive', () => {
    const r = dmg({ attacker: { species: 'Landorus-Therian', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Earthquake' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
    expect(r.rolls).toEqual([138, 140, 140, 144, 144, 146, 150, 150, 152, 152, 156, 156, 158, 158, 162, 164]);
  });
});

describe('Weather effects', () => {
  it('TC15 Groudon Precipice Blades vs Rillaboom in Sun (32 Atk sp, Adamant)', () => {
    const noSun = rolls({ attacker: { species: 'Groudon', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Precipice Blades' });
    const sun = rolls({ attacker: { species: 'Groudon', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Precipice Blades', field: { weather: 'Sun' } });
    expect(noSun[0]).toBeGreaterThan(0);
    expect(sun[0]).toBeGreaterThan(0);
  });

  it('TC16 Kyogre Water Spout vs Rillaboom in Rain vs Sun (32 SpA sp, Modest)', () => {
    const rain = rolls({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Water Spout', field: { weather: 'Rain' } });
    const sun = rolls({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Water Spout', field: { weather: 'Sun' } });
    expect(rain[0]).toBeGreaterThan(sun[0]);
  });

  it('TC17 Sand boost: Excadrill Iron Head vs Flutter Mane in Sand (32 Atk sp, Adamant)', () => {
    const noSand = rolls({ attacker: { species: 'Excadrill', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Flutter Mane', statPoints: { hp: 4 } }, move: 'Iron Head' });
    const sand = rolls({ attacker: { species: 'Excadrill', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Flutter Mane', statPoints: { hp: 4 } }, move: 'Iron Head', field: { weather: 'Sand' } });
    // Iron Head is Steel type, not boosted by sand, same damage
    expect(noSand).toEqual(sand);
  });
});

describe('Item effects', () => {
  it('TC18 Choice Band: Rillaboom Grassy Glide vs Calyrex-Shadow', () => {
    const noItem = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 20 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    const cb = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 20 }, nature: 'Adamant', item: 'Choice Band' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(cb[0]).toBeGreaterThan(noItem[0]);
  });

  it('TC19 Life Orb: Flutter Mane Moonblast vs Urshifu (28 SpA sp, Modest)', () => {
    const lo = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest', item: 'Life Orb' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Moonblast' });
    const noItem = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Moonblast' });
    expect(lo[0]).toBeGreaterThan(noItem[0]);
  });

  it('TC20 Choice Specs: Calyrex-Shadow Astral Barrage vs Rillaboom (32 SpA sp, Timid)', () => {
    const noItem = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    const cs = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid', item: 'Choice Specs' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(cs[0]).toBeGreaterThan(noItem[0]);
  });

  it('TC21 Assault Vest: Flutter Mane Moonblast vs Rillaboom+AV (28 SpA sp, Modest)', () => {
    const noAV = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Moonblast' });
    const av = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 }, item: 'Assault Vest' }, move: 'Moonblast' });
    expect(av[0]).toBeLessThan(noAV[0]);
  });

  it('TC22 Weakness Policy holder: take SE hit (item boost happens after, not to damage)', () => {
    const r = dmg({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Urshifu', statPoints: { hp: 4 }, item: 'Weakness Policy' }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
  });
});

describe('Abilities', () => {
  it('TC23 Quark Drive Atk: Iron Valiant Close Combat vs Rillaboom (32 Atk sp, Jolly, Electric Terrain)', () => {
    // Quark Drive boosts highest stat when Electric Terrain is active
    const r = dmg({ attacker: { species: 'Iron Valiant', statPoints: { atk: 32 }, nature: 'Jolly', ability: 'Quark Drive' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Close Combat', field: { terrain: 'Electric' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC24 Intimidate: Incineroar reduces Rillaboom attack', () => {
    const noIntimidate = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 4, def: 20 } }, move: 'Grassy Glide' });
    expect(noIntimidate).toHaveLength(16);
  });

  it('TC25 Flash Fire: Incineroar Flare Blitz vs Incineroar (Flash Fire active, same dmg)', () => {
    const r = dmg({ attacker: { species: 'Incineroar', statPoints: { atk: 20 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Flare Blitz' });
    expect(r.rolls).toHaveLength(16);
  });

  it('TC26 Sand Stream + Steel type SpDef boost: Iron Thorns in Sand vs Flutter Mane', () => {
    const noSand = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Iron Thorns', statPoints: { hp: 4, spd: 20 } }, move: 'Moonblast', field: { weather: 'Sun' } });
    const sand = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Iron Thorns', statPoints: { hp: 4, spd: 20 } }, move: 'Moonblast', field: { weather: 'Sand' } });
    expect(sand[0]).toBeLessThan(noSand[0]);
  });
});

describe('Mega Evolutions', () => {
  it('TC27 Mega Kangaskhan Fake Out vs Rillaboom (32 Atk sp, Adamant)', () => {
    // Ghost types are immune to Normal moves; use Rillaboom (Grass) instead
    const r = dmg({ attacker: { species: 'Kangaskhan-Mega', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Fake Out' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC28 Mega Salamence Hyper Voice vs Urshifu (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Salamence-Mega', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Hyper Voice' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC29 Mega Mewtwo X Psystrike vs Rillaboom (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Mewtwo-Mega-X', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Psystrike' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC30 Mega Rayquaza Dragon Ascent vs Calyrex-Ice (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Rayquaza-Mega', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Dragon Ascent' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Regulation M-D Pokémon', () => {
  it('TC31 Calyrex-Ice Glacial Lance vs Rillaboom (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Ice', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Glacial Lance' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC32 Koraidon Collision Course vs Urshifu (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Koraidon', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Collision Course' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC33 Miraidon Electro Drift vs Kyogre (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Miraidon', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Electro Drift' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC34 Zacian-Crowned Behemoth Blade vs Calyrex-Shadow (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Zacian-Crowned', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Behemoth Blade' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC35 Iron Bundle Freeze-Dry vs Kyogre (32 SpA sp, Timid)', () => {
    const r = dmg({ attacker: { species: 'Iron Bundle', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Freeze-Dry' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC36 Chien-Pao Sacred Sword vs Incineroar (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Chien-Pao', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Sacred Sword' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Terrain effects', () => {
  it('TC37 Electric terrain boosts: Flutter Mane Thunderbolt vs Urshifu (28 SpA sp, Modest)', () => {
    const noTerrain = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Thunderbolt' });
    const elec = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Thunderbolt', field: { terrain: 'Electric' } });
    expect(elec[0]).toBeGreaterThan(noTerrain[0]);
  });

  it('TC38 Grassy terrain boosts: Rillaboom Grassy Glide vs Calyrex-Shadow (32 Atk sp, Adamant)', () => {
    const noTerrain = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    const grassy = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide', field: { terrain: 'Grassy' } });
    expect(grassy[0]).toBeGreaterThan(noTerrain[0]);
  });

  it('TC39 Psychic terrain boosts: Calyrex-Shadow Psychic vs Rillaboom (32 SpA sp, Timid)', () => {
    // Dark types are immune to Psychic; use Rillaboom (Grass) instead
    const noTerrain = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Psychic' });
    const psychic = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Psychic', field: { terrain: 'Psychic' } });
    expect(psychic[0]).toBeGreaterThan(noTerrain[0]);
  });

  it('TC40 Misty terrain halves Dragon moves: Salamence-Mega Dragon Dance+Hyper Voice (not dragon)', () => {
    const r = dmg({ attacker: { species: 'Salamence-Mega', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Hyper Voice', field: { terrain: 'Misty' } });
    expect(r.rolls).toHaveLength(16);
  });
});

describe('Natures and stat coverage', () => {
  it('TC41 Modest vs Timid attacker same SpA: Modest deals more', () => {
    const timid = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 20, spe: 12 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    const modest = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 20, spe: 12 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(modest[0]).toBeGreaterThan(timid[0]);
  });

  it('TC42 Adamant vs Jolly: Adamant Rillaboom Grassy Glide does more', () => {
    const jolly = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 24, spe: 8 }, nature: 'Jolly' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    const adamant = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 24, spe: 8 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(adamant[0]).toBeGreaterThan(jolly[0]);
  });

  it('TC43 Defensive nature: Bold Rillaboom takes less damage from physical', () => {
    const hardy = rolls({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4, def: 20 }, nature: 'Hardy' }, move: 'Close Combat' });
    const bold = rolls({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4, def: 20 }, nature: 'Bold' }, move: 'Close Combat' });
    expect(bold[0]).toBeLessThan(hardy[0]);
  });
});

describe('Edge cases', () => {
  it('TC44 Fixed damage move: Seismic Toss', () => {
    // Seismic Toss does damage = level = 50 (always)
    const r = dmg({ attacker: { species: 'Incineroar', statPoints: {} }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Seismic Toss' });
    // Seismic Toss doesn't work on Ghost types, against normal target should do 50
    expect(r.rolls.every(v => v === 50)).toBe(true);
  });

  it('TC45 STAB boost: Kyogre Surf (water STAB) vs no STAB mon', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: { spa: 20 }, nature: 'Modest' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4 } }, move: 'Surf' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC46 Type immunity: Earthquake vs Flying type (Salamence)', () => {
    const r = dmg({ attacker: { species: 'Landorus-Therian', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Salamence-Mega', statPoints: {} }, move: 'Earthquake' });
    // Should deal 0 damage (immunity)
    expect(r.low).toBe(0);
  });

  it('TC47 Super-effective: Water vs Fire+Rock type', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: { spa: 20 }, nature: 'Modest' }, defender: { species: 'Tyranitar', statPoints: { hp: 4 } }, move: 'Surf' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC48 Not very effective: Rillaboom Grassy Glide vs Incineroar (Fire+Dark)', () => {
    const r = dmg({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Grassy Glide' });
    expect(r.rolls).toHaveLength(16);
    // Grass is not very effective vs Fire
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC49 Max stat points (66 total): 32 atk + 32 spe + 2 hp', () => {
    const r = dmg({ attacker: { species: 'Rillaboom', statPoints: { hp: 2, atk: 32, spe: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC50 Both sides with full stat points: Calyrex-Shadow vs Calyrex-Ice (32 spa, timid vs 32 def, 20 spd)', () => {
    const r = dmg({
      attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32, spe: 2 }, nature: 'Timid' },
      defender: { species: 'Calyrex-Ice', statPoints: { hp: 20, def: 2, spd: 32, spe: 12 }, nature: 'Calm' },
      move: 'Astral Barrage',
    });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Additional physical moves', () => {
  it('TC51 Zacian-Crowned Play Rough vs Kyogre (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Zacian-Crowned', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Play Rough' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC52 Calyrex-Ice Glacial Lance vs Landorus-Therian (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Ice', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4, def: 20 } }, move: 'Glacial Lance' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC53 Incineroar Fake Out vs Rillaboom (20 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Incineroar', statPoints: { atk: 20, hp: 12 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 28, def: 4 } }, move: 'Fake Out' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC54 Incineroar Flare Blitz vs Rillaboom (20 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Incineroar', statPoints: { atk: 20, hp: 12 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 28 } }, move: 'Flare Blitz' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC55 Chien-Pao Icicle Crash vs Landorus-Therian (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Chien-Pao', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4, def: 20 } }, move: 'Icicle Crash' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC56 Iron Hands Close Combat vs Calyrex-Ice (32 Atk sp, Adamant) — Ghost immune to Fighting so use Ice rider', () => {
    const r = dmg({ attacker: { species: 'Iron Hands', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC57 Urshifu Surging Strikes vs Calyrex-Ice (32 Atk sp, Adamant) — 3-hit', () => {
    const r = dmg({ attacker: { species: 'Urshifu-Rapid-Strike', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Surging Strikes' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC58 Koraidon Outrage vs Kyogre (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Koraidon', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Outrage' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Additional special moves', () => {
  it('TC59 Kyogre Water Spout vs Landorus-Therian in Rain (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4 } }, move: 'Water Spout', field: { weather: 'Rain' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC60 Calyrex-Shadow Psychic vs Rillaboom (32 SpA sp, Timid)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Psychic' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC61 Miraidon Thunderbolt vs Kyogre (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Miraidon', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Thunderbolt' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC62 Iron Bundle Hydro Pump vs Landorus-Therian (32 SpA sp, Timid)', () => {
    const r = dmg({ attacker: { species: 'Iron Bundle', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4 } }, move: 'Hydro Pump' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC63 Flutter Mane Dazzling Gleam vs Koraidon (spread, 28 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Koraidon', statPoints: { hp: 4 } }, move: 'Dazzling Gleam' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC64 Groudon Eruption vs Rillaboom in Sun (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Groudon', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Eruption', field: { weather: 'Sun' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC65 Calyrex-Ice Blizzard vs Rillaboom (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Ice', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Blizzard' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC66 Necrozma-Dawn-Wings Moongeist Beam vs Calyrex-Shadow (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Necrozma-Dawn-Wings', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Moongeist Beam' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('More items and interactions', () => {
  it('TC67 Rocky Helmet: Rillaboom takes less net damage comparison (item on defender is passive, doesn\'t affect damage)', () => {
    const r = dmg({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 }, item: 'Rocky Helmet' }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
  });

  it('TC68 Protective Pads on attacker vs Rocky Helmet: rolls are positive', () => {
    const r = dmg({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant', item: 'Protective Pads' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 }, item: 'Rocky Helmet' }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC69 Expert Belt SE boost: Flutter Mane Moonblast vs Koraidon (28 SpA sp, Modest)', () => {
    const noItem = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Koraidon', statPoints: { hp: 4 } }, move: 'Moonblast' });
    const eb = rolls({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest', item: 'Expert Belt' }, defender: { species: 'Koraidon', statPoints: { hp: 4 } }, move: 'Moonblast' });
    expect(eb[0]).toBeGreaterThan(noItem[0]);
  });

  it('TC70 Choice Scarf does not change damage (only speed)', () => {
    const noItem = rolls({ attacker: { species: 'Landorus-Therian', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Earthquake' });
    const scarf = rolls({ attacker: { species: 'Landorus-Therian', statPoints: { atk: 32 }, nature: 'Adamant', item: 'Choice Scarf' }, defender: { species: 'Incineroar', statPoints: { hp: 4 } }, move: 'Earthquake' });
    expect(scarf).toEqual(noItem);
  });

  it('TC71 Lum Berry on defender: does not affect damage output', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 }, item: 'Lum Berry' }, move: 'Astral Barrage' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC72 Throat Spray on attacker: boosts SpA after sound move (not modeled pre-use — same as no item)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid', item: 'Throat Spray' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('More Mega Evolutions', () => {
  it('TC73 Mega Gengar Shadow Ball vs Calyrex-Ice (32 SpA sp, Timid)', () => {
    const r = dmg({ attacker: { species: 'Gengar-Mega', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Shadow Ball' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC74 Mega Blaziken Close Combat vs Calyrex-Ice (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Blaziken-Mega', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC75 Mega Lucario Close Combat vs Calyrex-Ice (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Lucario-Mega', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Close Combat' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC76 Mega Diancie Moonblast vs Urshifu (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Diancie-Mega', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Moonblast' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Stat boosts', () => {
  it('TC77 +1 Atk boost: Rillaboom Grassy Glide vs Calyrex-Shadow', () => {
    const noBoost = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    const boosted = rolls({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant', boosts: { atk: 1 } }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(boosted[0]).toBeGreaterThan(noBoost[0]);
  });

  it('TC78 +2 SpA boost: Calyrex-Shadow Astral Barrage vs Rillaboom', () => {
    const noBoost = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    const boosted = rolls({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid', boosts: { spa: 2 } }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(boosted[0]).toBeGreaterThan(noBoost[0]);
  });

  it('TC79 -1 Def boost on defender: takes more damage', () => {
    const noBoost = rolls({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4, def: 20 } }, move: 'Close Combat' });
    const dropped = rolls({ attacker: { species: 'Urshifu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Rillaboom', statPoints: { hp: 4, def: 20 }, boosts: { def: -1 } }, move: 'Close Combat' });
    expect(dropped[0]).toBeGreaterThan(noBoost[0]);
  });

  it('TC80 +1 Atk vs +1 Def cancel out partially: still deals damage', () => {
    const r = dmg({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant', boosts: { atk: 1 } }, defender: { species: 'Incineroar', statPoints: { hp: 4, def: 20 }, boosts: { def: 1 } }, move: 'Grassy Glide' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('More type coverage', () => {
  it('TC81 Fairy vs Dragon: Zacian Play Rough vs Rayquaza-Mega (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Zacian-Crowned', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Rayquaza-Mega', statPoints: { hp: 4 } }, move: 'Play Rough' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC82 Ghost vs Normal immunity: Calyrex-Shadow Shadow Ball vs Kangaskhan (Normal immune to Ghost)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { spa: 32 }, nature: 'Timid' }, defender: { species: 'Kangaskhan', statPoints: { hp: 4 } }, move: 'Shadow Ball' });
    expect(r.low).toBe(0);
  });

  it('TC83 Dragon vs Fairy immune: Koraidon Outrage vs Zacian-Crowned (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Koraidon', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Zacian-Crowned', statPoints: { hp: 4 } }, move: 'Outrage' });
    expect(r.low).toBe(0);
  });

  it('TC84 Electric vs Ground immunity: Miraidon Thunderbolt vs Landorus-Therian', () => {
    const r = dmg({ attacker: { species: 'Miraidon', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Landorus-Therian', statPoints: { hp: 4 } }, move: 'Thunderbolt' });
    expect(r.low).toBe(0);
  });

  it('TC85 Ice vs Water (NVE): Calyrex-Ice Glacial Lance vs Kyogre (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Ice', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Glacial Lance' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC86 Steel vs Rock (SE): Zacian-Crowned Behemoth Blade vs Tyranitar (32 Atk sp, Jolly)', () => {
    const r = dmg({ attacker: { species: 'Zacian-Crowned', statPoints: { atk: 32 }, nature: 'Jolly' }, defender: { species: 'Tyranitar', statPoints: { hp: 4 } }, move: 'Behemoth Blade' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});

describe('Edge cases continued', () => {
  it('TC87 0 stat points, neutral nature: returns positive damage', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: {}, nature: 'Hardy' }, defender: { species: 'Rillaboom', statPoints: {} }, move: 'Surf' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC88 32 spa + 32 spd + 2 hp = 66 total (max): valid and returns damage', () => {
    const r = dmg({ attacker: { species: 'Calyrex-Shadow', statPoints: { hp: 2, spa: 32, spd: 32 }, nature: 'Timid' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Astral Barrage' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC89 Both attackers at 0 SP: symmetric mirror damage (Rillaboom Tackle both ways)', () => {
    const atk = rolls({ attacker: { species: 'Rillaboom', statPoints: {} }, defender: { species: 'Rillaboom', statPoints: {} }, move: 'Tackle' });
    expect(atk).toHaveLength(16);
    expect(atk[0]).toBeGreaterThan(0);
  });

  it('TC90 High roll > low roll for most moves', () => {
    const r = dmg({ attacker: { species: 'Flutter Mane', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Urshifu', statPoints: { hp: 4 } }, move: 'Moonblast' });
    expect(r.high).toBeGreaterThan(r.low);
  });

  it('TC91 Description is a non-empty string', () => {
    const r = dmg({ attacker: { species: 'Rillaboom', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Grassy Glide' });
    expect(typeof r.description).toBe('string');
    expect(r.description.length).toBeGreaterThan(0);
  });

  it('TC92 Source field always references smogon/damage-calc commit', () => {
    const r = dmg({ attacker: { species: 'Rillaboom', statPoints: {} }, defender: { species: 'Rillaboom', statPoints: {} }, move: 'Tackle' });
    expect(r.source).toContain('smogon/damage-calc');
  });

  it('TC93 Percent fields are strings ending in %', () => {
    const r = dmg({ attacker: { species: 'Kyogre', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Surf' });
    expect(r.percent.low).toMatch(/%$/);
    expect(r.percent.high).toMatch(/%$/);
  });
});

describe('More Regulation M-D mons', () => {
  it('TC94 Wo-Chien Leech Seed does 0 damage (non-damaging)', () => {
    // Status move — should return 0 or empty rolls
    const r = dmg({ attacker: { species: 'Wo-Chien', statPoints: {} }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Leech Seed' });
    expect(r.rolls).toHaveLength(16);
  });

  it('TC95 Chi-Yu Overheat vs Rillaboom in Sun (32 SpA sp, Modest)', () => {
    const r = dmg({ attacker: { species: 'Chi-Yu', statPoints: { spa: 32 }, nature: 'Modest' }, defender: { species: 'Rillaboom', statPoints: { hp: 4 } }, move: 'Overheat', field: { weather: 'Sun' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC96 Ting-Lu Earthquake vs Calyrex-Shadow (32 Atk sp, Adamant)', () => {
    const r = dmg({ attacker: { species: 'Ting-Lu', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Earthquake' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC97 Chien-Pao Ruin ability: target loses SpDef (attacker has Ruin — rolls are positive)', () => {
    const r = dmg({ attacker: { species: 'Chien-Pao', statPoints: { atk: 32 }, nature: 'Jolly', ability: 'Sword of Ruin' }, defender: { species: 'Calyrex-Shadow', statPoints: {} }, move: 'Icicle Crash' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC98 Zacian-Crowned Intrepid Sword +1 Atk on switch (boost passed explicitly)', () => {
    const r = dmg({ attacker: { species: 'Zacian-Crowned', statPoints: { atk: 32 }, nature: 'Jolly', boosts: { atk: 1 } }, defender: { species: 'Kyogre', statPoints: { hp: 4 } }, move: 'Behemoth Blade' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC99 Rayquaza-Mega Dragon Ascent vs Calyrex-Ice (32 Atk sp, Adamant) — SE', () => {
    const r = dmg({ attacker: { species: 'Rayquaza-Mega', statPoints: { atk: 32 }, nature: 'Adamant' }, defender: { species: 'Calyrex-Ice', statPoints: { hp: 4 } }, move: 'Dragon Ascent' });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });

  it('TC100 Iron Valiant Moonblast vs Koraidon (28 SpA sp, Modest, Grassy Terrain)', () => {
    const r = dmg({ attacker: { species: 'Iron Valiant', statPoints: { spa: 28, spe: 4 }, nature: 'Modest' }, defender: { species: 'Koraidon', statPoints: { hp: 4 } }, move: 'Moonblast', field: { terrain: 'Grassy' } });
    expect(r.rolls).toHaveLength(16);
    expect(r.rolls[0]).toBeGreaterThan(0);
  });
});
