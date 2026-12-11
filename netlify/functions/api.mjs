// Netlify Function: sve /api/* rute Balkan Legends sajta
import { getStore } from '@netlify/blobs';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { createApp } from '../lib/core.mjs';
import { createMailer } from '../lib/mail.mjs';

const VERSION = 'v10.4';
const GOOGLE_JWKS = createRemoteJWKSet(new URL('https://www.googleapis.com/oauth2/v3/certs'));

async function verifyGoogle(credential, clientId) {
  const { payload } = await jwtVerify(credential, GOOGLE_JWKS, {
    issuer: ['https://accounts.google.com', 'accounts.google.com'],
    audience: clientId,
  });
  return {
    email: payload.email,
    email_verified: payload.email_verified === true || payload.email_verified === 'true',
    name: payload.name,
    picture: payload.picture,
  };
}

const env = (k) => { try { return Netlify.env.get(k); } catch { return process.env[k]; } };
const errText = (e) => String((e && (e.name ? e.name + ': ' : '') + (e.message || e)) || 'nepoznata greška').slice(0, 300);
const isConsistencyErr = (e) => /consisten|uncachedEdgeURL/i.test(errText(e));

// ---------------- baza (Netlify Blobs) ----------------
// 1) "strong" čitanje (uvijek najnoviji podaci); ako ga Netlify ne podržava -> automatski "eventual"
// 2) svaka operacija se ponovi do 3 puta ako baza kratko ne odgovori
let mode = 'strong';
let stores = null;
function openStores() {
  if (!stores) {
    stores = {
      strong: getStore({ name: 'balkan-legends', consistency: 'strong' }),
      eventual: getStore({ name: 'balkan-legends' }),
    };
  }
  return stores;
}
function resilientStore() {
  const wait = (ms) => new Promise((r) => setTimeout(r, ms));
  const wrap = (method) => async (...args) => {
    let last;
    for (let i = 0; i < 4; i++) {
      const s = openStores()[mode];
      try { return await s[method](...args); }
      catch (e) {
        last = e;
        if (mode === 'strong' && isConsistencyErr(e)) { console.error('[blobs] strong nije dostupan, prelazim na eventual:', errText(e)); mode = 'eventual'; continue; }
        if (/MissingBlobsEnvironment/i.test(errText(e))) break; // pogrešno okruženje: ponavljanje ne pomaže
        await wait(120 * (i + 1) + Math.random() * 120);
      }
    }
    throw last;
  };
  return {
    get: wrap('get'), getWithMetadata: wrap('getWithMetadata'), set: wrap('set'),
    setJSON: wrap('setJSON'), delete: wrap('delete'), list: wrap('list'),
  };
}

function jsonRes(status, data) {
  return new Response(JSON.stringify(data), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' } });
}

// /api/health: provjera baze i podešavanja (bez otkrivanja tajni) – otvori u browseru kad nešto ne radi
async function health() {
  const checks = {}, store = resilientStore();
  const t0 = Date.now();
  try { await store.setJSON('health-probe', { t: Date.now() }); checks.blobsWrite = 'ok'; } catch (e) { checks.blobsWrite = 'GREŠKA: ' + errText(e); }
  try { const v = await store.get('health-probe', { type: 'json' }); checks.blobsRead = v ? 'ok' : 'GREŠKA: upisano, ali se ne može pročitati'; } catch (e) { checks.blobsRead = 'GREŠKA: ' + errText(e); }
  try { await store.list({ prefix: 'health-' }); checks.blobsList = 'ok'; } catch (e) { checks.blobsList = 'GREŠKA: ' + errText(e); }
  const ok = Object.values(checks).every((v) => v === 'ok');
  return jsonRes(ok ? 200 : 500, {
    ok, version: VERSION, blobsMode: mode, ms: Date.now() - t0, checks,
    settings: {
      FOUNDER_EMAILS: !!env('FOUNDER_EMAILS'), FOUNDER_PASSWORD: !!env('FOUNDER_PASSWORD'),
      GMAIL: !!(env('GMAIL_USER') && env('GMAIL_APP_PASSWORD')), GOOGLE_CLIENT_ID: !!env('GOOGLE_CLIENT_ID'),
      TURN: !!((env('CF_TURN_KEY_ID') && env('CF_TURN_API_TOKEN')) || env('TURN_URL')),
    },
    hint: ok ? 'Baza radi.' : 'Baza (Netlify Blobs) ne radi. Provjeri u Netlify-u: Usage/Billing (potrošen limit?) i da je sajt objavljen preko GitHub-a (ne drag & drop).',
  });
}

let app = null;

export default async (req) => {
  try {
    if (new URL(req.url).pathname.replace(/\/+$/, '') === '/api/health') return await health();
    if (!app) {
      app = createApp({
        store: resilientStore(),
        verifyGoogle,
        // emailovi preko Gmaila (potvrda naloga, nova lozinka); bez ovih varijabli sajt radi bez potvrde
        sendMail: createMailer({ GMAIL_USER: env('GMAIL_USER'), GMAIL_APP_PASSWORD: env('GMAIL_APP_PASSWORD'), MAIL_FROM_NAME: env('MAIL_FROM_NAME') }),
        env: {
          SITE_URL: env('SITE_URL'), GOOGLE_CLIENT_ID: env('GOOGLE_CLIENT_ID'), FOUNDER_EMAILS: env('FOUNDER_EMAILS'),
          SESSION_SECRET: env('SESSION_SECRET'), FOUNDER_PASSWORD: env('FOUNDER_PASSWORD'),
          CF_TURN_KEY_ID: env('CF_TURN_KEY_ID'), CF_TURN_API_TOKEN: env('CF_TURN_API_TOKEN'),
          TURN_URL: env('TURN_URL'), TURN_USER: env('TURN_USER'), TURN_PASS: env('TURN_PASS'),
        },
      });
    }
    return await app(req);
  } catch (e) {
    console.error('[api] pokretanje nije uspjelo:', e);
    app = null; // sljedeći zahtjev pokušava ponovo
    return jsonRes(500, { ok: false, error: 'Greška na serveru. Pokušaj ponovo.', detail: errText(e), version: VERSION });
  }
};

export const config = { path: '/api/*' };
