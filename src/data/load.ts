import fs from 'fs';
import path from 'path';
import type Database from 'better-sqlite3';
import { openDb } from '../db/schema';

// data/champions.json is exported from Showdown's own "champions" data at a fixed
// commit, so every fact is the Champions version and loading works offline.
export const DATA_FILE = path.join(__dirname, '..', '..', 'data', 'champions.json');

interface ChampionsData {
  source: { repo: string; commit: string; commitDate: string; mod: string };
  species: {
    id: string; name: string; types: string[]; baseStats: Record<string, number>;
    abilities: string[]; isMega: boolean; baseSpecies: string; requiredItem: string | null; moves: string[];
  }[];
  moves: {
    id: string; name: string; type: string; category: string; basePower: number; accuracy: number | null;
    priority: number; target: string; tags: string[]; description: string;
  }[];
  items: { id: string; name: string; description: string }[];
  abilities: { id: string; name: string; description: string }[];
}

/** Replaces the game facts in the database. Saved rosters are left alone. */
export function loadChampions(db: Database.Database, file = DATA_FILE) {
  const data = JSON.parse(fs.readFileSync(file, 'utf8')) as ChampionsData;
  const url = `${data.source.repo}/tree/${data.source.commit}/data/mods/${data.source.mod}`;

  db.transaction(() => {
    for (const t of ['pokemon', 'moves', 'items', 'abilities', 'learnsets', 'data_sources']) {
      db.exec(`DELETE FROM ${t}`);
    }
    const mon = db.prepare(`INSERT INTO pokemon
      (id, name, types, base_hp, base_atk, base_def, base_spa, base_spd, base_spe, abilities, is_mega, base_species, required_item, source_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    const learn = db.prepare('INSERT INTO learnsets (pokemon_id, move_id) VALUES (?, ?)');
    for (const s of data.species) {
      const b = s.baseStats;
      mon.run(s.id, s.name, JSON.stringify(s.types), b.hp, b.atk, b.def, b.spa, b.spd, b.spe,
        JSON.stringify(s.abilities), s.isMega ? 1 : 0, s.baseSpecies, s.requiredItem, url);
      for (const m of s.moves) learn.run(s.id, m);
    }
    const move = db.prepare(`INSERT INTO moves
      (id, name, type, category, base_power, accuracy, priority, target, tags, description, source_url)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`);
    for (const m of data.moves) {
      move.run(m.id, m.name, m.type, m.category, m.basePower, m.accuracy, m.priority, m.target,
        JSON.stringify(m.tags), m.description, url);
    }
    for (const table of ['items', 'abilities'] as const) {
      const ins = db.prepare(`INSERT INTO ${table} (id, name, description, source_url) VALUES (?, ?, ?, ?)`);
      for (const x of data[table]) ins.run(x.id, x.name, x.description, url);
    }
    db.prepare('INSERT INTO data_sources (url, fetched_at, commit_sha) VALUES (?, ?, ?)')
      .run(url, data.source.commitDate, data.source.commit);
  })();

  return { pokemon: data.species.length, moves: data.moves.length, items: data.items.length, abilities: data.abilities.length };
}

if (require.main === module) {
  const db = openDb();
  console.log('Loaded Champions data:', loadChampions(db));
  db.close();
}
