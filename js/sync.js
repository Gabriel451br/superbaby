/* Sincronização com o Supabase (projeto Claude_Projects).
 * Login compartilhado: nome do bebê + senha. Os dados continuam salvos no aparelho (funciona offline)
 * e cada registro alterado é enviado/recebido separadamente — assim pai e mãe podem editar ao mesmo tempo.
 */
const Sync = (() => {
  const URL = 'https://aaeznbaskwjpkrdisyxr.supabase.co';
  const KEY = 'sb_publishable_iNqEoAj5kCZye0HGzdMykQ_Vf43ctDz';
  const SESSION_KEY = 'superbaby.session';

  let getState = null, setState = null, onStatus = () => {};
  let meta = { lastPull: null, synced: {} };
  let photos = {};
  let running = null, again = false, timer = null;
  const status = { state: 'idle', at: null, msg: '' };

  function session() {
    try { return JSON.parse(localStorage.getItem(SESSION_KEY) || 'null'); } catch (e) { return null; }
  }
  function setSession(s) {
    try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch (e) {}
  }
  function setStatus(state, msg = '') {
    status.state = state; status.msg = msg;
    if (state === 'ok') status.at = new Date();
    onStatus(status);
  }

  async function rpc(fn, args) {
    let r;
    try {
      r = await fetch(`${URL}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(args),
      });
    } catch (e) {
      const err = new Error('Sem conexão com a internet'); err.offline = true; throw err;
    }
    const text = await r.text();
    let body = null; try { body = text ? JSON.parse(text) : null; } catch (e) { body = text; }
    if (!r.ok) {
      const msg = (body && body.message) || `Erro ${r.status}`;
      const err = new Error(msg);
      if (/Sessão expirada/.test(msg)) err.expired = true;
      throw err;
    }
    return body;
  }

  /* ---------- conversão estado <-> registros ---------- */
  function hash(str) { // cyrb53
    let h1 = 0xdeadbeef, h2 = 0x41c6ce57;
    for (let i = 0; i < str.length; i++) {
      const ch = str.charCodeAt(i);
      h1 = Math.imul(h1 ^ ch, 2654435761); h2 = Math.imul(h2 ^ ch, 1597334677);
    }
    h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
    h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
    return (h2 >>> 0).toString(16).padStart(8, '0') + (h1 >>> 0).toString(16).padStart(8, '0');
  }
  const LIST_KINDS = { growth: 'growth', customVaccine: 'customVaccines', exam: 'exams', reminder: 'reminders' };

  function flatten(S) {
    const out = {};
    const ref = (p) => {
      if (p && p.startsWith('data:')) { const h = hash(p); photos[h] = p; return 'ph:' + h; }
      return p || '';
    };
    const put = (kind, id, data) => { out[`${kind}|${id}`] = { kind, id: String(id), data }; };
    put('child', 'main', { ...S.child, photo: ref(S.child.photo) });
    for (const [kind, field] of Object.entries(LIST_KINDS)) {
      for (const r of S[field] || []) {
        const d = { ...r };
        if ('photo' in d) d.photo = ref(d.photo);
        if (kind === 'reminder') delete d.notified; // cada aparelho avisa por conta própria
        put(kind, r.id, d);
      }
    }
    for (const [id, d] of Object.entries(S.vaccines || {})) put('vaccine', id, d);
    for (const [id, date] of Object.entries(S.milestones || {})) put('milestone', id, { date });
    for (const [id, keys] of Object.entries(S.activityLog || {})) if (keys && keys.length) put('activity', id, { keys });
    return out;
  }

  function unflatten(map, current) {
    const deref = (p) => (p && p.startsWith('ph:') ? photos[p.slice(3)] || '' : p || '');
    const part = { child: Store.empty().child, growth: [], customVaccines: [], exams: [], reminders: [], vaccines: {}, milestones: {}, activityLog: {} };
    const notified = {};
    for (const r of (current && current.reminders) || []) notified[r.id] = r.notified;
    for (const { kind, id, data } of Object.values(map)) {
      if (!data) continue;
      if (kind === 'child') part.child = Object.assign(Store.empty().child, data, { photo: deref(data.photo) });
      else if (LIST_KINDS[kind]) {
        const r = { ...data, id };
        if ('photo' in r) r.photo = deref(r.photo);
        if (kind === 'reminder') r.notified = !!notified[id] && current.reminders.find((x) => x.id === id)?.at === r.at;
        part[LIST_KINDS[kind]].push(r);
      }
      else if (kind === 'vaccine') part.vaccines[id] = data;
      else if (kind === 'milestone') part.milestones[id] = data.date;
      else if (kind === 'activity') part.activityLog[id] = data.keys || [];
    }
    return part;
  }

  /* ---------- ciclo de sincronização ---------- */
  async function loadMeta() {
    meta = (await Store.get('sync')) || { lastPull: null, synced: {} };
    photos = (await Store.get('photos')) || {};
  }
  const saveMeta = () => Promise.all([Store.set('sync', meta), Store.set('photos', photos)]);

  async function uploadPhotos(token, items) {
    const refs = new Set();
    for (const it of items) { const m = JSON.stringify(it.data || {}).match(/"ph:([0-9a-f]{16})"/g); if (m) m.forEach((x) => refs.add(x.slice(4, -1))); }
    const want = [...refs].filter((h) => photos[h]);
    if (!want.length) return;
    const missing = await rpc('superbaby_photo_missing', { p_token: token, p_hashes: want });
    for (const h of missing || []) await rpc('superbaby_photo_put', { p_token: token, p_hash: h, p_data: photos[h] });
  }

  async function downloadPhotos(token, map) {
    const need = new Set();
    for (const it of Object.values(map)) {
      const m = JSON.stringify(it.data || {}).match(/"ph:([0-9a-f]{16})"/g);
      if (m) m.forEach((x) => { const h = x.slice(4, -1); if (!photos[h]) need.add(h); });
    }
    const list = [...need];
    for (let i = 0; i < list.length; i += 8) {
      const got = await rpc('superbaby_photo_get', { p_token: token, p_hashes: list.slice(i, i + 8) });
      Object.assign(photos, got || {});
    }
  }

  async function cycle() {
    const s = session(); if (!s) return;
    setStatus('syncing');
    const S = getState();
    const local = flatten(S);

    // 1. envia o que mudou neste aparelho
    const changes = [];
    for (const [k, it] of Object.entries(local)) {
      const j = JSON.stringify(it.data);
      if (meta.synced[k] !== j) changes.push({ ...it, j });
    }
    for (const k of Object.keys(meta.synced)) {
      if (!local[k]) { const [kind, ...rest] = k.split('|'); changes.push({ kind, id: rest.join('|'), data: null, deleted: true, j: null }); }
    }
    if (changes.length) {
      await uploadPhotos(s.token, changes);
      for (let i = 0; i < changes.length; i += 400) {
        const batch = changes.slice(i, i + 400);
        await rpc('superbaby_push', { p_token: s.token, p_items: batch.map(({ kind, id, data, deleted }) => ({ kind, id, data, deleted: !!deleted })) });
        for (const c of batch) { const k = `${c.kind}|${c.id}`; if (c.deleted) delete meta.synced[k]; else meta.synced[k] = c.j; }
      }
    }

    // 2. recebe o que mudou nos outros aparelhos
    const since = meta.lastPull ? new Date(new Date(meta.lastPull).getTime() - 10000).toISOString() : null;
    const res = await rpc('superbaby_pull', { p_token: s.token, p_since: since });
    if (res.name && res.name !== s.name) setSession({ ...s, name: res.name });
    const cur = getState();
    const map = flatten(cur);
    let touched = false;
    let pending = false;
    for (const it of res.items || []) {
      const k = `${it.kind}|${it.id}`;
      const localJ = map[k] ? JSON.stringify(map[k].data) : undefined;
      if (localJ !== meta.synced[k]) { pending = true; continue; } // edição local ainda não enviada: ela vence
      if (it.deleted) {
        if (map[k]) { delete map[k]; touched = true; }
        delete meta.synced[k];
      } else {
        const j = JSON.stringify(it.data);
        if (!map[k] || JSON.stringify(map[k].data) !== j) touched = true;
        map[k] = { kind: it.kind, id: it.id, data: it.data };
        meta.synced[k] = j;
      }
    }
    meta.lastPull = res.now;
    if (touched) {
      await downloadPhotos(s.token, map);
      await setState(unflatten(map, cur));
    }
    await saveMeta();
    setStatus('ok');
    if (pending) schedule(500);
  }

  async function run() {
    if (!session()) return;
    if (running) { again = true; return running; }
    running = (async () => {
      try { await cycle(); }
      catch (e) {
        if (e.expired) { setSession(null); setStatus('expired', e.message); }
        else setStatus(e.offline ? 'offline' : 'error', e.message);
      }
    })();
    await running; running = null;
    if (again) { again = false; return run(); }
  }

  function schedule(ms = 1500) {
    if (!session()) return;
    clearTimeout(timer); timer = setTimeout(run, ms);
  }

  /* ---------- conta ---------- */
  async function signup(name, password) {
    const r = await rpc('superbaby_signup', { p_name: name, p_password: password });
    setSession({ token: r.token, name: r.name });
    meta = { lastPull: null, synced: {} }; await saveMeta();
    await run();
    return r;
  }

  // Entrar numa conta existente: os dados da conta substituem os deste aparelho
  async function login(name, password) {
    const r = await rpc('superbaby_login', { p_name: name, p_password: password });
    setSession({ token: r.token, name: r.name });
    meta = { lastPull: null, synced: {} };
    const res = await rpc('superbaby_pull', { p_token: r.token, p_since: null });
    const items = (res.items || []).filter((x) => !x.deleted);
    if (items.length) {
      const map = {};
      for (const it of items) { const k = `${it.kind}|${it.id}`; map[k] = it; meta.synced[k] = JSON.stringify(it.data); }
      await downloadPhotos(r.token, map);
      await setState(unflatten(map, getState()));
      meta.lastPull = res.now;
    }
    await saveMeta();
    await run(); // conta vazia: envia os dados deste aparelho
    return { ...r, hadData: items.length > 0 };
  }

  async function logout() {
    const s = session();
    setSession(null);
    meta = { lastPull: null, synced: {} }; await saveMeta();
    setStatus('idle');
    if (s) { try { await rpc('superbaby_logout', { p_token: s.token }); } catch (e) {} }
  }

  async function changePassword(oldPw, newPw) {
    const s = session(); if (!s) throw new Error('Entre na conta primeiro');
    await rpc('superbaby_change_password', { p_token: s.token, p_old: oldPw, p_new: newPw });
  }

  async function init(opts) {
    getState = opts.getState; setState = opts.setState; onStatus = opts.onStatus || onStatus;
    await loadMeta();
    if (session()) run();
    setInterval(() => { if (!document.hidden) run(); }, 20000);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    addEventListener('online', () => run());
  }

  return { init, session, signup, login, logout, changePassword, run, schedule, status };
})();
