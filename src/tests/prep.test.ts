import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'net';
import type http from 'http';
import { openDb } from '../db/schema';
import { loadChampions } from '../data/load';
import { getRoster, nameToIds, parseRoster, rosterToText, saveRoster } from '../prep/roster';
import { analyse, Conditions, hitsBetween, movesFor, speedCell, speedRow, tierOf } from '../prep/analyse';
import { createServer } from '../web/server';

const MINE = `Archaludon, 4, 0, 3, 6
Politoed
Mega Gyarados
Hisuian Zoroark
Vivillon
Mega Meganium
Raichu
Greninja
Bastiodon
Squawkabilly`;
const THEIRS = `Rillaboom
Mega Baxcalibur
Talonflame
Milotic
Toxtricity
Hatterene
Mega Camerupt
Vanilluxe
Farfetch'd
Lycanroc-Midnight`;

const db = openDb(':memory:');
loadChampions(db);
saveRoster(db, 'me', 'No_Please', MINE);
saveRoster(db, 'opponent', 'Owful Oricorios', THEIRS);
const me = getRoster(db, 'me')!;
const opp = getRoster(db, 'opponent')!;
const mon = (id: string) => [...me.mons, ...opp.mons].find(m => m.id === id)!;
const hit = (a: string, d: string, move: string, c: Conditions = {}) =>
  hitsBetween(movesFor(db, mon(a), c), mon(a), mon(d), c).find(h => h.move === move);

describe('rosters', () => {
  it('reads all 20 sheet names', () => {
    expect(me.mons.map(m => m.id)).toEqual(['archaludon', 'politoed', 'gyaradosmega', 'zoroarkhisui', 'vivillon', 'meganiummega', 'raichu', 'greninja', 'bastiodon', 'squawkabilly']);
    expect(opp.mons.map(m => m.id)).toEqual(['rillaboom', 'baxcaliburmega', 'talonflame', 'milotic', 'toxtricity', 'hatterene', 'cameruptmega', 'vanilluxe', 'farfetchd', 'lycanrocmidnight']);
  });
  it('handles lettered Megas', () => expect(nameToIds('Mega Raichu X')).toContain('raichumegax'));
  it('keeps usage and survives a round trip', () => {
    expect(me.mons[0].usage).toEqual({ kills: 4, assists: 0, deaths: 3, games: 6 });
    expect(parseRoster(db, rosterToText(me)).entries.map(e => e.id)).toEqual(me.mons.map(m => m.id));
  });
  it('explains mistakes and does not overwrite the saved roster', () => {
    expect(saveRoster(db, 'me', 'x', 'Pikablu\nRaichu, 1, 2')).toHaveLength(2);
    expect(saveRoster(db, 'me', 'x', 'Raichu\nRaichu')[0]).toMatch(/twice/);
    expect(saveRoster(db, 'me', 'x', '')[0]).toMatch(/empty/);
    expect(getRoster(db, 'me')!.name).toBe('No_Please');
  });
});

describe('speed', () => {
  // Champions: base + points + 20, then nature.
  it('matches the formula by hand', () => {
    expect(speedRow(mon('talonflame'), 'opponent', {})).toMatchObject({ min: 131, neutralMax: 178, max: 195, scarf: 292 });
  });
  it('gives the fewest points that outspeed', () => {
    // Greninja needs more than Rillaboom's 150: (122+0+20)*1.1 = 156 with no points.
    expect(speedCell(mon('greninja'), mon('rillaboom'), {})).toEqual({ verdict: 'invest', points: 0 });
    // Archaludon and Rillaboom share base 85.
    expect(speedCell(mon('archaludon'), mon('rillaboom'), {}).verdict).toBe('tie');
    expect(speedCell(mon('greninja'), mon('talonflame'), {}).verdict).toBe('never');
    expect(speedCell(mon('greninja'), mon('talonflame'), { myTailwind: true }).verdict).toBe('always');
  });
  it('Megas cannot hold a Scarf', () => expect(speedRow(mon('gyaradosmega'), 'me', {}).scarf).toBeNull());
});

describe('damage', () => {
  it('treats immunities as no damage', () => expect(hit('cameruptmega', 'talonflame' as any, 'Earth Power')).toBeUndefined());
  it('Weather Ball follows the weather', () => {
    expect(hit('politoed', 'cameruptmega', 'Weather Ball', { weather: 'Rain' })!.type).toBe('Water');
    expect(hit('meganiummega', 'rillaboom', 'Weather Ball')!.type).toBe('Fire'); // Mega Sol
  });
  it('Electro Shot is only practical in rain', () => {
    expect(hit('archaludon', 'milotic', 'Electro Shot')!.usable).toBe(false);
    expect(hit('archaludon', 'milotic', 'Electro Shot', { weather: 'Rain' })!.usable).toBe(true);
  });
  it('Sturdy means a KO is never called certain', () => {
    const h = hit('cameruptmega', 'bastiodon', 'Earth Power')!;
    expect(h.low).toBeGreaterThan(100);
    expect(tierOf(h)).toBe('can');
  });
  it('Poltergeist assumes the target may hold an item', () => {
    expect(hit('zoroarkhisui', 'rillaboom', 'Poltergeist')!.high).toBeGreaterThan(0);
  });
  it('flags hidden abilities that block a move', () => {
    expect(hit('milotic', 'politoed', 'Hydro Pump')).toMatchObject({ low: 0, notes: ['blocked if it has Water Absorb'] });
  });
  it('fills every cell, low never above high', () => {
    const a = analyse(db, me, opp, {});
    for (const c of [...a.mine.flat(), ...a.theirs.flat()]) expect(c.best!.low).toBeLessThanOrEqual(c.best!.high);
    expect(a.mine.flat()).toHaveLength(100);
    expect(a.theirs.flat()).toHaveLength(100);
  }, 20_000);
});

describe('league Mega rule', () => {
  const megas = ['gyaradosmega', 'meganiummega', 'baxcaliburmega', 'cameruptmega'];
  it('Megas always hold their own stone', () => {
    expect(megas.map(id => mon(id).requiredItem)).toEqual(['Gyaradosite', 'Meganiumite', 'Baxcalibrite', 'Cameruptite']);
  });
  it('choosing an item changes regular attackers but never Megas', () => {
    const plain = analyse(db, me, opp, {});
    const orb = analyse(db, me, opp, { item: 'Life Orb' });
    me.mons.forEach((m, i) => {
      if (m.isMega) expect(orb.mine[i]).toEqual(plain.mine[i]); else expect(orb.mine[i]).not.toEqual(plain.mine[i]);
    });
    opp.mons.forEach((m, i) => {
      if (m.isMega) expect(orb.theirs[i]).toEqual(plain.theirs[i]); else expect(orb.theirs[i]).not.toEqual(plain.theirs[i]);
    });
  }, 30_000);
  it('Pokémon not drafted as Megas stay in regular form', () => {
    for (const id of ['raichu', 'greninja']) expect(mon(id)).toMatchObject({ isMega: false, requiredItem: null });
  });
});

describe('web page', () => {
  let server: http.Server;
  let base = '';
  beforeAll(async () => {
    server = createServer(db);
    await new Promise<void>(r => server.listen(0, '127.0.0.1', r));
    base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(() => { server.close(); });
  const post = (b: unknown, type = 'application/json') =>
    fetch(`${base}/api/roster`, { method: 'POST', headers: { 'Content-Type': type }, body: JSON.stringify(b) });

  it('serves the page and the matchup', async () => {
    expect(await (await fetch(base)).text()).toContain('Match prep');
    const d = await (await fetch(`${base}/api/prep?weather=Rain`)).json() as any;
    expect(d.threats).toHaveLength(10);
    expect(d.conditions.weather).toBe('Rain');
  }, 20_000);
  it('returns move details with the calculator wording', async () => {
    const d = await (await fetch(`${base}/api/pair?attacker=cameruptmega&defender=meganiummega`)).json() as any;
    expect(d.hits[0].highText).toMatch(/Camerupt-Mega .* vs\. .*Meganium-Mega/);
  });
  it('rejects bad rosters and non-JSON posts', async () => {
    expect((await post({ side: 'me', name: 'x', text: 'Nope' })).status).toBe(400);
    expect((await post({ side: 'me', name: 'x', text: 'Raichu' }, 'text/plain')).status).toBe(415);
  });
});
