import { Generations } from '@smogon/calc';
import fs from 'fs';
import path from 'path';
import { FORMAT } from '../config/format';

interface Row { id: string; baseSpecies: string; types: string[]; baseStats: object }
const gen = Generations.get(FORMAT.calcGeneration as any);
const toID = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const rows = new Map<string, Row>(
  (JSON.parse(fs.readFileSync(path.join(__dirname, '..', '..', 'data', 'champions.json'), 'utf8')).species as Row[]).map(s => [s.id, s]));
const same = (a: Row, b: Row) => JSON.stringify([a.types, a.baseStats]) === JSON.stringify([b.types, b.baseStats]);

/**
 * The calculator doesn't list look-alike forms (Vivillon's patterns). Use the base form only when stats and types are identical.
 * Forms that change mid-battle depend on whether the Pokémon is attacking.
 */
export function calcSpecies(name: string, attacking = false): string | null {
  const id = toID(name);
  if (id === 'aegislash') return attacking ? 'aegislashblade' : 'aegislashshield';
  if (gen.species.get(id as any)) return id;
  const row = rows.get(id);
  const base = row && rows.get(toID(row.baseSpecies));
  return row && base && same(row, base) && gen.species.get(base.id as any) ? base.id : null;
}
