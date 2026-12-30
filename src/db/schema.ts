import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'champions.db');

export function openDb(dbPath: string = DB_PATH): Database.Database {
  if (dbPath === DB_PATH && !fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new Database(dbPath);
  db.pragma('foreign_keys = ON');
  db.pragma('journal_mode = WAL');
  createTables(db);
  return db;
}

function createTables(db: Database.Database): void {
  db.exec(`
    CREATE TABLE IF NOT EXISTS pokemon (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      types TEXT NOT NULL,
      base_hp INT NOT NULL,
      base_atk INT NOT NULL,
      base_def INT NOT NULL,
      base_spa INT NOT NULL,
      base_spd INT NOT NULL,
      base_spe INT NOT NULL,
      abilities TEXT NOT NULL,
      is_mega INT NOT NULL,
      base_species TEXT NOT NULL,
      required_item TEXT,
      source_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moves (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      base_power INT,
      accuracy INT,
      priority INT NOT NULL,
      target TEXT NOT NULL,
      tags TEXT NOT NULL,
      description TEXT,
      source_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS items (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      source_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS abilities (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      description TEXT,
      source_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS data_sources (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      url TEXT NOT NULL,
      fetched_at TEXT NOT NULL,
      commit_sha TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS learnsets (
      pokemon_id TEXT NOT NULL,
      move_id TEXT NOT NULL,
      PRIMARY KEY (pokemon_id, move_id)
    ) WITHOUT ROWID;

    CREATE TABLE IF NOT EXISTS rosters (
      side TEXT PRIMARY KEY CHECK (side IN ('me', 'opponent')),
      name TEXT NOT NULL,
      saved_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS roster_pokemon (
      side TEXT NOT NULL REFERENCES rosters(side) ON DELETE CASCADE,
      position INT NOT NULL,
      pokemon_id TEXT NOT NULL,
      kills INT,
      assists INT,
      deaths INT,
      games INT,
      PRIMARY KEY (side, position)
    );
  `);
}
