# Draft League Assistant: Spec

**Goal:** for any two teams, come up with strategies as good as a strong player's, explain why they work and show evidence. Then use replays to build a losing player a better team and plan. Also work out enemy builds live on Showdown.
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

## How strategy works
Four steps, the same for every matchup:
1. **Understand** what both teams want to do.
2. **Suggest** plans from many angles.
3. **Test** them by playing them out, while the opponent looks for answers.
4. **Explain** what made them work, using the "what if" test.

**The "what if" test** is how it understands any ability, item, move or partner without a rule for each one. Play the same battles with that one thing removed. If the result changes a lot, it matters, and that's the reason we give.

**Angles to look for ideas from**
- **Outlast:** walls, healing, Protect, and boosts gained from being hit
- **Overpower:** KO first, double up on one target, setup moves
- **Control speed:** Tailwind, Trick Room, paralysis, priority, Speed drops
- **Control the field:** weather, terrain, screens, and replacing theirs
- **Weaken or punish:** Intimidate, burn, and abilities that profit from being targeted or lowered
- **Protect a partner:** redirection, immunity, Fake Out, Wide Guard
- **Pressure:** threaten a KO, or make their best move a bad choice
- **Deny:** stop their setup, trap, sleep, Taunt, remove items
- **Use switching:** enter-the-battle effects again, pivot moves, healing on the way out
- **Trade well:** give up one Pokémon to win the endgame

**Helping isn't always helping.** Every partner is tested with the plan, not just next to it. For example, redirection can take away hits a teammate wanted.

## Rule: changes happen immediately
Always use the battle as it is at that moment, never as it was at the start of the turn.
- **Straight away, affecting the rest of the same turn:** stat boosts and drops (including between the hits of a multi-hit move), Tailwind, Trick Room, paralysis, burn, sleep, weather, terrain, items used up, abilities, Mega Evolution and faints.
- **Move order is worked out again after every action.**
- **End of turn:** Leftovers, Grassy Terrain healing, burn and poison damage, and countdowns.
- **How:** Showdown's own simulator already does this for every ability, move and item. Use it, and never write our own version. The damage calculator only knows about one hit, so it's for quick screening.
- Every ability is listed by when it acts in `docs/abilities-by-timing.md`.

## Speed: fast by default, deeper only when it matters
| Level | What it does | Target |
|---|---|---|
| Instant | Calculator only: narrows every possible team down to about 5 plans | under 5 seconds |
| Quick | Plays short battles for those plans | under 30 seconds |
| Deep | Full games with the judge, for the best 2 plans | a few minutes, in the background |

- Show each level's answer as soon as it's ready, and always say which level it came from. Quicker means less certain.
- Stop testing a plan early once it's clearly better or worse. Save results and only redo what changed.
- Use at most 4 of the 8 processor cores.
- Measured on this Mac: about 1.2 thousandths of a second per simulated turn, before choosing moves. Looking ahead costs more, so check these targets early in step 2.

## What we use from openVGCengine
[HibikiDev/openVGCengine](https://github.com/HibikiDev/openVGCengine), MIT licence. Keep its notice with anything we copy.
- **Use as the judge:** its simulator and trained player. It learned from standard tournament teams, not draft teams, so check it before trusting it.
- **Copy the ideas:** testing fours against fours (`preview_advisor.py`, `brings.py`), swapping one team member (`sixth.py`), tuning stat points (`spreadopt.py`), reading replays (`replay.py`), working out stat points from damage (`spreadfit.py`), and finding the turns that cost the game (`review.py`).
- **Not included there, so we build it:** reasons, draft rules, league scouting, and improving a losing team.
- A win rate is always labelled "two bots playing". It's never my real chance of winning.

## Limits to design around
- Enemy HP shows as a percentage and damage is random, so builds are ranges, not certainties.
- Public replays also show percentages, not exact HP or full sets.
- "High level" isn't labelled on replays. I supply a list of trusted leagues or players.
- My Mac has 8 GB of memory so the AI must be small (about 3 GB).
- Champions rules change by season. The latest published calculator (0.12.0) predates the current set, M-D; its newer source code supports it.

## Version 1 is done when
- Damage results match Showdown's calculator on 50 test cases.
- In 100 simulated battles with known teams, the true build is never ruled out, and findings labelled "90% sure" are right about 90% of the time.
- Alerts appear within 1 second of a turn ending.
- Every fact the coach states can be traced to the database or calculator.
- The strategy finder and "beat the winner" steps meet their "done when" checks in `todo.md`.
- I've used it for one real match, from prep to finish.

## Not in version 1
Switch support, other users, other formats, picking moves for me, help with the draft itself.

## League rules confirmed
- A Pokémon can only Mega Evolve if it was drafted as a Mega.
- A Pokémon drafted as a Mega can only hold its own Mega Stone.

## Still to confirm
- My league's roster size, bans, and whether team sheets are open
- Which leagues count as "high level"
