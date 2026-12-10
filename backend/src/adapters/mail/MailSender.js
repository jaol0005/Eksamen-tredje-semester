// Interfacet for afsendelse af mails (FR-005a, C8, R7). Adapterne er SmtpMailSender (Mailpit i
// Docker Compose) og InMemoryMailSender (kun tests). Indholdet logges aldrig, fordi mails kan
// indeholde engangslinks.

/**
 * @typedef {{ to: string, subject: string, text: string }} Mail
 * @typedef {{ send(mail: Mail): Promise<void> }} MailSender
 */

export {};
