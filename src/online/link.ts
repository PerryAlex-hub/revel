export type Sent<Event, State> = { event: Event; state: State };
export type Link<Action, Event, State> = { send: (action: Action) => void; next: () => Promise<Sent<Event, State>> };

export class Feed<Action, Event, State> implements Link<Action, Event, State> {
  readonly send: (action: Action) => void;
  private readonly waiting: Sent<Event, State>[] = [];
  private take?: (sent: Sent<Event, State>) => void;

  constructor(send: (action: Action) => void) {
    this.send = send;
  }

  push(sent: Sent<Event, State>) {
    if (this.take) this.take(sent);
    else this.waiting.push(sent);
    this.take = undefined;
  }

  next(): Promise<Sent<Event, State>> {
    const first = this.waiting.shift();
    return first ? Promise.resolve(first) : new Promise((done) => (this.take = done));
  }
}
