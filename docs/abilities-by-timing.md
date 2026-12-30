# Every ability in Champions, by when it acts

Taken from Showdown's Champions code (commit 3d04c82, 27 December 2026), not from memory. It covers all 228 abilities that a legal Pokémon can have. An ability appears more than once if it acts at more than one moment.

**This is a checklist, not a rulebook.** The simulator applies the real effects. This list is how we prove nothing was missed: every ability here gets tested (to-do, step 2).

## When it enters the battle, or when it Mega Evolves (35)
Anticipation, Cloud Nine, Commander, Costar, Curious Medicine, Download, Drizzle, Drought, Electric Surge, Fairy Aura, Forecast, Forewarn, Frisk, Gluttony, Grassy Surge, Hospitality, Illusion, Imposter, Intimidate, Klutz, Mimicry, Mold Breaker, Opportunist, Pressure, Psychic Surge, Sand Stream, Screen Cleaner, Slow Start, Snow Warning, Special Order, Supersweet Syrup, Supreme Overlord, Trace, Unnerve, Zero to Hero

## When it is hit, or would be hit (72)
Aftermath, Anger Point, Aura Guard, Battle Armor, Berserk, Bulletproof, Color Change, Cursed Body, Cute Charm, Damp, Disguise, Dry Skin, Earth Eater, Effect Spore, Electromorphosis, Emergency Exit, Filter, Flame Body, Flash Fire, Fluffy, Friend Guard, Fur Coat, Gluttony, Good as Gold, Gooey, Grass Pelt, Heatproof, Illusion, Innards Out, Justified, Levitate, Lightning Rod, Magic Bounce, Magic Guard, Marvel Scale, Motor Drive, Multiscale, Mummy, Oblivious, Overcoat, Own Tempo, Pickpocket, Poison Heal, Poison Point, Punk Rock, Purifying Salt, Rattled, Ripen, Rock Head, Rough Skin, Sand Spit, Sap Sipper, Seed Sower, Shell Armor, Shield Dust, Solid Rock, Soundproof, Spicy Spray, Stamina, Static, Storm Drain, Sturdy, Telepathy, Thermal Exchange, Thick Fat, Toxic Debris, Volt Absorb, Wandering Spirit, Water Absorb, Water Bubble, Water Compaction, Weak Armor

## When stats, status or other effects change (45)
Aroma Veil, Big Pecks, Clear Body, Commander, Competitive, Contrary, Corrosion, Defiant, Disguise, Early Bird, Flower Veil, Guard Dog, Hyper Cutter, Ice Body, Illuminate, Immunity, Inner Focus, Insomnia, Keen Eye, Leaf Guard, Limber, Magma Armor, Mirror Armor, Oblivious, Opportunist, Overcoat, Own Tempo, Purifying Salt, Rattled, Ripen, Sand Force, Sand Rush, Sand Veil, Scrappy, Snow Cloak, Steadfast, Sweet Veil, Synchronize, Thermal Exchange, Trace, Unaware, Vital Spirit, Water Bubble, Water Veil, White Smoke

## When a Pokémon faints or leaves the battle (19)
Battle Bond, Cloud Nine, Eelevate, Flash Fire, Guard Dog, Illusion, Moxie, Natural Cure, Opportunist, Receiver, Regenerator, Run Away, Shadow Tag, Slow Start, Suction Cups, Supreme Overlord, Unburden, Unnerve, Zero to Hero

## When weather or terrain changes, or while it lasts (7)
Dry Skin, Forecast, Ice Body, Mega Sol, Mimicry, Rain Dish, Solar Power

## When an item is used, lost, eaten or stolen (10)
Berserk, Cheek Pouch, Cud Chew, Liquid Ooze, Magician, Ripen, Sticky Hold, Symbiosis, Unburden, Unnerve

## At the end of the turn (11)
Cud Chew, Harvest, Healer, Hunger Switch, Hydration, Moody, Opportunist, Pickup, Shed Skin, Slow Start, Speed Boost

## Who moves when, and what can be used (15)
Armor Tail, Chlorophyll, Damp, Gale Wings, Prankster, Pressure, Queenly Majesty, Quick Draw, Quick Feet, Sand Rush, Slow Start, Slush Rush, Stall, Surge Surfer, Swift Swim

## While it attacks (power, type, accuracy or target) (66)
Adaptability, Aerilate, Analytic, Battle Bond, Blaze, Compound Eyes, Dragon's Maw, Dragonize, Fairy Aura, Fire Mane, Guts, Heavy Metal, Huge Power, Hustle, Illuminate, Infiltrator, Iron Fist, Keen Eye, Libero, Light Metal, Liquid Voice, Long Reach, Mega Launcher, Merciless, Minus, Mold Breaker, No Guard, Overgrow, Parental Bond, Piercing Drill, Pixilate, Plus, Poison Touch, Protean, Punk Rock, Pure Power, Reckless, Refrigerate, Rivalry, Sand Force, Sand Veil, Scrappy, Sharpness, Sheer Force, Skill Link, Slow Start, Sniper, Snow Cloak, Solar Power, Stakeout, Stalwart, Stance Change, Steely Spirit, Stench, Strong Jaw, Super Luck, Supreme Overlord, Swarm, Tangled Feet, Technician, Torrent, Tough Claws, Toxic Boost, Transistor, Unseen Fist, Water Bubble

## Moves and items
The same applies to all 525 moves (183 of them status moves) and 178 items. The simulator runs them all, so they need testing, not rewriting.

**Refresh this file** whenever the Champions data is updated or the regulation changes.
