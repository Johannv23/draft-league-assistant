// Format rules live here, not scattered through the code.
export const FORMAT = {
  name: '[Gen 9 Champions] 4v4 Doubles Draft',
  gameType: 'Doubles' as const,
  /** @smogon/calc's number for Pokémon Champions. */
  calcGeneration: 0,
  maxPerStat: 32,
  maxTotal: 66,
  bring: 6,
  pick: 4,
  /** Regulation M-D is expected to end around this date; recheck the data then. */
  recheckRulesAfter: '2027-03-03',
};
