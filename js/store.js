/* Armazenamento local: tudo fica no próprio aparelho (IndexedDB, com localStorage como reserva). */
const Store = (() => {
  const DB = 'superbaby', OS = 'kv', KEY = 'state';
  let db = null;

  const empty = () => ({
    version: 1,
    child: { name: '', birth: '', sex: 'F', photo: '', birthWeight: '', birthHeight: '' },
    growth: [],          // {id, date, weight, height, head, note, photo}
    vaccines: {},        // id -> {date, place, lot, note}
    customVaccines: [],  // {id, name, dose, due, prevents}
    exams: [],           // {id, name, date, status:'feito'|'agendado', result, note, photo, sugId}
    reminders: [],       // {id, title, at, note, done, notified}
    milestones: {},      // 'fase:indice' -> data
    activityLog: {},     // 'AAAA-MM-DD' -> ['fase:indice']
    settings: { notify: false, lastAutoNotify: '' },
  });

  function open() {
    return new Promise((res) => {
      try {
        const r = indexedDB.open(DB, 1);
        r.onupgradeneeded = () => r.result.createObjectStore(OS);
        r.onsuccess = () => { db = r.result; res(); };
        r.onerror = () => res();
      } catch (e) { res(); }
    });
  }

  function idbGet(key = KEY) {
    return new Promise((res) => {
      if (!db) return res(null);
      try {
        const q = db.transaction(OS).objectStore(OS).get(key);
        q.onsuccess = () => res(q.result || null);
        q.onerror = () => res(null);
      } catch (e) { res(null); }
    });
  }

  function idbSet(v, key = KEY) {
    return new Promise((res) => {
      if (!db) return res(false);
      try {
        const tx = db.transaction(OS, 'readwrite');
        tx.objectStore(OS).put(v, key);
        tx.oncomplete = () => res(true);
        tx.onerror = () => res(false);
      } catch (e) { res(false); }
    });
  }

  function merge(s) {
    const base = empty();
    if (!s || typeof s !== 'object') return base;
    for (const k of Object.keys(base)) if (s[k] !== undefined) base[k] = s[k];
    base.child = Object.assign(empty().child, s.child || {});
    base.settings = Object.assign(empty().settings, s.settings || {});
    return base;
  }

  async function load() {
    await open();
    let s = await idbGet();
    if (!s) {
      try { s = JSON.parse(localStorage.getItem('superbaby.v1') || 'null'); } catch (e) { s = null; }
    }
    try { navigator.storage && navigator.storage.persist && navigator.storage.persist(); } catch (e) {}
    return merge(s);
  }

  async function save(state) {
    const ok = await idbSet(state);
    if (!ok) {
      try { localStorage.setItem('superbaby.v1', JSON.stringify(state)); return true; }
      catch (e) { return false; }
    }
    return true;
  }

  // Valores auxiliares (sincronização, cache de fotos)
  async function get(key) {
    const v = await idbGet(key);
    if (v != null) return v;
    try { return JSON.parse(localStorage.getItem('superbaby.' + key) || 'null'); } catch (e) { return null; }
  }
  async function set(key, v) {
    if (await idbSet(v, key)) return true;
    try { localStorage.setItem('superbaby.' + key, JSON.stringify(v)); return true; } catch (e) { return false; }
  }

  return { load, save, empty, merge, get, set };
})();
