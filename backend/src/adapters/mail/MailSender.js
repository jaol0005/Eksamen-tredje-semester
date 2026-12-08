// Afsendelse af mail via SMTP (Mailpit i udvikling og demo). Interfacet gør det let at skifte
// til en anden udbyder og at bruge en test-afsender i de automatiske tests (C8).
import nodemailer from 'nodemailer';

export class SmtpMailSender {
  constructor({ smtpUrl, from }) {
    this.transport = nodemailer.createTransport(smtpUrl);
    this.from = from;
  }

  async send({ to, subject, text }) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
  }
}

export class MemoryMailSender {
  constructor() {
    this.sent = [];
  }

  async send(mail) {
    this.sent.push(mail);
  }

  last() {
    return this.sent.at(-1);
  }
}
