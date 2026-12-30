import { describe, expect, it } from 'vitest';
import { calcDamage, DamageParams } from '../calc/damage';
import cases from './damage-cases.json';

const dmg = (params: DamageParams) => calcDamage(params);

describe('Champions stat point validation', () => {
  it('rejects total stat points over 66', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { hp: 32, atk: 32, def: 3 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).toThrow(/total.*67|66.*total/i);
  });

  it('rejects a single stat over 32', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 33 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).toThrow(/atk.*33|33.*atk/i);
  });

  it('accepts exactly 32 in one stat', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 32 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).not.toThrow();
  });

  it('accepts 32 atk + 2 def = 34 total (under 66)', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { atk: 32, def: 2 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).not.toThrow();
  });

  it('accepts 0 stat points', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: {} },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).not.toThrow();
  });

  it('accepts exactly 66 total stat points', () => {
    expect(() => dmg({
      attacker: { species: 'Rillaboom', statPoints: { hp: 2, atk: 32, def: 0, spa: 0, spd: 0, spe: 32 } },
      defender: { species: 'Rillaboom', statPoints: {} },
      move: 'Body Slam',
    })).not.toThrow();
  });
});

// Answers come from Showdown's battle engine (tools/make-damage-cases.mjs), not from the calculator.
describe('damage matches Showdown', () => {
  it.each(cases.map((c, i) => ({ ...c, n: i + 1 })))('$n. $attacker.species $move into $defender.species', c => {
    const r = dmg({ attacker: c.attacker, defender: c.defender, move: c.move, field: { weather: c.weather } });
    expect([r.low, r.high]).toEqual([c.low, c.high]);
  });
  it('stat points change the result', () => {
    const into = (atk: number) => dmg({ attacker: { species: 'Rillaboom', statPoints: { atk } }, defender: { species: 'Milotic' }, move: 'Wood Hammer' }).high;
    expect(into(32)).toBeGreaterThan(into(0));
  });
  it('treats stat points that were left out as 0', () => {
    // The command line passes every stat, with undefined for the ones not typed.
    const blank = { hp: undefined, atk: undefined, def: undefined, spa: undefined, spd: undefined, spe: undefined };
    const zero = { hp: 0, atk: 0, def: 0, spa: 0, spd: 0, spe: 0 };
    const run = (rest: typeof blank | typeof zero) => dmg({ attacker: { species: 'Rillaboom', statPoints: { ...rest, atk: 32 } }, defender: { species: 'Milotic', statPoints: rest }, move: 'Grassy Glide' });
    expect(run(blank)).toEqual(run(zero));
    expect(run(blank).percent.low).toMatch(/^\d+\.\d%$/);
    expect(run(blank).percent.high).toMatch(/^\d+\.\d%$/);
  });
  it('explains unknown names', () => {
    expect(() => dmg({ attacker: { species: 'Calyrex-Shadow' }, defender: { species: 'Milotic' }, move: 'Psychic' })).toThrow(/isn't in this format/);
    expect(() => dmg({ attacker: { species: 'Milotic' }, defender: { species: 'Milotic' }, move: 'Scaldd' })).toThrow(/isn't a move/);
  });
});
