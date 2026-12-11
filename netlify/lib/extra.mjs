// ==========================================================
//  Balkan Legends - dodatni moduli:
//   - prijave za staff i organizacije (+ poziv na voice razgovor)
//   - vijesti iz grada
//   - prijedlozi YouTube videa od igrača
//   - voice sobe u browseru (WebRTC, signalizacija preko Netlify Blobs)
// ==========================================================
import crypto from 'node:crypto';

const DEFAULT_ORGS = [
  { name: 'LSPD – Policija', kind: 'Služba', desc: 'Čuvaj red i mir u gradu. Obuka, činovi i patrole.', open: true },
  { name: 'EMS – Hitna pomoć', kind: 'Služba', desc: 'Spašavaj živote. Bolnica, intervencije i obuka.', open: true },
  { name: 'Mehaničari', kind: 'Firma', desc: 'Popravke, tuning i šlep služba po cijelom gradu.', open: true },
  { name: 'Taxi', kind: 'Firma', desc: 'Prevoz građana, stalna zarada i dobra ekipa.', open: false },
];
export const CITY_CATS = ['Grad', 'Policija', 'Kriminal', 'Hitna', 'Biznis', 'Sport', 'Događaji', 'Politika'];
// pitanja u prijavama: [ključ, max dužina, obavezno]
const APP_FIELDS = {
  staff: [['char', 60, true], ['age', 3, true], ['discord', 60, true], ['active', 80, true], ['exp', 1000, false], ['why', 1500, true]],
  org: [['char', 60, true], ['age', 3, true], ['discord', 60, true], ['exp', 1000, false], ['why', 1500, true]],
};
const APP_STATUS = { pending: 1, accepted: 1, rejected: 1 };
// access: public = svi prijavljeni, staff = samo staff, invite = samo pozvani (pojedinačno ili po rolu) + staff s pravom "voice"
const DEFAULT_ROOMS = [
  { id: 1, name: 'Opšta soba', access: 'public', roles: [], invited: [], sort: 10 },
  { id: 2, name: 'Staff sala', access: 'staff', roles: [], invited: [], sort: 20 },
  { id: 3, name: 'Ispitivanje', access: 'invite', roles: [1], invited: [], sort: 30 },
];
const PEER_TTL = 45; // sekundi bez javljanja = izašao iz sobe (kratki prekid interneta ne izbacuje)

export function createExtra(h) {
  const { store, get, set, now, clip, bool, int, nextId, httpsUrl, ytId, ytTitle, fail, need, log, getVideos, sortBy, json, readJson, session, buildActor, env, update, avatarUrl, community, anyImg } = h;

  // ---------------- podaci ----------------
  const getApps = () => get('apps', []);
  const getCity = () => get('citynews', []);
  const getSugg = () => get('videoSugg', []);
  async function getAppsCfg() { return { staffOpen: true, ...(await get('appsCfg', {})) }; }
  async function getOrgs() {
    let o = await get('orgs', null);
    if (!o) { o = DEFAULT_ORGS.map((x, i) => ({ id: i + 1, sort: (i + 1) * 10, ...x })); await set('orgs', o); }
    return o;
  }
  async function getRooms() {
    let r = await get('voiceRooms', null);
    if (!r) { r = DEFAULT_ROOMS.map((x) => ({ ...x })); await set('voiceRooms', r); }
    return r;
  }
  async function cityList() {
    return (await getCity()).slice().sort((a, b) => (b.pinned ? 1 : 0) - (a.pinned ? 1 : 0) || b.id - a.id);
  }
  const has = (a, p) => a.founder || a.perms.includes(p);

  // ==========================================================
  //  ADMIN AKCIJE
  // ==========================================================
  const admin = {
    // --- prijave ---
    async 'apps.list'(a, d) {
      need(a, 'apps');
      let l = await getApps();
      if (d.type === 'staff' || d.type === 'org') l = l.filter((x) => x.type === d.type);
      if (APP_STATUS[d.status]) l = l.filter((x) => x.status === d.status);
      return { apps: l.slice(0, 300), cfg: await getAppsCfg() };
    },
    async 'apps.set'(a, d) {
      need(a, 'apps');
      if (!APP_STATUS[d.status]) fail(400, 'Nepoznat status.');
      const x = await update('apps', [], (l) => {
        const y = l.find((z) => z.id === int(d.id));
        if (!y) fail(404, 'Prijava ne postoji.');
        y.status = d.status; y.note = clip(d.note, 400); y.handled_by = a.name; y.handled_t = now();
        if (d.status !== 'pending') y.interview = false;
        const first = d.status === 'accepted' && !y.ticket_id;
        return { ...y, first };
      });
      await log(a, 'apps.set', '#' + x.id + ' ' + (x.org_name || 'staff') + ' -> ' + d.status);
      // prihvaćena prijava -> automatski tiket sa osnivačem i vođom staffa
      if (x.first) {
        const tk = await community.onAppAccepted(x, a, clip(d.note, 400));
        await update('apps', [], (l) => { const y = l.find((z) => z.id === x.id); if (y) y.ticket_id = tk.id; });
        return { ok: true, ticket: tk.id };
      }
      return { ok: true };
    },
    async 'apps.interview'(a, d) {
      need(a, 'apps');
      const x = await update('apps', [], (l) => {
        const y = l.find((z) => z.id === int(d.id));
        if (!y) fail(404, 'Prijava ne postoji.');
        y.interview = bool(d.on);
        if (y.interview) { y.interview_t = now(); y.interview_by = a.name; }
        return y;
      });
      await log(a, 'apps.interview', '#' + x.id + (x.interview ? ' pozvan na razgovor' : ' razgovor zatvoren'));
      return { ok: true, room: 'app' + x.id };
    },
    async 'apps.delete'(a, d) {
      need(a, 'apps');
      await update('apps', [], (l) => { const i = l.findIndex((y) => y.id === int(d.id)); if (i > -1) l.splice(i, 1); });
      await log(a, 'apps.delete', '#' + int(d.id));
      return { ok: true };
    },
    async 'apps.cfg'(a, d) {
      need(a, 'apps');
      await set('appsCfg', { staffOpen: bool(d.staffOpen) });
      await log(a, 'apps.cfg', 'staff prijave ' + (bool(d.staffOpen) ? 'otvorene' : 'zatvorene'));
      return { ok: true };
    },
    async 'orgs.list'(a) { need(a, 'apps'); return { orgs: (await getOrgs()).slice().sort(sortBy), cfg: await getAppsCfg() }; },
    async 'orgs.save'(a, d) {
      need(a, 'apps');
      const name = clip(d.name, 60);
      if (!name) fail(400, 'Upiši naziv organizacije.');
      const o = await getOrgs();
      let x = d.id ? o.find((y) => y.id === int(d.id)) : null;
      if (d.id && !x) fail(404, 'Organizacija ne postoji.');
      if (!x) { x = { id: nextId(o) }; o.push(x); }
      Object.assign(x, { name, kind: clip(d.kind, 30), desc: clip(d.desc, 300), open: bool(d.open), sort: int(d.sort, 100) });
      await set('orgs', o);
      await log(a, 'orgs.save', name + (x.open ? ' (otvoreno)' : ' (zatvoreno)'));
      return { id: x.id };
    },
    async 'orgs.delete'(a, d) {
      need(a, 'apps');
      await set('orgs', (await getOrgs()).filter((y) => y.id !== int(d.id)));
      await log(a, 'orgs.delete', '#' + int(d.id));
      return { ok: true };
    },

    // --- vijesti iz grada ---
    async 'citynews.list'(a) { need(a, 'citynews'); return { news: await cityList(), cats: CITY_CATS }; },
    async 'citynews.save'(a, d) {
      need(a, 'citynews');
      const title = clip(d.title, 140), body = clip(d.body, 5000);
      if (!title || !body) fail(400, 'Naslov i tekst su obavezni.');
      if (d.image && !anyImg(d.image)) fail(400, 'Slika mora biti učitana slika ili https link.');
      const n = await getCity();
      let x = d.id ? n.find((y) => y.id === int(d.id)) : null;
      if (d.id && !x) fail(404, 'Vijest ne postoji.');
      if (!x) { x = { id: nextId(n), t: now() }; n.push(x); }
      Object.assign(x, {
        title, body, image: anyImg(d.image), cat: CITY_CATS.includes(d.cat) ? d.cat : 'Grad',
        reporter: clip(d.reporter, 60) || a.name, pinned: bool(d.pinned), breaking: bool(d.breaking),
      });
      await set('citynews', n.slice(-500));
      await log(a, 'citynews.save', title);
      return { id: x.id };
    },
    async 'citynews.delete'(a, d) {
      need(a, 'citynews');
      await set('citynews', (await getCity()).filter((y) => y.id !== int(d.id)));
      await log(a, 'citynews.delete', '#' + int(d.id));
      return { ok: true };
    },

    // --- prijedlozi videa ---
    async 'videos.suggestions'(a) { need(a, 'videos'); return { list: (await getSugg()).filter((x) => x.status === 'pending') }; },
    async 'videos.approve'(a, d) {
      need(a, 'videos');
      const x = await update('videoSugg', [], (sg) => {
        const y = sg.find((z) => z.id === int(d.id));
        if (!y) fail(404, 'Prijedlog ne postoji.');
        y.status = 'approved';
        return y;
      });
      await update('videos', [], (v) => {
        if (!v.some((y) => y.yt_id === x.yt_id)) {
          v.push({ id: nextId(v), yt_id: x.yt_id, title: clip(d.title, 150) || x.title, descr: 'Poslao: ' + x.name, featured: bool(d.featured), t: now() });
        }
      });
      await log(a, 'videos.approve', x.title);
      return { ok: true };
    },
    async 'videos.reject'(a, d) {
      need(a, 'videos');
      const x = await update('videoSugg', [], (sg) => { const y = sg.find((z) => z.id === int(d.id)); if (y) y.status = 'rejected'; return y; });
      if (x) await log(a, 'videos.reject', x.title);
      return { ok: true };
    },

    // --- voice sobe ---
    async 'voice.list'(a) {
      need(a, 'voice');
      const r = (await getRooms()).slice().sort(sortBy);
      for (const x of r) { x.count = (await livePeers('r' + x.id)).length; x.roles = x.roles || []; x.invited = x.invited || []; }
      return { rooms: r, roles: await community.getRoles(), turn: hasTurn() };
    },
    async 'voice.save'(a, d) {
      need(a, 'voice');
      const name = clip(d.name, 40);
      if (!name) fail(400, 'Upiši naziv sobe.');
      const access = ['public', 'staff', 'invite'].includes(d.access) ? d.access : 'invite';
      const valid = new Set((await community.getRoles()).map((r) => r.id));
      const roles = [...new Set((Array.isArray(d.roles) ? d.roles : []).map((x) => int(x)).filter((x) => valid.has(x)))];
      const id = await update('voiceRooms', DEFAULT_ROOMS, (r) => {
        let x = d.id ? r.find((y) => y.id === int(d.id)) : null;
        if (d.id && !x) fail(404, 'Soba ne postoji.');
        if (!x) { x = { id: nextId(r), invited: [] }; r.push(x); }
        Object.assign(x, { name, access, roles, sort: int(d.sort, 100) });
        x.invited = x.invited || [];
        return x.id;
      });
      await log(a, 'voice.save', name + ' (' + access + ')');
      return { id };
    },
    // pozovi / izbaci igrača iz sobe (samo za sobe "samo pozvani")
    async 'voice.invite'(a, d) {
      need(a, 'voice');
      const email = clip(d.email, 120).toLowerCase();
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) fail(400, 'Izaberi člana.');
      const on = d.on !== false;
      const name = await update('voiceRooms', DEFAULT_ROOMS, (r) => {
        const x = r.find((y) => y.id === int(d.id));
        if (!x) fail(404, 'Soba ne postoji.');
        x.invited = (x.invited || []).filter((e) => e !== email);
        if (on) x.invited.push(email);
        return x.name;
      });
      // izbačen -> odmah prekini vezu
      if (!on) {
        const { blobs } = await store.list({ prefix: 'vp/r' + int(d.id) + '/' });
        for (const b of blobs) { const p = await store.get(b.key, { type: 'json' }); if (p && p.email === email) await store.delete(b.key); }
      }
      await log(a, on ? 'voice.invite' : 'voice.uninvite', name + ': ' + email);
      return { ok: true };
    },
    async 'voice.delete'(a, d) {
      need(a, 'voice');
      await update('voiceRooms', DEFAULT_ROOMS, (r) => { const i = r.findIndex((y) => y.id === int(d.id)); if (i > -1) r.splice(i, 1); });
      await log(a, 'voice.delete', '#' + int(d.id));
      return { ok: true };
    },
  };

  async function overview(a, out) {
    if (has(a, 'apps')) out.apps = (await getApps()).filter((x) => x.status === 'pending').length;
    if (has(a, 'videos')) out.sugg = (await getSugg()).filter((x) => x.status === 'pending').length;
    if (has(a, 'citynews')) out.city = (await getCity()).length;
  }

  async function profile(s) {
    const apps = (await getApps()).filter((x) => x.email === s.email).slice(0, 20)
      .map((x) => ({ id: x.id, type: x.type, org_name: x.org_name, status: x.status, note: x.note, interview: !!x.interview, room: 'app' + x.id, t: x.t }));
    return { apps };
  }

  // ==========================================================
  //  VOICE (WebRTC mesh; signalizacija: svaki peer i svaka poruka su zaseban blob)
  // ==========================================================
  // TURN = posrednik za zvuk kad ruter/operater ne pušta direktnu vezu (najčešći razlog za "Spajanje…").
  // 1) Cloudflare TURN (besplatno 1000 GB/mj): CF_TURN_KEY_ID + CF_TURN_API_TOKEN -> kratkotrajne lozinke
  // 2) bilo koji drugi TURN: TURN_URL + TURN_USER + TURN_PASS
  let cfCache = { t: 0, ice: null };
  const hasTurn = () => !!((env.CF_TURN_KEY_ID && env.CF_TURN_API_TOKEN) || env.TURN_URL);
  async function iceServers() {
    const list = [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }];
    if (env.CF_TURN_KEY_ID && env.CF_TURN_API_TOKEN) {
      if (!cfCache.ice || Date.now() - cfCache.t > 6 * 3600 * 1000) {
        try {
          const r = await fetch('https://rtc.live.cloudflare.com/v1/turn/keys/' + encodeURIComponent(env.CF_TURN_KEY_ID) + '/credentials/generate-ice-servers', {
            method: 'POST', signal: AbortSignal.timeout(5000),
            headers: { Authorization: 'Bearer ' + env.CF_TURN_API_TOKEN, 'Content-Type': 'application/json' },
            body: JSON.stringify({ ttl: 86400 }),
          });
          if (!r.ok) throw new Error('cf turn ' + r.status);
          const d = await r.json();
          const servers = (Array.isArray(d.iceServers) ? d.iceServers : [d.iceServers]).filter(Boolean).map((s) => ({
            ...s,
            // port 53 browseri blokiraju; bez "trickle ICE" bi samo usporio spajanje
            urls: (Array.isArray(s.urls) ? s.urls : [s.urls]).filter((u) => !/:53(\?|$)/.test(u)),
          })).filter((s) => s.urls.length);
          cfCache = { t: Date.now(), ice: servers };
        } catch (e) { console.error('turn', e && e.message); }
      }
      if (cfCache.ice) return list.concat(cfCache.ice);
    }
    if (env.TURN_URL) {
      list.push({ urls: String(env.TURN_URL).split(',').map((u) => u.trim()).filter(Boolean), username: env.TURN_USER || '', credential: env.TURN_PASS || '' });
    }
    return list;
  }
  const roomOk = (r) => /^(r|app)\d{1,7}$/.test(String(r || ''));
  const peerOk = (p) => /^[a-f0-9]{24}$/.test(String(p || ''));

  // ko smije u sobu
  async function roomInfo(room, s, a) {
    if (!roomOk(room)) fail(400, 'Nepoznata soba.');
    if (room.startsWith('app')) {
      const app = (await getApps()).find((x) => x.id === int(room.slice(3)));
      if (!app) fail(404, 'Razgovor ne postoji.');
      const staff = has(a, 'apps');
      if (!staff && !(app.email === s.email && app.interview)) fail(403, 'Nemaš pristup ovom razgovoru.');
      if (!staff && app.status !== 'pending') fail(403, 'Razgovor je završen.');
      return { key: room, name: 'Razgovor · prijava #' + app.id + ' (' + (app.org_name || 'Staff') + ')', access: 'interview' };
    }
    const r = (await getRooms()).find((x) => 'r' + x.id === room);
    if (!r) fail(404, 'Soba ne postoji.');
    if (!(await canRoom(r, s, a))) fail(403, r.access === 'staff' ? 'Ova soba je samo za staff.' : 'Nisi pozvan u ovu sobu.');
    return { key: room, name: r.name, access: r.access };
  }
  async function canRoom(r, s, a, myRoles) {
    if (r.access === 'public') return true;
    if (r.access === 'staff') return a.panel;
    // invite: osnivač / staff s pravom "voice", pozvani igrači, igrači sa nekim od rolova sobe
    if (has(a, 'voice')) return true;
    if ((r.invited || []).includes(s.email)) return true;
    const mine = myRoles || (await community.memberRoles(s.email));
    return (r.roles || []).some((x) => mine.includes(x));
  }

  async function livePeers(room) {
    const { blobs } = await store.list({ prefix: 'vp/' + room + '/' });
    const out = [];
    for (const b of blobs) {
      const p = await store.get(b.key, { type: 'json' });
      if (!p || now() - p.last > PEER_TTL) { await store.delete(b.key); continue; }
      out.push(p);
    }
    return out;
  }
  const pub = (p) => ({ id: p.id, name: p.name, muted: !!p.muted, staff: !!p.staff, sharing: !!p.sharing, avatar: p.avatar || '' });

  async function voiceCtx(req) {
    const s = await session(req);
    if (!s) fail(401, 'Prijavi se da bi ušao u voice.', 'auth');
    return { s, a: await buildActor(s) };
  }
  async function myPeer(room, peerId, s) {
    if (!peerOk(peerId)) fail(400, 'Neispravan peer.');
    const p = await store.get('vp/' + room + '/' + peerId, { type: 'json' });
    if (!p || p.email !== s.email) fail(410, 'Veza sa sobom je prekinuta. Uđi ponovo.', 'gone');
    return p;
  }

  async function voiceRoute(req, m, path) {
    if (m === 'GET' && path === '/voice/rooms') {
      const { s, a } = await voiceCtx(req);
      const rooms = [];
      const myRoles = await community.memberRoles(s.email);
      for (const r of (await getRooms()).slice().sort(sortBy)) {
        if (!(await canRoom(r, s, a, myRoles))) continue;
        rooms.push({ key: 'r' + r.id, name: r.name, access: r.access, count: (await livePeers('r' + r.id)).length });
      }
      const apps = (await getApps()).filter((x) => x.interview && x.status === 'pending' && (has(a, 'apps') || x.email === s.email));
      for (const x of apps.slice(0, 30)) {
        rooms.push({ key: 'app' + x.id, name: 'Razgovor · #' + x.id + ' ' + (x.org_name || 'Staff') + (has(a, 'apps') ? ' · ' + x.name : ''), access: 'interview', count: (await livePeers('app' + x.id)).length });
      }
      return json(200, { rooms });
    }
    if (m !== 'POST' || !path.startsWith('/voice/')) return null;
    const { s, a } = await voiceCtx(req);
    const d = await readJson(req);
    const room = String(d.room || '');

    if (path === '/voice/join') {
      const info = await roomInfo(room, s, a);
      const peers = await livePeers(room);
      if (peers.length >= 12) fail(429, 'Soba je puna (najviše 12 osoba).');
      const id = crypto.randomBytes(12).toString('hex');
      const me = { id, email: s.email, name: clip(s.name || s.email.split('@')[0], 40), staff: !!a.panel, muted: false, sharing: false, avatar: (await avatarUrl(s.email)) || s.pic || '', last: now() };
      await store.setJSON('vp/' + room + '/' + id, me);
      const ice = await iceServers();
      const relay = ice.some((s) => (Array.isArray(s.urls) ? s.urls : [s.urls]).some((u) => /^turns?:/.test(u)));
      return json(200, { peerId: id, room: info, peers: peers.map(pub), ice, relay, staff: !!a.panel });
    }
    if (path === '/voice/poll') {
      await roomInfo(room, s, a);
      const me = await myPeer(room, d.peerId, s);
      me.last = now(); me.muted = bool(d.muted); me.sharing = bool(d.sharing);
      await store.setJSON('vp/' + room + '/' + me.id, me);
      const peers = (await livePeers(room)).filter((p) => p.id !== me.id).map(pub);
      const { blobs } = await store.list({ prefix: 'vs/' + room + '/' + me.id + '/' });
      const signals = [];
      for (const b of blobs.sort((x, y) => (x.key < y.key ? -1 : 1))) {
        const sg = await store.get(b.key, { type: 'json' });
        await store.delete(b.key);
        if (sg && now() - sg.t < 60) signals.push({ from: sg.from, data: sg.data });
      }
      return json(200, { peers, signals });
    }
    if (path === '/voice/signal') {
      await roomInfo(room, s, a);
      const me = await myPeer(room, d.peerId, s);
      if (!peerOk(d.to)) fail(400, 'Neispravan primalac.');
      const data = d.data;
      if (!data || typeof data !== 'object' || !['offer', 'answer', 'bye'].includes(data.type)) fail(400, 'Neispravna poruka.');
      if (JSON.stringify(data).length > 60000) fail(413, 'Poruka je prevelika.');
      const key = 'vs/' + room + '/' + d.to + '/' + Date.now().toString(36).padStart(10, '0') + '-' + crypto.randomBytes(4).toString('hex');
      // SDP se ne smije "trimovati": mora završiti sa \r\n
      await store.setJSON(key, { from: me.id, data: { type: data.type, sdp: String(data.sdp || '').slice(0, 58000) }, t: now() });
      return json(200, { ok: true });
    }
    if (path === '/voice/leave') {
      if (roomOk(room) && peerOk(d.peerId)) {
        const p = await store.get('vp/' + room + '/' + d.peerId, { type: 'json' });
        if (p && p.email === s.email) await store.delete('vp/' + room + '/' + d.peerId);
      }
      return json(200, { ok: true });
    }
    return null;
  }

  // ==========================================================
  //  JAVNE RUTE
  // ==========================================================
  async function route(req, m, path) {
    if (path.startsWith('/voice/')) return voiceRoute(req, m, path);

    if (m === 'GET' && path === '/citynews') return json(200, { news: (await cityList()).slice(0, 30) });
    if (m === 'GET' && path === '/orgs') {
      const cfg = await getAppsCfg();
      const orgs = (await getOrgs()).slice().sort(sortBy).map((o) => ({ id: o.id, name: o.name, kind: o.kind, desc: o.desc, open: !!o.open }));
      return json(200, { staffOpen: !!cfg.staffOpen, orgs });
    }

    if (m === 'POST' && path === '/apply') {
      const s = await session(req);
      if (!s) fail(401, 'Prijavi se da bi poslao prijavu.', 'auth');
      const d = await readJson(req);
      const type = d.type === 'staff' ? 'staff' : d.type === 'org' ? 'org' : null;
      if (!type) fail(400, 'Nepoznata vrsta prijave.');
      let org = null;
      if (type === 'staff') {
        if (!(await getAppsCfg()).staffOpen) fail(403, 'Staff prijave su trenutno zatvorene.');
      } else {
        org = (await getOrgs()).find((o) => o.id === int(d.orgId));
        if (!org) fail(404, 'Organizacija ne postoji.');
        if (!org.open) fail(403, 'Prijave za ' + org.name + ' su trenutno zatvorene.');
      }
      const ans = {}, inp = d.answers && typeof d.answers === 'object' ? d.answers : {};
      for (const [k, max, required] of APP_FIELDS[type]) {
        const v = clip(inp[k], max);
        if (required && !v) fail(400, 'Popuni sva obavezna polja.');
        ans[k] = v;
      }
      const age = int(ans.age, 0);
      if (age < 10 || age > 99) fail(400, 'Upiši ispravne godine.');
      if (ans.why.length < 30) fail(400, 'Napiši malo više o tome zašto se prijavljuješ (bar 30 znakova).');
      const x = await update('apps', [], (l) => {
        const dup = l.some((y) => y.email === s.email && y.type === type && y.status === 'pending' && (type === 'staff' || y.org_id === org.id));
        if (dup) fail(429, 'Već imaš prijavu na čekanju' + (org ? ' za ' + org.name : ' za staff') + '. Sačekaj odgovor.');
        const n = {
          id: nextId(l), type, org_id: org ? org.id : null, org_name: org ? org.name : '', email: s.email, name: s.name,
          answers: ans, status: 'pending', note: '', handled_by: '', interview: false, t: now(),
        };
        l.unshift(n); l.splice(3000);
        return n;
      });
      return json(201, { success: true, id: x.id });
    }

    if (m === 'POST' && path === '/suggest-video') {
      const s = await session(req);
      if (!s) fail(401, 'Prijavi se da bi predložio video.', 'auth');
      const d = await readJson(req);
      const id = ytId(d.url);
      if (!id) fail(400, 'YouTube link nije prepoznat.');
      if ((await getVideos()).some((v) => v.yt_id === id)) fail(400, 'Taj video je već na sajtu.');
      const title = (await ytTitle(id)) || 'YouTube video';
      await update('videoSugg', [], (sg) => {
        if (sg.some((x) => x.yt_id === id && x.status === 'pending')) fail(400, 'Taj video je već predložen.');
        if (sg.filter((x) => x.email === s.email && x.status === 'pending').length >= 3) fail(429, 'Već imaš 3 prijedloga na čekanju.');
        sg.unshift({ id: nextId(sg), yt_id: id, title, note: clip(d.note, 300), email: s.email, name: s.name, status: 'pending', t: now() });
        sg.splice(500);
      });
      return json(201, { success: true, title });
    }
    return null;
  }

  return { admin, overview, profile, route };
}
