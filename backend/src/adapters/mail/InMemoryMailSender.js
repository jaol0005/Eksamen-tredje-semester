// Mail-adapter til tests: gemmer mailene i `sent` i stedet for at sende dem.

/** @implements {import('./MailSender.js').MailSender} */
export class InMemoryMailSender {
  constructor() {
    /** @type {import('./MailSender.js').Mail[]} */
    this.sent = [];
  }

  /** @param {import('./MailSender.js').Mail} mail */
  async send(mail) {
    this.sent.push({ ...mail });
  }
}
