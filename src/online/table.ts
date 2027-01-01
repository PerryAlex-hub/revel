export type Random = () => number;

export type Table<State, Options, Action, Event> = {
  seats: [fewest: number, most: number];
  options: (given: Record<string, unknown>) => Options;
  begin: (names: string[], options: Options, first: number, random: Random, last?: State) => State;
  act: (state: State, who: number, action: Action, random: Random) => { state: State; event: Event };
  anyOrder?: (state: State, action: Action) => boolean;
  auto: (state: State, who: number, random: Random) => Action;
  waiting: (state: State) => number[];
  hide: (state: State, who: number) => State;
};
