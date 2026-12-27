# To do

Work top to bottom. Each step ends with something I can try myself.

## 0. Before coding (me)
- [x] Read spec.md and change anything that's wrong
- [ ] Write down my league's roster size, bans, Mega rules and team sheet rule
- [ ] List 3-5 draft leagues or players whose replays I trust
- [ ] Free up some disk space (about 13 GB left)

## 1. Facts and damage
- [ ] Set up the project and database
- [ ] Load Champions Pokémon, moves, items and abilities
- [ ] Add the damage calculator with Regulation M-D support
- [ ] **Try it:** compare 5 calculations with Showdown's own calculator

## 2. Prep page (no AI yet)
- [ ] Enter and save both rosters
- [ ] Show speed comparisons, threats and key damage numbers
- [ ] **Try it:** prep for this week's opponent

## 3. Replays
- [ ] Download replays for my opponents and trusted leagues, slowly and only once each
- [ ] Record what each player brings, leads with and clicks
- [ ] **Try it:** open an opponent's scouting report and check it against one replay

## 4. AI coach
- [ ] Add my notes and chosen guides to the database, with search
- [ ] Compare 2-3 small free models on the same 10 prep questions and keep the best
- [ ] Build coach mode, then "just show me"
- [ ] **Try it:** do a full prep and check that every fact shows its source

## 5. Build guesser (hardest part)
- [ ] Turn a battle log into turn-by-turn events
- [ ] Rule out builds using damage dealt, damage taken and move order
- [ ] Account for crits, items, abilities, weather, screens, spread moves, stat boosts, Tailwind and Trick Room
- [ ] Simulate 100 battles with known teams and measure accuracy
- [ ] **Try it:** step through one of my old replays and see the guesses change

## 6. Live panel
- [ ] Chrome extension that reads my Showdown battle
- [ ] Panel with the best guess for each enemy
- [ ] Alerts for findings that could change a decision
- [ ] **Try it:** play 3 practice games, then a league match

## Later
- [ ] Other formats, then Switch support
- [ ] Stronger paid AI model, if the free one isn't good enough
- [ ] Share with league friends
