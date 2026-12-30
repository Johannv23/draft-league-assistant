import { describe, expect, it } from 'vitest';
import { actionsFor, createBattle, dex, restore, SetSpec, snapshot, step } from '../lab/battle';
import { playOut } from '../lab/play';
import { quickChoice } from '../lab/player';
import { compare, without } from '../lab/whatif';
import champions from '../../data/champions.json';

const idle: SetSpec = { species: 'Milotic', ability: 'Marvel Scale', moves: ['recover'] };
const wall: SetSpec = { species: 'Archaludon', ability: 'Stamina', nature: 'Bold', points: { hp: 32, def: 32 }, moves: ['metalsound', 'protect'] };
/** No misses, no critical hits, no random effects, top damage: only timing can change the result. */
const steady = (b: any) => { b.randomizer = (x: number) => x; b.randomChance = (n: number, d: number) => d === 100 || n >= d; return b; };
const start = (me: SetSpec[], opponent: SetSpec[], more = {}) => steady(createBattle({ me, opponent, ...more }, 1));
const moved = (b: any): string[] => b.log.filter((l: string) => l.startsWith('|move|')).map((l: string) => l.split('|')[3]);
const damageTo = (m: any) => m.maxhp - m.hp;

describe('changes happen immediately', () => {
  it('a boost from the first hit counts against the second attacker in the same turn', () => {
    const run = (withoutAbility: boolean) => {
      const b = start([{ ...wall, withoutAbility }, idle], [
        { species: 'Lycanroc-Midnight', ability: 'Vital Spirit', nature: 'Adamant', points: { atk: 32, spe: 32 }, moves: ['closecombat'] },
        { species: 'Farfetch’d', ability: 'Keen Eye', nature: 'Adamant', points: { atk: 32 }, moves: ['closecombat'] }]);
      step(b, 'move 1 2, move 1', 'move 1 1, move 1 1');
      return damageTo(b.p1.active[0]);
    };
    expect(run(false)).toBeLessThan(run(true));
  });
  it('boosts between the hits of one move', () => {
    const b = start([wall, idle], [{ species: 'Lycanroc-Midnight', ability: 'No Guard', moves: ['rockblast'] }, idle]);
    step(b, 'move 1 2, move 1', 'move 1 1, move 1');
    const boosts = b.log.filter((l: string) => l.startsWith('|-boost|p1a')).length;
    expect(boosts).toBeGreaterThan(1);
    expect(b.p1.active[0].boosts.def).toBe(boosts);
  });
  const slow: SetSpec = { species: 'Archaludon', ability: 'Stamina', moves: ['dragonpulse'] };
  const fast: SetSpec = { species: 'Lycanroc-Midnight', ability: 'Vital Spirit', nature: 'Jolly', points: { spe: 32 }, moves: ['closecombat'] };
  it('Tailwind lets a slower partner move first that same turn', () => {
    const b = start([slow, { species: 'Vivillon', nature: 'Timid', points: { spe: 32 }, moves: ['tailwind'] }], [fast, idle]);
    step(b, 'move 1 2, move 1', 'move 1 1, move 1');
    expect(moved(b).indexOf('Dragon Pulse')).toBeLessThan(moved(b).indexOf('Close Combat'));
  });
  it('paralysis slows its target that same turn', () => {
    const b = start([slow, { species: 'Raichu', nature: 'Timid', points: { spe: 32 }, moves: ['nuzzle'] }], [fast, idle]);
    b.randomChance = (n: number, d: number) => d === 100 && n === 100;
    step(b, 'move 1 2, move 1 1', 'move 1 1, move 1');
    expect(moved(b).indexOf('Dragon Pulse')).toBeLessThan(moved(b).indexOf('Close Combat'));
  });
  it('burn weakens an attack that same turn', () => {
    const run = (move: string) => {
      const b = start([wall, { species: 'Zoroark-Hisui', nature: 'Timid', points: { spe: 32 }, moves: [move] }],
        [{ species: 'Rillaboom', ability: 'Overgrow', points: { atk: 32 }, moves: ['highhorsepower'] }, idle]);
      step(b, `move 1 2, move 1${move === 'willowisp' ? ' 1' : ''}`, 'move 1 1, move 1');
      return damageTo(b.p1.active[0]);
    };
    expect(run('willowisp')).toBeLessThan(0.6 * run('calmmind'));
  });
  it('weather, terrain and Intimidate act as soon as a Pokémon enters', () => {
    const b = start([{ ...idle }, idle, { species: 'Squawkabilly', ability: 'Intimidate', moves: ['protect'] }, { species: 'Politoed', ability: 'Drizzle', moves: ['protect'] }],
      [{ species: 'Camerupt', ability: 'Solid Rock', moves: ['earthpower'] }, idle]);
    step(b, 'switch 3, switch 4', 'move 1 1, move 1');
    const at = (x: string) => b.log.findIndex((l: string) => l.includes(x));
    expect(at('RainDance')).toBeGreaterThan(0);
    expect(at('RainDance')).toBeLessThan(at('Earth Power'));
    expect(at('Intimidate')).toBeLessThan(at('Earth Power'));
    expect(b.p2.active[0].boosts.atk).toBe(-1);
  });
  it('Leftovers and Grassy Terrain heal at the end of the turn', () => {
    const b = start([{ ...wall, item: 'Leftovers', hp: 50 }, idle], [idle, idle], { terrain: 'Grassy Terrain' });
    const before = b.p1.active[0].hp;
    step(b, 'move 1 2, move 1', 'move 1, move 1');
    expect(b.p1.active[0].hp - before).toBe(2 * Math.floor(b.p1.active[0].maxhp / 16));
  });
});

describe('setting up a battle', () => {
  it('applies health, status, boosts, weather, terrain, rooms and side effects', () => {
    const b = createBattle({ me: [{ ...wall, hp: 50, status: 'par', boosts: { def: 2 } }, idle], opponent: [idle, idle],
      weather: 'Rain Dance', terrain: 'Grassy Terrain', rooms: ['Trick Room'], mySide: ['Tailwind'], theirSide: ['Reflect'] }, 1);
    const m = b.p1.active[0];
    expect([Math.round(100 * m.hp / m.maxhp), m.status, m.boosts.def]).toEqual([50, 'par', 2]);
    expect([b.field.weather, b.field.terrain, !!b.field.pseudoWeather.trickroom]).toEqual(['raindance', 'grassyterrain', true]);
    expect([!!b.p1.sideConditions.tailwind, !!b.p2.sideConditions.reflect]).toEqual([true, true]);
  });
  it('Megas hold only their own stone and evolve in battle', () => {
    const mega: SetSpec = { species: 'Gyarados-Mega', moves: ['waterfall'] };
    expect(() => createBattle({ me: [{ ...mega, item: 'Leftovers' }, idle], opponent: [idle, idle] }, 1)).toThrow(/only hold Gyaradosite/);
    const b = createBattle({ me: [mega, idle], opponent: [idle, idle] }, 1);
    expect(b.p1.active[0].species.name).toBe('Gyarados');
    step(b, actionsFor(b, 'p1')[0][0].text + ', move 1', 'move 1, move 1');
    expect(b.p1.active[0].species.name).toBe('Gyarados-Mega');
  });
  it('rejects illegal stat points and unknown names', () => {
    expect(() => createBattle({ me: [{ ...wall, points: { hp: 32, def: 32, spd: 32 } }, idle], opponent: [idle, idle] }, 1)).toThrow(/66/);
    expect(() => createBattle({ me: [{ ...wall, species: 'Notamon' }, idle], opponent: [idle, idle] }, 1)).toThrow(/don't know/);
    expect(() => createBattle({ me: [{ ...wall, species: 'Calyrex-Shadow' }, idle], opponent: [idle, idle] }, 1)).toThrow(/isn't legal/);
  });
  it('copies keep the position but not the dice', () => {
    const b = createBattle({ me: [wall, idle], opponent: [idle, idle] }, 1);
    const saved = snapshot(b);
    const c = restore(saved, 99);
    expect(c.p1.active[0].hp).toBe(b.p1.active[0].hp);
    expect(c.prng.getSeed()).not.toEqual(b.prng.getSeed());
    step(c, 'move 1 2, move 1', 'move 1, move 1');
    expect([b.turn, c.turn]).toEqual([1, 2]);
  });
});

describe('"what if" test', () => {
  const s = { me: [wall, idle], opponent: [idle, { species: 'Gyarados-Mega', moves: ['waterfall'] }] };
  it('removes one thing and leaves the original alone', () => {
    expect(without(s, { kind: 'move', team: 'me', index: 0, move: 'protect' }).me[0].moves).toEqual(['metalsound']);
    expect(s.me[0].moves).toHaveLength(2);
    expect(() => without(s, { kind: 'item', team: 'opponent', index: 1 })).toThrow(/stone/);
  });
  it('keeps an ability off after Mega Evolving and in copies', () => {
    const b = createBattle(without(s, { kind: 'ability', team: 'opponent', index: 1 }), 1);
    step(b, 'move 1 2, move 1', 'move 1, move 1 1 mega');
    expect(b.p2.active[1].species.name).toBe('Gyarados-Mega');
    expect(b.p2.active[1].ability).toBe('noability');
    expect(restore(snapshot(b), 2).p2.active[1].ability).toBe('noability');
  });
  it('reports a difference only beyond the margin of error', () => {
    const o = (v: number[]) => v.map((x, i) => ({ seed: i, result: 0, finished: true, standing: x, turns: 1 }));
    expect(compare(o([1, 1.1, 0.9, 1]), o([0, 0.1, 0, 0])).matters).toBe(true);
    expect(compare(o([1, -1, 1, -1]), o([-1, 1, 1, -1])).matters).toBe(false);
  });
});

describe('choosing moves', () => {
  it('works with every ability, on either side, healthy, hurt or burned', () => {
    const abilities = [...new Set(champions.species.flatMap(s => s.abilities))];
    expect(abilities.length).toBeGreaterThan(200);
    const failed: string[] = [];
    for (const ability of abilities) for (const state of [{}, { hp: 20 }, { status: 'brn' }]) {
      const mon: SetSpec = { species: 'Rillaboom', ability, moves: ['highhorsepower', 'energyball'], ...state };
      try { quickChoice(createBattle({ me: [mon, idle], opponent: [mon, idle] }, 1), 'p1'); }
      catch (e) { failed.push(`${ability}: ${(e as Error).message}`); }
    }
    expect(failed).toEqual([]);
  }, 20_000);
  it('counts an ability that powers up one type of move', () => {
    const pick = (ability: string) => quickChoice(createBattle({
      me: [{ species: 'Rillaboom', ability, hp: 20, moves: ['bodyslam', 'trailblaze'] }, idle],
      opponent: [{ ...idle, species: 'Snorlax', ability: 'Immunity', moves: ['protect'] }, { ...idle, species: 'Snorlax', ability: 'Immunity', moves: ['protect'] }],
    }, 1), 'p1');
    expect(pick('Overgrow')).not.toBe(pick('Grassy Surge'));
  });
});

it('the same seed plays the same battle', () => {
  const t = [{ species: 'Rillaboom', ability: 'Grassy Surge', moves: ['grassyglide', 'fakeout'] }, { species: 'Milotic', moves: ['scald', 'protect'] }];
  expect(playOut({ me: t, opponent: t }, 5)).toEqual(playOut({ me: t, opponent: t }, 5));
}, 20_000);

it('lab code never names a Pokémon, move or ability', async () => {
  const fs = await import('fs');
  const names = [...dex.species.all(), ...dex.moves.all(), ...dex.abilities.all()].filter((x: any) => !x.isNonstandard && x.name.length > 4).map((x: any) => x.name);
  for (const f of ['battle', 'player', 'play', 'whatif', 'pool']) {
    const code = fs.readFileSync(`src/lab/${f}.ts`, 'utf8').replace(/\/\/.*|\/\*[\s\S]*?\*\//g, '');
    const strings = [...code.matchAll(/(['"`])((?:(?!\1).)*)\1/g)].map(m => m[2]);
    expect(names.filter(n => strings.includes(n) || strings.includes(n.toLowerCase().replace(/[^a-z0-9]/g, '')))).toEqual(['No Ability'].filter(n => names.includes(n)));
  }
});
