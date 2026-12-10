// Sender mails via SMTP med nodemailer (Mailpit i Docker Compose, R7).
import nodemailer from 'nodemailer';

/** @implements {import('./MailSender.js').MailSender} */
export class SmtpMailSender {
  /** @param {{ config: { SMTP_HOST: string, SMTP_PORT: number, MAIL_FROM: string } }} deps */
  constructor({ config }) {
    this.from = config.MAIL_FROM;
    this.transport = nodemailer.createTransport({
      host: config.SMTP_HOST,
      port: config.SMTP_PORT,
      secure: false,
      // Mailpit kræver hverken login eller TLS i udviklingsmiljøet.
      ignoreTLS: true,
      connectionTimeout: 5_000,
      greetingTimeout: 5_000,
      socketTimeout: 10_000,
    });
  }

  /** @param {import('./MailSender.js').Mail} mail */
  async send({ to, subject, text }) {
    await this.transport.sendMail({ from: this.from, to, subject, text });
  }
}
