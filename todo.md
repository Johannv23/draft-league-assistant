# To do

**End goal:** give it any two teams and it comes up with strategies as good as a strong player's, explains why they work, and shows evidence. Then it can take a match someone lost and build them a team and plan that would do clearly better.

**Plan approved 29 December 2026. No coding until I say to start a step.**

Work top to bottom. Each step ends with something I can try. How it all works is in `spec.md`.

| Step | What I get at the end | Needs |
|---|---|---|
| 1. Finish the basics | Damage and speed I trust | Nothing |
| 2. Battle lab | Any situation played out with every ability working | Step 1 |
| 3. Likely sets | Realistic sets for every Pokémon | Step 1 |
| 4. Strategy finder | Full plans with reasons, for any two teams | Steps 2, 3 |
| 5. Judge | Those plans ranked by full games | Step 4, my OK to download |
| 6. Replays | What each player really does | Replays |
| 7. Beat the winner | A better team and plan for whoever lost | Steps 4-6 |
| 8. AI coach | Talk the plan through | Step 4 |
| 9-10. Live help | Build guesses and alerts in battle | Steps 2, 3, 6 |

## What I need to provide
- [ ] Before step 4 is tested: my own plan for 4 more matchups, in `docs/test-matchups.md`, written before seeing the tool's answer. Pick different styles
- [ ] Before step 5: OK to download openVGCengine (about 390 MB, unsigned, from GitHub)
- [ ] Before step 6: 10 or more replays with both rosters, and 3-5 leagues or players I trust
- [ ] Any time: my league's roster size, bans, and whether team sheets are open

## 1. Finish the basics
- [x] Set up the project and database
- [x] Load Champions Pokémon, moves, items and abilities
- [x] Add the damage calculator with Regulation M-D support
- [x] Enter and save both rosters
- [x] Show speed comparisons, threats and key damage numbers
- [ ] Switch the command-line calculator from Gen 9 to Champions rules
- [ ] **Try it:** compare 5 calculations with Showdown's own calculator, and use the prep page for this week's opponent

## 2. Battle lab: every effect, at the right moment
- [ ] Add Showdown's simulator to the project, fixed to one version
- [ ] Set up any situation: Pokémon, sets, HP, boosts, status, weather, terrain, Tailwind, Trick Room, screens
- [ ] Play it forward turn by turn, with both sides picking sensible moves by looking ahead, not following a script
- [ ] Add the **"what if" test**: replay the same battles with one thing removed (an ability, item, move or partner) and measure the difference
- [ ] Test the timing rules in `spec.md`, including several effects in the same turn
- [ ] Check every ability in `docs/abilities-by-timing.md`: it acts, and the "what if" test can see it. List any that can't be shown
- [ ] Do the same for every item, and for each type of status move
- [ ] Meet the speed targets in `spec.md`
- [ ] **Try it:** set up any two pairs, press play, and read what happened and which effects mattered

## 3. Likely sets
- [ ] Load ladder statistics for moves, items, abilities and stat points, credited to Smogon
- [ ] Give each Pokémon its few most likely sets, with how common each is
- [ ] When there are no statistics, build sensible sets from its legal moves and say so (Lycanroc-Midnight, for example)
- [ ] Follow the rules every time: 66 stat points, 4 moves, no repeated items, my league's Mega rules
- [ ] **Try it:** check the likely sets for this week's opponent

## 4. Strategy finder: any team against any team
Rewrite the rough version in `src/prep/strategy.ts`.
- [ ] **Understand both teams:** what each one is trying to do, and each Pokémon's possible jobs, found by testing and not by a list of names
- [ ] **Come up with ideas** from every angle in `spec.md`, not only walls
- [ ] **Find combinations:** test pairs together and apart. Keep the ones that are better together, and warn about the ones that get in each other's way
- [ ] **Build full plans:** a six, four, leads, sets, win condition, first turns, what beats it, and a backup
- [ ] **Attack its own plans:** let the opponent look for the best answer, then fix the plan or drop it
- [ ] **Explain each plan** using "what if" results: this works because of X, and without X it drops this much
- [ ] Give at least 3 truly different plans, or say there aren't 3 good ones
- [ ] No strategy code may mention a Pokémon, move or ability by name. Test this automatically
- [ ] Run it on 20 varied matchups: rain, sun, sand, snow, terrain, Trick Room, Tailwind, Intimidate and its counters, redirection, setup, stall and fast offence
- [ ] **Done when:**
  - it works on all 20 without special fixes
  - it reaches the main idea in at least 4 of my 5 test matchups
  - I'd seriously consider its best plan in all 5
- [ ] **Try it:** compare its plans with mine for this week's match

## 5. The judge
- [ ] **Go or no-go check:** does openVGCengine run on 8 GB, accept draft teams and follow our Mega rules?
- [ ] Time its Fast Mode and its Search Mode. Screen with Fast, and use Search only for the best 2 plans
- [ ] Check it's worth trusting: does it favour the real winner of past league matches clearly more often than a coin flip?
- [ ] Connect it behind one small interface, so it can be swapped out
- [ ] Test my plans against all their likely fours. Show the best plan, the safest plan and the margin of error
- [ ] When the judge and the strategy finder disagree, show both
- [ ] **If it fails the check:** use the battle lab's own players instead, and say the ranking is weaker
- [ ] **Try it:** see this week's plans ranked, with reasons

## 6. Replays and scouting
- [ ] Agree with my colleague how replays arrive: links, or saved .html or .log files
- [ ] Download links slowly and only once each. Private replays stay on this Mac
- [ ] Turn each replay into turns: brings, leads, moves, items, abilities, Megas, damage, KOs and winner
- [ ] Work out likely sets from what was shown, with confidence. Never fill gaps silently
- [ ] Build a profile per player: brings, leads, Mega choice, habits, and what they do when behind
- [ ] Feed this into likely sets and plans, trusting it more as games add up
- [ ] **Try it:** open an opponent's scouting report and check it against one replay

## 7. Beat the winner
- [ ] Explain the loss: team, bring, leads, key turns or luck
- [ ] Rebuild from the loser's own roster only
- [ ] Offer a **fair** version (only what was known before the match) and a **hindsight** version (uses the replay). Never mix them up
- [ ] Improve in rounds: plan, test, find what beats it, fix, repeat
- [ ] Let the winner adapt too, then run a final test on fresh games
- [ ] **Done when**, across at least 10 replays, the fair version:
  - raises the loser's simulated win rate by 10 points or more on average, beyond the margin of error
  - wins at least 50% against the winner's team on average, even when the winner adapts
  - reports the matches where the roster is too far behind, instead of hiding them
- [ ] **Try it:** pick a match I know well and judge whether the new plan makes sense

## 8. AI coach
- [ ] Add my notes and chosen guides to the database, with search
- [ ] Compare 2-3 small free models on the same 10 prep questions and keep the best
- [ ] Build coach mode, then "just show me". It explains and questions the plans from step 4, and never invents facts
- [ ] **Try it:** do a full prep and check that every fact shows its source

## 9. Build guesser
- [ ] Rule out builds using damage dealt, damage taken and move order, on top of the replay reader from step 6
- [ ] Account for everything active at that moment, using the battle lab
- [ ] Simulate 100 battles with known teams and measure accuracy
- [ ] **Try it:** step through one of my old replays and see the guesses change

## 10. Live panel
- [ ] Chrome extension that reads my Showdown battle
- [ ] Panel with the best guess for each enemy
- [ ] Alerts for findings that could change a decision
- [ ] **Try it:** play 3 practice games, then a league match

## Later
- [ ] Other formats, then Switch support
- [ ] Stronger paid AI model, if the free one isn't good enough
- [ ] Share with league friends
