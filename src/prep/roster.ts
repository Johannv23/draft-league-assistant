import type Database from 'better-sqlite3';

export type Side = 'me' | 'opponent';

export interface Usage { kills: number; assists: number; deaths: number; games: number }

export interface Mon {
  id: string;
  name: string;
  types: string[];
  base: { hp: number; atk: number; def: number; spa: number; spd: number; spe: number };
  abilities: string[];
  isMega: boolean;
  requiredItem: string | null;
  source: string;
  usage: Usage | null;
}

export interface Roster { side: Side; name: string; mons: Mon[] }

const toID = (s: string) => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');

const REGIONS: Record<string, string> = {
  hisuian: 'hisui', alolan: 'alola', galarian: 'galar', paldean: 'paldea',
};

/** Accepts sheet-style names ("Mega Gyarados", "Hisuian Zoroark") as well as Showdown's own. */
export function nameToIds(name: string): string[] {
  const words = name.trim().split(/\s+/);
  const ids = [toID(name)];
  const first = toID(words[0] ?? '');
  if (first === 'mega' && words.length > 1) {
    const last = toID(words[words.length - 1]);
    // "Mega Raichu X" -> raichumegax
    if (words.length > 2 && /^[xyz]$/.test(last)) ids.push(toID(words.slice(1, -1).join('')) + 'mega' + last);
    ids.push(toID(words.slice(1).join('')) + 'mega');
  } else if (REGIONS[first]) {
    ids.push(toID(words.slice(1).join('')) + REGIONS[first]);
  }
  return ids;
}

function findMon(db: Database.Database, name: string): string | null {
  const q = db.prepare('SELECT id FROM pokemon WHERE id = ?');
  for (const id of nameToIds(name)) {
    if (q.get(id)) return id;
  }
  return null;
}

/** One Pokémon per line: "Name" or "Name, kills, assists, deaths, games". */
export function parseRoster(db: Database.Database, text: string) {
  const entries: { id: string; usage: Usage | null }[] = [];
  const errors: string[] = [];
  for (const line of text.split('\n').map(l => l.trim()).filter(Boolean)) {
    const [name, ...rest] = line.split(',').map(x => x.trim());
    const id = findMon(db, name);
    if (!id) {
      errors.push(`I don't know "${name}" in the Champions data. Check the spelling.`);
      continue;
    }
    const row = db.prepare('SELECT abilities, base_species FROM pokemon WHERE id = ?').get(id) as { abilities: string; base_species: string };
    if (row.abilities === '[]') {
      errors.push(`"${name}" only appears during a battle. List ${row.base_species} instead.`);
      continue;
    }
    if (entries.some(e => e.id === id)) {
      errors.push(`"${name}" is listed twice.`);
      continue;
    }
    let usage: Usage | null = null;
    if (rest.length) {
      if (rest.length !== 4 || rest.some(r => !/^\d+$/.test(r))) {
        errors.push(`"${line}": after the name, put exactly four numbers (kills, assists, deaths, games) or nothing.`);
        continue;
      }
      const [kills, assists, deaths, games] = rest.map(Number);
      usage = { kills, assists, deaths, games };
    }
    entries.push({ id, usage });
  }
  if (!entries.length && !errors.length) errors.push('The roster is empty.');
  return { entries, errors };
}

export function saveRoster(db: Database.Database, side: Side, name: string, text: string): string[] {
  const { entries, errors } = parseRoster(db, text);
  if (errors.length) return errors;
  db.transaction(() => {
    db.prepare('DELETE FROM roster_pokemon WHERE side = ?').run(side);
    db.prepare(`INSERT INTO rosters (side, name, saved_at) VALUES (?, ?, ?)
      ON CONFLICT(side) DO UPDATE SET name = excluded.name, saved_at = excluded.saved_at`)
      .run(side, name.trim() || (side === 'me' ? 'Me' : 'Opponent'), new Date().toISOString());
    const ins = db.prepare(`INSERT INTO roster_pokemon (side, position, pokemon_id, kills, assists, deaths, games)
      VALUES (?, ?, ?, ?, ?, ?, ?)`);
    entries.forEach((e, i) => ins.run(side, i, e.id,
      e.usage?.kills ?? null, e.usage?.assists ?? null, e.usage?.deaths ?? null, e.usage?.games ?? null));
  })();
  return [];
}

export function getRoster(db: Database.Database, side: Side): Roster | null {
  const head = db.prepare('SELECT name FROM rosters WHERE side = ?').get(side) as { name: string } | undefined;
  if (!head) return null;
  const rows = db.prepare(`SELECT p.*, r.kills, r.assists, r.deaths, r.games
    FROM roster_pokemon r JOIN pokemon p ON p.id = r.pokemon_id WHERE r.side = ? ORDER BY r.position`).all(side) as any[];
  return {
    side,
    name: head.name,
    mons: rows.map(r => ({
      id: r.id,
      name: r.name,
      types: JSON.parse(r.types),
      base: { hp: r.base_hp, atk: r.base_atk, def: r.base_def, spa: r.base_spa, spd: r.base_spd, spe: r.base_spe },
      abilities: JSON.parse(r.abilities),
      isMega: !!r.is_mega,
      requiredItem: r.required_item,
      source: r.source_url,
      usage: r.games === null ? null : { kills: r.kills, assists: r.assists, deaths: r.deaths, games: r.games },
    })),
  };
}

export function rosterToText(r: Roster): string {
  return r.mons.map(m => m.usage
    ? `${m.name}, ${m.usage.kills}, ${m.usage.assists}, ${m.usage.deaths}, ${m.usage.games}`
    : m.name).join('\n');
}
