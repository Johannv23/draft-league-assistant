# Draft League Assistant: Spec

**Goal:** help me prep for Pokémon draft league matches, and work out enemy builds live on Showdown.
**User:** just me, on my Mac. No logins or hosting.
**First format:** `[Gen 9 Champions] 4v4 Doubles Draft` (level 50, bring 6, pick 4). Other formats come later as settings.

## What it does

**1. Match prep (before)**
- I enter both rosters. It shows threats, speed comparisons and damage numbers.
- **Coach mode (default):** asks me questions, then critiques my plan.
- **"Just show me":** suggests a six, sets, leads and win conditions.

**2. Live alerts (during)**
- A panel beside the battle shows the best guess for each enemy's item, nature and stats.
- After each turn, damage dealt, damage taken and move order rule out builds that don't fit.
- An alert appears only when a finding could change my decision. It gives the conclusion, reason and confidence in 1-2 lines.

**3. Database (what the AI looks up)**
- Game facts: stats, moves, abilities, items, types
- My league: rosters, bans, special rules
- Replays: my opponents' and strong draft leagues'
- Strategy guides, common sets and my own notes

## How it works
- **Code does the facts and maths.** The AI only explains, questions and critiques, using what was looked up.
- **Live alerts use no AI**, so they are fast and can't invent facts.
- **Parts:** Chrome extension (live panel), local web page (prep), SQLite database, Showdown's damage calculator (`@smogon/calc`), a small free AI model through Ollama. All TypeScript.

## Limits to design around
- Enemy HP shows as a percentage and damage is random, so builds are ranges, not certainties.
- Public replays also show percentages, not exact HP or full sets.
- "High level" isn't labelled on replays. I supply a list of trusted leagues or players.
- My Mac has 8 GB of memory and about 13 GB free disk, so the AI must be small (about 3 GB).
- Champions rules change by season. The latest published calculator (0.12.0) predates the current set, M-D; its newer source code supports it.

## Version 1 is done when
- Damage results match Showdown's calculator on 50 test cases.
- In 100 simulated battles with known teams, the true build is never ruled out, and findings labelled "90% sure" are right about 90% of the time.
- Alerts appear within 1 second of a turn ending.
- Every fact the coach states can be traced to the database or calculator.
- I've used it for one real match, from prep to finish.

## Not in version 1
Switch support, other users, other formats, picking moves for me, help with the draft itself.

## Still to confirm
- My league's roster size, bans, Mega rules, and whether team sheets are open
- Which leagues count as "high level"
