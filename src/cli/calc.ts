import { calcDamage, StatPoints, DamageParams } from '../calc/damage';

function usage(): void {
  console.log(`Usage: npm run calc -- [options]

Required:
  --attacker <species>      Attacker species name
  --defender <species>      Defender species name
  --move <move>             Move name

Stat points (0-32 each, 66 total):
  --atk-sp <n>             Attacker Attack stat points
  --def-sp <n>             Attacker Defense stat points
  --spa-sp <n>             Attacker Sp. Atk stat points
  --spd-sp <n>             Attacker Sp. Def stat points
  --spe-sp <n>             Attacker Speed stat points
  --hp-sp <n>              Attacker HP stat points
  --def-atk-sp <n>         Defender Attack stat points
  --def-def-sp <n>         Defender Defense stat points
  --def-spa-sp <n>         Defender Sp. Atk stat points
  --def-spd-sp <n>         Defender Sp. Def stat points
  --def-spe-sp <n>         Defender Speed stat points
  --def-hp-sp <n>          Defender HP stat points

Natures/items/abilities:
  --attacker-nature <n>    Attacker nature (default: Hardy)
  --defender-nature <n>    Defender nature (default: Hardy)
  --attacker-item <item>   Attacker held item
  --defender-item <item>   Defender held item
  --attacker-ability <ab>  Attacker ability
  --defender-ability <ab>  Defender ability

Field conditions:
  --weather <w>            Sun|Rain|Sand|Snow
  --terrain <t>            Electric|Grassy|Misty|Psychic
  --doubles-spread         Apply spread move penalty (0.75x)

Examples:
  npm run calc -- --attacker Rillaboom --defender "Calyrex-Shadow" --move "Grassy Glide" --atk-sp 32 --attacker-nature Adamant
  npm run calc -- --attacker "Flutter Mane" --defender Rillaboom --move Moonblast --spa-sp 20 --attacker-nature Modest --attacker-item "Choice Specs"
`);
}

function parseArgs(argv: string[]): DamageParams | null {
  const args = argv.slice(2);
  if (args.includes('--help') || args.includes('-h')) {
    usage();
    return null;
  }

  const get = (flag: string): string | undefined => {
    const i = args.indexOf(flag);
    return i !== -1 ? args[i + 1] : undefined;
  };
  const getNum = (flag: string): number | undefined => {
    const v = get(flag);
    return v !== undefined ? parseInt(v, 10) : undefined;
  };
  const has = (flag: string): boolean => args.includes(flag);

  const attacker = get('--attacker');
  const defender = get('--defender');
  const move = get('--move');

  if (!attacker || !defender || !move) {
    console.error('Error: --attacker, --defender, and --move are required.');
    usage();
    return null;
  }

  const atkSp: StatPoints = {
    hp: getNum('--hp-sp'),
    atk: getNum('--atk-sp'),
    def: getNum('--def-sp'),
    spa: getNum('--spa-sp'),
    spd: getNum('--spd-sp'),
    spe: getNum('--spe-sp'),
  };
  const defSp: StatPoints = {
    hp: getNum('--def-hp-sp'),
    atk: getNum('--def-atk-sp'),
    def: getNum('--def-def-sp'),
    spa: getNum('--def-spa-sp'),
    spd: getNum('--def-spd-sp'),
    spe: getNum('--def-spe-sp'),
  };

  return {
    attacker: {
      species: attacker,
      statPoints: atkSp,
      nature: get('--attacker-nature'),
      item: get('--attacker-item'),
      ability: get('--attacker-ability'),
    },
    defender: {
      species: defender,
      statPoints: defSp,
      nature: get('--defender-nature'),
      item: get('--defender-item'),
      ability: get('--defender-ability'),
    },
    move,
    field: {
      weather: get('--weather'),
      terrain: get('--terrain'),
      isDoublesSpread: has('--doubles-spread'),
    },
  };
}

function main(): void {
  const params = parseArgs(process.argv);
  if (!params) return;

  try {
    const result = calcDamage(params);
    console.log('\n' + result.description);
    console.log(`\nDamage range: ${result.low}–${result.high} HP (${result.percent.low}–${result.percent.high})`);
    console.log('All 16 rolls:', result.rolls.join(', '));
    console.log('\nSource:', result.source);
  } catch (e: any) {
    console.error('Error:', e.message);
    process.exit(1);
  }
}

main();
