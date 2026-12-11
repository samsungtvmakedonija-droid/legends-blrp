// ==========================================================
//  Balkan Legends - zajednica:
//   - rolovi (npr. "Treba ispitati") koje staff dodjeljuje članovima
//   - lista članova (svi registrovani igrači) - vidi samo staff s pravom i osnivač
//   - tiketi kao na Discordu (igrač <-> osnivač / vođa staffa)
// ==========================================================

const DEFAULT_ROLES = [
  { id: 1, name: 'Treba ispitati', color: '#f5b942', sort: 10 },
  { id: 2, name: 'Ispitan', color: '#34d399', sort: 20 },
  { id: 3, name: 'Član', color: '#4aa8ff', sort: 30 },
];
const COLOR_RE = /^#[0-9a-f]{6}$/i;
const MAX_MSGS = 600;
const MAX_OPEN_TICKETS = 3;

export function createCommunity(h) {
  const { store, get, set, update, now, clip, bool, int, nextId, fail, need, log, sortBy, json, readJson, session, buildActor, keyOf, avatarUrl, imgPath } = h;
  const has = (a, p) => a.founder || a.perms.includes(p);

  // ---------------- rolovi ----------------
  async function getRoles() {
    let r = await get('roles', null);
    if (!r) { r = DEFAULT_ROLES.map((x) => ({ ...x })); await set('roles', r); }
    return r;
  }

  // ---------------- članovi (indeks svih naloga) ----------------
  // svaki nalog se upiše pri registraciji/prijavi; stari nalozi se jednom pokupe iz baze
  async function touchMember(email, name) {
    email = String(email || '').toLowerCase();
    if (!email) return;
    await update('members', [], (l) => {
      const m = l.find((x) => x.email === email);
      if (m) { m.last = now(); if (name && !m.name) m.name = clip(name, 60); }
      else l.push({ email, name: clip(name, 60) || email.split('@')[0], created: now(), last: now(), roles: [] });
    });
  }
  async function getMembers() {
    let l = await get('members', []);
    if (!(await get('membersIndexed', false))) {
      const { blobs } = await store.list({ prefix: 'acct-' });
      const found = [];
      for (const b of blobs) { const ac = await store.get(b.key, { type: 'json' }); if (ac && ac.email) found.push(ac); }
      await update('members', [], (cur) => {
        for (const ac of found) if (!cur.some((x) => x.email === ac.email)) cur.push({ email: ac.email, name: ac.name || '', created: ac.created || now(), last: ac.created || now(), roles: [] });
      });
      await set('membersIndexed', true);
      l = await get('members', []);
    }
    return l;
  }
  async function memberRoles(email) {
    const m = (await get('members', [])).find((x) => x.email === String(email || '').toLowerCase());
    return m ? m.roles || [] : [];
  }

  // ---------------- tiketi ----------------
  const tkKey = (id) => 'tk/' + id;
  const getIndex = () => get('tickets', []);
  async function getTicket(id) { return get(tkKey(int(id)), null); }
  const canStaff = (a) => has(a, 'tickets');
  function canSee(t, s, a) { return t && (t.owner === s.email || canStaff(a)); }

  async function createTicket({ owner, ownerName, subject, text, by, staffMsg, appId }) {
    const tk = await update('tickets', [], (l) => {
      const id = nextId(l);
      const seq = text ? 1 : 0;
      const e = { id, subject: clip(subject, 120), owner, ownerName: clip(ownerName, 60), status: 'open', app_id: appId || null, created: now(), updated: now(), last_by: staffMsg ? 'staff' : 'owner', seq, read_owner_seq: staffMsg ? 0 : seq, read_staff_seq: staffMsg ? seq : 0 };
      l.unshift(e); l.splice(5000);
      return e;
    });
    const msgs = text ? [{ id: 1, email: by.email, name: by.name, staff: !!staffMsg, system: !!by.system, text: clip(text, 2000), t: now() }] : [];
    await set(tkKey(tk.id), { id: tk.id, messages: msgs });
    return tk;
  }
  async function addMessage(id, s, a, text, system, image) {
    text = clip(text, 2000);
    image = imgPath(image);
    if (!text && !image) fail(400, 'Napiši poruku ili dodaj sliku.');
    const idx = (await getIndex()).find((x) => x.id === id);
    if (!idx) fail(404, 'Tiket ne postoji.');
    if (!canSee(idx, s, a)) fail(403, 'Nemaš pristup ovom tiketu.');
    if (idx.status !== 'open') fail(400, 'Tiket je zatvoren.');
    const staffSide = idx.owner !== s.email; // osnivač u svom tiketu piše kao vlasnik
    const msg = await update(tkKey(id), { id, messages: [] }, (t) => {
      const last = t.messages[t.messages.length - 1];
      if (last && last.email === s.email && now() - last.t < 1 && !system) fail(429, 'Polako, sačekaj sekundu.');
      const m = { id: (last ? last.id : 0) + 1, email: s.email, name: a.name || s.name, staff: staffSide, system: !!system, text, image, t: now() };
      t.messages.push(m); if (t.messages.length > MAX_MSGS) t.messages.splice(0, t.messages.length - MAX_MSGS);
      return m;
    });
    await update('tickets', [], (l) => {
      const e = l.find((x) => x.id === id);
      if (e) {
        e.updated = now(); e.last_by = staffSide ? 'staff' : 'owner'; e.seq = (e.seq || 0) + 1;
        if (staffSide) e.read_staff_seq = e.seq; else e.read_owner_seq = e.seq;
      }
    });
    return msg;
  }
  async function markRead(id, side) {
    await update('tickets', [], (l) => { const e = l.find((x) => x.id === id); if (e) e[side === 'staff' ? 'read_staff_seq' : 'read_owner_seq'] = e.seq || 0; });
  }
  // nepročitano = druga strana je napisala nešto što ja još nisam otvorio
  const unreadFor = (e, side) => (side === 'staff'
    ? e.last_by === 'owner' && (e.seq || 0) > (e.read_staff_seq || 0)
    : e.last_by === 'staff' && (e.seq || 0) > (e.read_owner_seq || 0));
  const pubIdx = (e, side) => ({ id: e.id, subject: e.subject, owner: e.owner, ownerName: e.ownerName, status: e.status, created: e.created, updated: e.updated, app_id: e.app_id, unread: unreadFor(e, side) });

  // poziva se kad staff prihvati prijavu
  async function onAppAccepted(app, a, note) {
    const what = app.type === 'staff' ? 'staff' : app.org_name;
    const txt = 'Čestitamo, tvoja prijava #' + app.id + ' za ' + what + ' je prihvaćena!' + (note ? '\n\nNapomena: ' + note : '') +
      '\n\nOvdje se dopisuješ sa osnivačem i vođom staffa oko daljih koraka.';
    return createTicket({ owner: app.email, ownerName: app.name, subject: 'Prijava #' + app.id + ' prihvaćena – ' + what, text: txt, by: { email: a.email, name: a.name }, staffMsg: true, appId: app.id });
  }

  // ==========================================================
  //  ADMIN AKCIJE
  // ==========================================================
  const admin = {
    // --- rolovi ---
    async 'roles.list'(a) { need(a, 'members'); return { roles: (await getRoles()).slice().sort(sortBy) }; },
    async 'roles.save'(a, d) {
      need(a, 'members');
      const name = clip(d.name, 30);
      if (!name) fail(400, 'Upiši naziv rola.');
      const color = COLOR_RE.test(d.color || '') ? d.color : '#4aa8ff';
      const id = await update('roles', DEFAULT_ROLES, (r) => {
        let x = d.id ? r.find((y) => y.id === int(d.id)) : null;
        if (d.id && !x) fail(404, 'Rol ne postoji.');
        if (!x) { x = { id: nextId(r) }; r.push(x); }
        Object.assign(x, { name, color, sort: int(d.sort, 100) });
        return x.id;
      });
      await log(a, 'roles.save', name);
      return { id };
    },
    async 'roles.delete'(a, d) {
      need(a, 'members');
      const id = int(d.id);
      await update('roles', DEFAULT_ROLES, (r) => { const i = r.findIndex((y) => y.id === id); if (i > -1) r.splice(i, 1); });
      await update('members', [], (l) => { for (const m of l) m.roles = (m.roles || []).filter((x) => x !== id); });
      await log(a, 'roles.delete', '#' + id);
      return { ok: true };
    },

    // --- članovi ---
    async 'members.list'(a, d) {
      need(a, 'members');
      const q = clip(d.q, 60).toLowerCase(), role = int(d.role, 0);
      let l = (await getMembers()).slice().sort((x, y) => (y.created || 0) - (x.created || 0));
      if (q) l = l.filter((m) => (m.name || '').toLowerCase().includes(q) || m.email.includes(q));
      if (role) l = l.filter((m) => (m.roles || []).includes(role));
      const total = l.length;
      l = l.slice(0, 300);
      const out = [];
      for (const m of l) out.push({ ...m, avatar: await avatarUrl(m.email) });
      return { members: out, total, roles: (await getRoles()).slice().sort(sortBy) };
    },
    async 'members.setRoles'(a, d) {
      need(a, 'members');
      const email = clip(d.email, 120).toLowerCase();
      const valid = new Set((await getRoles()).map((r) => r.id));
      const roles = [...new Set((Array.isArray(d.roles) ? d.roles : []).map((x) => int(x)).filter((x) => valid.has(x)))];
      await update('members', [], (l) => {
        const m = l.find((x) => x.email === email);
        if (!m) fail(404, 'Član ne postoji.');
        m.roles = roles;
      });
      await log(a, 'members.setRoles', email + ' [' + roles.join(',') + ']');
      return { ok: true };
    },

    // --- tiketi ---
    async 'tickets.list'(a, d) {
      need(a, 'tickets');
      let l = await getIndex();
      if (d.status === 'open' || d.status === 'closed') l = l.filter((x) => x.status === d.status);
      return { tickets: l.slice(0, 300).map((e) => pubIdx(e, 'staff')) };
    },
    async 'tickets.create'(a, d) {
      need(a, 'tickets');
      const email = clip(d.email, 120).toLowerCase();
      const m = (await getMembers()).find((x) => x.email === email);
      if (!m) fail(404, 'Član ne postoji.');
      const subject = clip(d.subject, 120) || 'Razgovor sa staffom';
      const tk = await createTicket({ owner: email, ownerName: m.name, subject, text: d.text, by: { email: a.email, name: a.name }, staffMsg: true });
      await log(a, 'tickets.create', '#' + tk.id + ' ' + email);
      return { id: tk.id };
    },
    async 'tickets.status'(a, d) {
      need(a, 'tickets');
      const id = int(d.id), st = d.status === 'closed' ? 'closed' : 'open';
      await update('tickets', [], (l) => {
        const e = l.find((x) => x.id === id); if (!e) fail(404, 'Tiket ne postoji.');
        e.status = st; e.updated = now(); e.last_by = 'staff'; e.seq = (e.seq || 0) + 1; e.read_staff_seq = e.seq;
      });
      await update(tkKey(id), { id, messages: [] }, (t) => {
        const last = t.messages[t.messages.length - 1];
        t.messages.push({ id: (last ? last.id : 0) + 1, email: a.email, name: a.name, staff: true, system: true, text: st === 'closed' ? 'Tiket je zatvorio ' + a.name + '.' : 'Tiket je ponovo otvorio ' + a.name + '.', t: now() });
      });
      await log(a, 'tickets.status', '#' + id + ' -> ' + st);
      return { ok: true };
    },
    async 'tickets.delete'(a, d) {
      if (!a.founder) fail(403, 'Samo osnivač briše tikete.');
      const id = int(d.id);
      await update('tickets', [], (l) => { const i = l.findIndex((x) => x.id === id); if (i > -1) l.splice(i, 1); });
      await store.delete(tkKey(id));
      await log(a, 'tickets.delete', '#' + id);
      return { ok: true };
    },
  };

  async function overview(a, out) {
    if (has(a, 'tickets')) out.tickets = (await getIndex()).filter((e) => e.status === 'open' && unreadFor(e, 'staff')).length;
    if (has(a, 'members')) out.members = (await get('members', [])).length;
  }

  async function profile(s) {
    const mine = (await getIndex()).filter((e) => e.owner === s.email);
    const roles = await memberRoles(s.email);
    const all = await getRoles();
    return {
      tickets: mine.slice(0, 30).map((e) => pubIdx(e, 'owner')),
      unreadTickets: mine.filter((e) => unreadFor(e, 'owner')).length,
      roles: all.filter((r) => roles.includes(r.id)).map((r) => ({ id: r.id, name: r.name, color: r.color })),
    };
  }

  // ==========================================================
  //  RUTE (tiketi za igrače i staff)
  // ==========================================================
  async function route(req, m, path) {
    if (!path.startsWith('/tickets') && !path.startsWith('/ticket/')) return null;
    const s = await session(req);
    if (!s) fail(401, 'Prijavi se.', 'auth');
    const a = await buildActor(s);

    if (m === 'GET' && path === '/tickets') {
      const mine = (await getIndex()).filter((e) => e.owner === s.email);
      return json(200, { tickets: mine.map((e) => pubIdx(e, 'owner')) });
    }
    if (m === 'POST' && path === '/tickets') {
      const d = await readJson(req);
      const subject = clip(d.subject, 120), text = clip(d.text, 2000);
      if (!subject || !text) fail(400, 'Upiši naslov i poruku.');
      if ((await getIndex()).filter((e) => e.owner === s.email && e.status === 'open').length >= MAX_OPEN_TICKETS) fail(429, 'Već imaš ' + MAX_OPEN_TICKETS + ' otvorena tiketa. Sačekaj da se riješe.');
      const tk = await createTicket({ owner: s.email, ownerName: s.name, subject, text, by: { email: s.email, name: s.name }, staffMsg: false });
      return json(201, { id: tk.id });
    }
    const mm = path.match(/^\/ticket\/(\d{1,7})(\/msg)?$/);
    if (!mm) return null;
    const id = int(mm[1]);
    const idx = (await getIndex()).find((x) => x.id === id);
    if (!idx || !canSee(idx, s, a)) fail(404, 'Tiket ne postoji.');

    if (m === 'GET' && !mm[2]) {
      const t = (await getTicket(id)) || { messages: [] };
      const since = int(new URL(req.url).searchParams.get('since'), 0);
      const side = idx.owner === s.email ? 'owner' : 'staff';
      if (unreadFor(idx, side)) await markRead(id, side);
      const msgs = t.messages.filter((x) => x.id > since);
      const avatars = {};
      for (const x of msgs) if (!(x.email in avatars)) avatars[x.email] = await avatarUrl(x.email);
      return json(200, {
        ticket: pubIdx(idx, side), canClose: canStaff(a),
        messages: msgs.map((x) => ({ id: x.id, name: x.name, staff: x.staff, system: x.system, mine: x.email === s.email, text: x.text, image: x.image || '', t: x.t, avatar: avatars[x.email] || '' })),
      });
    }
    if (m === 'POST' && mm[2]) {
      const d = await readJson(req);
      const msg = await addMessage(id, s, a, d.text, false, d.image);
      return json(201, { id: msg.id });
    }
    return null;
  }

  return { admin, overview, profile, route, touchMember, memberRoles, onAppAccepted, getRoles };
}
