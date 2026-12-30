// Writes src/tests/damage-cases.json: damage worked out by Showdown's battle engine,
// so the calculator is checked against something other than itself.
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { Battle } = require('../vendor/showdown/sim/battle');
const data = require('../data/champions.json');
const moves = new Map(data.moves.map(m => [m.id, m]));
let seed = 7;
const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor(seed / 65536) % n; };
const pick = a => a[rnd(a.length)];
const NATURES = ['Adamant', 'Modest', 'Bold', 'Calm', 'Jolly', 'Timid', 'Hardy', 'Quiet', 'Lonely'];
const WEATHER = [['', ''], ['', ''], ['Rain', 'raindance'], ['Sun', 'sunnyday'], ['Snow', 'snowscape'], ['Sand', 'sandstorm']];
// Left out: moves whose power depends on things the calculator isn't told about.
const SKIP = new Set(['payback', 'lashout', 'steelroller', 'poltergeist', 'naturalgift', 'fling', 'tripleaxel', 'lastrespects', 'ragefist', 'futuresight', 'terastarstorm', 'fickle beam', 'ficklebeam', 'expandingforce', 'risingvoltage', 'knockoff', 'fusionbolt', 'grassyglide']);
const points = () => { const sp = {}; let left = 66; for (const k of ['atk', 'spa', 'def', 'spd', 'hp', 'spe'].sort(() => rnd(3) - 1)) { const v = Math.min(left, pick([0, 0, 4, 16, 32, 32])); sp[k] = v; left -= v; } return sp; };
const cases = [];
while (cases.length < 150) {
  const a = pick(data.species), d = pick(data.species);
  if (!a.abilities.length || !d.abilities.length) continue;
  const m = moves.get(pick(a.moves));
  if (m.category === 'Status' || !m.basePower || m.tags.length || SKIP.has(m.id)) continue;
  const set = (s) => ({ name: s.name, species: s.name, ability: s.abilities[0], item: '', moves: ['protect'], nature: pick(NATURES), evs: points(), ivs: { hp: 31, atk: 31, def: 31, spa: 31, spd: 31, spe: 31 }, level: 50, gender: 'M' });
  const A = set(a), D = set(d), filler = () => ({ ...set(data.species.find(s => s.id === 'milotic')), ability: 'Marvel Scale' });
  const b = new Battle({ formatid: 'gen9championslab', seed: [1, 2, 3, 4], p1: { name: 'a', team: [A, filler()] }, p2: { name: 'b', team: [D, filler()] } });
  if (b.requestState === 'teampreview') b.makeChoices('default', 'default');
  const s = b.p1.active[0], t = b.p2.active[0];
  if (s.species.id !== a.id || t.species.id !== d.id || b.dex.moves.get(m.id).multihit) continue;
  const [weather, weatherId] = pick(WEATHER);
  b.field.clearWeather(); b.field.clearTerrain();
  if (weatherId) b.field.setWeather(weatherId, s);
  b.randomChance = () => false;
  const out = [];
  for (const r of [15, 0]) {
    b.randomizer = x => b.trunc(b.trunc(x * (100 - r)) / 100);
    s.clearBoosts(); t.clearBoosts(); s.hp = s.maxhp; t.hp = t.maxhp;
    b.effectState = {};
    let am = b.dex.getActiveMove(m.id);
    b.setActiveMove(am, s, t);
    b.singleEvent('ModifyType', am, null, s, t, am, am); b.singleEvent('ModifyMove', am, null, s, t, am, am);
    am = b.runEvent('ModifyType', s, t, am, am); am = b.runEvent('ModifyMove', s, t, am, am);
    if (['allAdjacent', 'allAdjacentFoes'].includes(am.target)) am.spreadHit = true;
    b.runEvent('PrepareHit', s, t, am);
    const ok = t.runImmunity(am, false) && b.runEvent('TryHit', t, s, am);
    const n = ok ? b.actions.getDamage(s, t, am, true) : 0;
    out.push(typeof n === 'number' ? n : 0);
  }
  const mon = x => ({ species: x.species, ability: x.ability, nature: x.nature, statPoints: x.evs });
  cases.push({ attacker: mon(A), defender: mon(D), move: m.name, weather: weather || undefined, low: out[0], high: out[1] });
}
fs.writeFileSync('src/tests/damage-cases.json', '[\n' + cases.map(c => '  ' + JSON.stringify(c)).join(',\n') + '\n]\n');
console.log(cases.length, 'cases,', cases.filter(c => c.high === 0).length, 'with no damage');
