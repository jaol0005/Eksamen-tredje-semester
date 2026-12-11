// Interface til menukilden (C8), samme mønster som betalingsgatewayen. Forretningslogikken kender
// kun dette interface. HttpMenuSource henter fra et menu-API; FakeMenuSource bruges i tests og demo.
//
// fetchWeek(from, to) giver én række pr. dag med menu: { date: 'YYYY-MM-DD', title, description }.

export class MenuSourceError extends Error {
  constructor(message, cause) {
    super(message);
    this.name = 'MenuSourceError';
    this.cause = cause;
  }
}

/* eslint-disable no-unused-vars */
export class MenuSource {
  /** Navn, der gemmes på menuen, så man kan se, hvor den kom fra. */
  get name() {
    return 'unknown';
  }

  /** @returns {Promise<{date: string, title: string, description: string}[]>} */
  async fetchWeek(from, to) {
    throw new Error('not implemented');
  }
}
