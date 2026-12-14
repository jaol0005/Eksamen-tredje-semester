import nodemailer from 'nodemailer';
import { config } from '../../config.js';

export async function sendGuestTypeVerification({ to, token, baseUrl = config.PUBLIC_WEB_URL }) {
  if (!config.SMTP_URL) throw Object.assign(new Error('Mail er ikke konfigureret.'), { status: 503, code: 'MAIL_UNAVAILABLE' });
  const link = new URL(`/verify-email?token=${encodeURIComponent(token)}`, baseUrl).toString();
  const transport = nodemailer.createTransport(config.SMTP_URL);
  try {
    await transport.sendMail({
      from: 'Madkastellet Kantine <no-reply@madkastellet.local>', to,
      subject: 'Bekræft din interne gæstetype',
      text: `Bekræft din arbejds-e-mail inden for 24 timer: ${link}`,
      html: `<p>Bekræft din arbejds-e-mail inden for 24 timer:</p><p><a href="${link}">Bekræft intern gæstetype</a></p>`,
    });
  } finally { transport.close(); }
}
