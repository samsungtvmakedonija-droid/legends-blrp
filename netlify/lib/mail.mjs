// ==========================================================
//  Slanje emailova preko Gmaila (SMTP + Google "App Password")
//  Netlify varijable: GMAIL_USER, GMAIL_APP_PASSWORD
// ==========================================================
import nodemailer from 'nodemailer';

export function createMailer(env) {
  const user = String(env.GMAIL_USER || '').trim();
  const pass = String(env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, ''); // Google ga prikaže sa razmacima
  if (!user || !pass) return null;
  const tr = nodemailer.createTransport({
    host: 'smtp.gmail.com', port: 465, secure: true, auth: { user, pass },
    connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000,
  });
  const fromName = env.MAIL_FROM_NAME || 'Balkan Legends Roleplay';
  return async function sendMail({ to, subject, html, text }) {
    await tr.sendMail({ from: { name: fromName, address: user }, to, subject, html, text });
  };
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

// jednostavan, tamni email šablon (radi u Gmail, Outlook, telefon)
export function emailTemplate({ site, title, intro, button, link, outro }) {
  const html = `<!DOCTYPE html><html lang="bs"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(title)}</title></head>
<body style="margin:0;padding:0;background:#02050d;font-family:Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#e8f0ff">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#02050d;padding:28px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#071226;border:1px solid #16305a;border-radius:16px">
<tr><td align="center" style="padding:28px 28px 8px"><img src="${esc(site)}/logo.png" width="96" alt="Balkan Legends" style="display:block;border:0;width:96px;height:auto"></td></tr>
<tr><td style="padding:8px 32px 0"><h1 style="margin:0 0 12px;font-size:22px;line-height:1.3;color:#ffffff;text-align:center">${esc(title)}</h1>
<p style="margin:0 0 22px;font-size:15px;line-height:1.6;color:#b8c7e6;text-align:center">${esc(intro)}</p></td></tr>
<tr><td align="center" style="padding:0 32px 22px"><a href="${esc(link)}" style="display:inline-block;background:#1e90ff;color:#ffffff;text-decoration:none;font-weight:700;font-size:15px;padding:14px 28px;border-radius:10px">${esc(button)}</a></td></tr>
<tr><td style="padding:0 32px 8px"><p style="margin:0;font-size:12px;line-height:1.6;color:#7f93b8;text-align:center">Ako dugme ne radi, kopiraj ovaj link u browser:<br><a href="${esc(link)}" style="color:#4aa8ff;word-break:break-all">${esc(link)}</a></p></td></tr>
<tr><td style="padding:16px 32px 28px"><p style="margin:0;font-size:12px;line-height:1.6;color:#7f93b8;text-align:center">${esc(outro)}</p></td></tr>
</table>
<p style="margin:16px 0 0;font-size:11px;color:#55688f">Balkan Legends Roleplay · <a href="${esc(site)}" style="color:#55688f">${esc(site.replace(/^https?:\/\//, ''))}</a></p>
</td></tr></table></body></html>`;
  const text = `${title}\n\n${intro}\n\n${button}: ${link}\n\n${outro}\n\nBalkan Legends Roleplay · ${site}`;
  return { html, text };
}
