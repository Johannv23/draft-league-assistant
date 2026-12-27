import { Dex } from '@pkmn/dex';
import { openDb } from '../db/schema';

const PS_REPO = 'https://github.com/smogon/pokemon-showdown';
const PS_API = 'https://api.github.com/repos/smogon/pokemon-showdown/commits/master';
const DAMAGE_CALC_SHA = 'ea00d90f1eef3c0d9a5d0e32d9f422404a5b6626';
const DAMAGE_CALC_URL = 'https://github.com/smogon/damage-calc';

async function fetchPsCommitSha(): Promise<string> {
  try {
    const res = await fetch(PS_API, {
      headers: { 'User-Agent': 'draft-league-assistant/0.1.0' },
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json() as { sha: string };
    return data.sha;
  } catch (e) {
    console.warn('Could not fetch PS commit SHA:', (e as Error).message);
    return 'unknown';
  }
}

async function main(): Promise<void> {
  console.log('Opening database...');
  const db = openDb();

  console.log('Fetching Pokémon Showdown commit SHA...');
  const psSha = await fetchPsCommitSha();
  console.log('PS commit:', psSha);

  const sourceUrl = `${PS_REPO}/tree/${psSha}/data`;
  const fetchedAt = new Date().toISOString();

  const insertPokemon = db.prepare(`
    INSERT OR REPLACE INTO pokemon (id, name, types, base_hp, base_atk, base_def, base_spa, base_spd, base_spe, source_url)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const insertMove = db.prepare(`
    INSERT OR REPLACE INTO moves (id, name, type, category, base_power, accuracy, source_url)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `);
  const insertItem = db.prepare(`
    INSERT OR REPLACE INTO items (id, name, description, source_url)
    VALUES (?, ?, ?, ?)
  `);
  const insertAbility = db.prepare(`
    INSERT OR REPLACE INTO abilities (id, name, description, source_url)
    VALUES (?, ?, ?, ?)
  `);
  const insertSource = db.prepare(`
    INSERT INTO data_sources (url, fetched_at, commit_sha) VALUES (?, ?, ?)
  `);

  console.log('Loading Pokémon...');
  let pokemonCount = 0;
  const loadPokemon = db.transaction(() => {
    for (const species of Dex.species.all()) {
      if (species.isNonstandard && species.isNonstandard !== 'Unobtainable') continue;
      const types = JSON.stringify(species.types);
      const bs = species.baseStats;
      insertPokemon.run(
        species.id, species.name, types,
        bs.hp, bs.atk, bs.def, bs.spa, bs.spd, bs.spe,
        sourceUrl
      );
      pokemonCount++;
    }
  });
  loadPokemon();
  console.log(`  Loaded ${pokemonCount} Pokémon`);

  console.log('Loading moves...');
  let moveCount = 0;
  const loadMoves = db.transaction(() => {
    for (const move of Dex.moves.all()) {
      if (move.isNonstandard && move.isNonstandard !== 'Unobtainable') continue;
      insertMove.run(
        move.id, move.name, move.type,
        move.category, move.basePower ?? null, move.accuracy === true ? null : (move.accuracy ?? null),
        sourceUrl
      );
      moveCount++;
    }
  });
  loadMoves();
  console.log(`  Loaded ${moveCount} moves`);

  console.log('Loading items...');
  let itemCount = 0;
  const loadItems = db.transaction(() => {
    for (const item of Dex.items.all()) {
      if (item.isNonstandard && item.isNonstandard !== 'Unobtainable') continue;
      insertItem.run(item.id, item.name, item.desc ?? item.shortDesc ?? null, sourceUrl);
      itemCount++;
    }
  });
  loadItems();
  console.log(`  Loaded ${itemCount} items`);

  console.log('Loading abilities...');
  let abilityCount = 0;
  const loadAbilities = db.transaction(() => {
    for (const ability of Dex.abilities.all()) {
      if (ability.isNonstandard && ability.isNonstandard !== 'Unobtainable') continue;
      insertAbility.run(ability.id, ability.name, ability.desc ?? ability.shortDesc ?? null, sourceUrl);
      abilityCount++;
    }
  });
  loadAbilities();
  console.log(`  Loaded ${abilityCount} abilities`);

  console.log('Recording data sources...');
  insertSource.run(sourceUrl, fetchedAt, psSha);
  insertSource.run(DAMAGE_CALC_URL, fetchedAt, DAMAGE_CALC_SHA);

  db.close();
  console.log('\nData load complete.');
}

main().catch(err => {
  console.error('Load failed:', err);
  process.exit(1);
});
