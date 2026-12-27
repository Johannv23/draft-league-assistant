import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const DATA_DIR = path.join(process.cwd(), 'data');
const DB_PATH = path.join(DATA_DIR, 'champions.db');

export function openDb(): Database.Database {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
  const db = new Database(DB_PATH);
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
      source_url TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS moves (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      type TEXT NOT NULL,
      category TEXT NOT NULL,
      base_power INT,
      accuracy INT,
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
  `);
}
