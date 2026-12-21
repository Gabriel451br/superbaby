/* SuperBaby — app principal */
{
  let S = null;          // estado salvo
  const ui = { tab: 'inicio', growthMetric: 'weight', saudeSeg: 'vacinas', phase: null, auth: 'login' };
  const $ = (s, r = document) => r.querySelector(s);
  const view = $('#view');

  /* ---------- utilidades ---------- */
  const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
  const pad = (n) => String(n).padStart(2, '0');
  const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const today = () => ymd(new Date());
  const parse = (s) => { if (!s) return null; const [y, m, d] = s.slice(0, 10).split('-').map(Number); return new Date(y, m - 1, d); };
  const fmt = (s) => { const d = parse(s); return d ? `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()}` : ''; };
  const fmtDT = (s) => { if (!s) return ''; const d = new Date(s); return `${pad(d.getDate())}/${pad(d.getMonth() + 1)}/${d.getFullYear()} às ${pad(d.getHours())}:${pad(d.getMinutes())}`; };
  const daysBetween = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
  const addMonths = (s, m) => { const d = parse(s); const day = d.getDate(); d.setDate(1); d.setMonth(d.getMonth() + m); const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate(); d.setDate(Math.min(day, last)); return ymd(d); };
  const addDays = (s, n) => { const d = parse(s); d.setDate(d.getDate() + n); return ymd(d); };
  const num = (v) => { const n = parseFloat(String(v).replace(',', '.')); return isFinite(n) ? n : null; };
  const br = (n, dec = 1) => n == null ? '–' : n.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: dec });

  function ageMonths(at = today()) {
    if (!S.child.birth) return 0;
    return Math.max(0, daysBetween(S.child.birth, at)) / 30.4375;
  }
  function ageText(at = today()) {
    const b = S.child.birth; if (!b) return '';
    const days = daysBetween(b, at);
    if (days < 0) return 'ainda vai nascer';
    if (days < 31) return days === 1 ? '1 dia' : `${days} dias`;
    const bd = parse(b), ad = parse(at);
    let months = (ad.getFullYear() - bd.getFullYear()) * 12 + ad.getMonth() - bd.getMonth();
    if (ad.getDate() < bd.getDate()) months--;
    const rest = daysBetween(addMonths(b, months), at);
    const y = Math.floor(months / 12), m = months % 12;
    const parts = [];
    if (y) parts.push(y === 1 ? '1 ano' : `${y} anos`);
    if (m) parts.push(m === 1 ? '1 mês' : `${m} meses`);
    if (!y && rest) parts.push(rest === 1 ? '1 dia' : `${rest} dias`);
    return parts.join(' e ');
  }

  // Ajusta o texto para menina (o conteúdo base fala "o bebê / ele")
  const SWAP = [['ele', 'ela'], ['Ele', 'Ela'], ['dele', 'dela'], ['sozinho', 'sozinha'], ['chamado', 'chamada'], ['desajeitado', 'desajeitada'],
    ['compreendido', 'compreendida'], ['entendido', 'entendida'], ['Sentado', 'Sentada'], ['sentado', 'sentada'], ['deitado', 'deitada'],
    ['Deitado', 'Deitada'], ['rígido', 'rígida'], ['molinho', 'molinha'], ['ativo', 'ativa'], ['criativo', 'criativa'], ['explorador', 'exploradora'],
    ['Pequeno', 'Pequena'], ['bravo', 'brava'], ['seguro em pé', 'segura em pé'], ['Parabéns pelo primeiro aninho', 'Parabéns pelo primeiro aninho']];
  function g(t) {
    if (S.child.sex !== 'F') return t;
    let out = t;
    for (const [a, b] of SWAP) out = out.replace(new RegExp(`(^|[^\\p{L}])${a}(?=$|[^\\p{L}])`, 'gu'), `$1${b}`);
    return out.replace(/-(l?)o(?=$|[^\p{L}])/gu, '-$1a');
  }

  function toast(msg) {
    const t = $('#toast'); t.textContent = msg; t.classList.add('show');
    clearTimeout(toast.h); toast.h = setTimeout(() => t.classList.remove('show'), 2600);
  }
  async function save() {
    const ok = await Store.save(S);
    if (!ok) toast('Não foi possível salvar: armazenamento cheio?');
    Sync.schedule();
  }
  const needsLogin = () => !Sync.session() && !S.settings.localOnly;
  function syncLabel() {
    if (!Sync.session()) return '';
    const st = Sync.status.state;
    return { syncing: 'sincronizando…', ok: 'sincronizado', offline: 'offline', error: 'erro ao sincronizar' }[st] || '';
  }

  /* ---------- fotos ---------- */
  function readPhoto(file, max = 900) {
    return new Promise((res, rej) => {
      if (!file) return res('');
      const r = new FileReader();
      r.onerror = rej;
      r.onload = () => {
        const img = new Image();
        img.onerror = () => res(r.result);
        img.onload = () => {
          const k = Math.min(1, max / Math.max(img.width, img.height));
          const c = document.createElement('canvas');
          c.width = Math.round(img.width * k); c.height = Math.round(img.height * k);
          c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
          res(c.toDataURL('image/jpeg', 0.78));
        };
        img.src = r.result;
      };
      r.readAsDataURL(file);
    });
  }
  const initials = () => (S.child.name || 'B').trim().charAt(0).toUpperCase();
  const bgPhoto = (p) => p ? `style="background-image:url('${p}')"` : '';

  /* ---------- modal ---------- */
  const dlg = $('#modal'), form = $('#modalForm');
  let onSubmit = null;
  function modal(html, submit) {
    form.innerHTML = html;
    onSubmit = submit;
    if (!dlg.open) dlg.showModal();
    const f = form.querySelector('input:not([type=hidden]),select,textarea');
    if (f && f.type !== 'file' && f.type !== 'date') setTimeout(() => f.focus(), 30);
  }
  function closeModal() { if (dlg.open) dlg.close(); onSubmit = null; stopTimer(); }
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = e.submitter;
    if (!btn || btn.value === 'cancel') return closeModal();
    if (onSubmit) {
      const data = Object.fromEntries(new FormData(form).entries());
      const keep = await onSubmit(data, btn.value);
      if (keep !== true) closeModal();
    }
  });
  dlg.addEventListener('close', () => { stopTimer(); });
  dlg.addEventListener('click', (e) => { if (e.target === dlg) closeModal(); });

  /* ---------- calendário (.ics) ---------- */
  function icsText(events) {
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//SuperBaby//PT-BR', 'CALSCALE:GREGORIAN'];
    const icsEsc = (s) => String(s || '').replace(/\\/g, '\\\\').replace(/\n/g, '\\n').replace(/[,;]/g, (c) => '\\' + c);
    const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
    for (const ev of events) {
      L.push('BEGIN:VEVENT', `UID:${ev.uid}@superbaby`, `DTSTAMP:${stamp}`, `SUMMARY:${icsEsc(ev.title)}`);
      if (ev.at) {
        const d = new Date(ev.at);
        const s = `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`;
        const e2 = new Date(d.getTime() + 30 * 60000);
        const e = `${e2.getFullYear()}${pad(e2.getMonth() + 1)}${pad(e2.getDate())}T${pad(e2.getHours())}${pad(e2.getMinutes())}00`;
        L.push(`DTSTART:${s}`, `DTEND:${e}`);
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'TRIGGER:-PT30M', 'END:VALARM');
      } else {
        L.push(`DTSTART;VALUE=DATE:${ev.date.replace(/-/g, '')}`, `DTEND;VALUE=DATE:${addDays(ev.date, 1).replace(/-/g, '')}`);
        // avisos: véspera às 9h e 7 dias antes
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'TRIGGER:-PT15H', 'END:VALARM');
        L.push('BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${icsEsc(ev.title)}`, 'TRIGGER:-P7D', 'END:VALARM');
      }
      if (ev.desc) L.push(`DESCRIPTION:${icsEsc(ev.desc)}`);
      L.push('END:VEVENT');
    }
    L.push('END:VCALENDAR');
    return L.join('\r\n');
  }
  function download(name, text, type) {
    const blob = new Blob([text], { type });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  }
  function downloadIcs(events, name = 'superbaby.ics') {
    if (!events.length) return toast('Nada pendente para exportar');
    download(name, icsText(events), 'text/calendar');
    toast('Arquivo de calendário gerado: abra para adicionar');
  }

  /* ---------- vacinas e exames ---------- */
  function allVaccines() {
    const list = VACCINES.map((v) => ({ ...v, due: S.child.birth ? addMonths(S.child.birth, v.ageM) : '' }));
    for (const c of S.customVaccines) list.push({ ...c, custom: true, ageM: S.child.birth && c.due ? ageMonths(c.due) : 999 });
    return list.sort((a, b) => (a.due || '9').localeCompare(b.due || '9'));
  }
  function status(due, done) {
    if (done) return { k: 'ok', t: 'Feito' };
    if (!due) return { k: '', t: 'Sem data' };
    const d = daysBetween(today(), due);
    if (d < 0) return { k: 'late', t: `Atrasada ${-d > 60 ? Math.round(-d / 30) + ' meses' : -d + ' dias'}` };
    if (d === 0) return { k: 'soon', t: 'Hoje' };
    if (d <= 30) return { k: 'soon', t: `Em ${d} dia${d > 1 ? 's' : ''}` };
    return { k: '', t: fmt(due) };
  }
  function pendingVaccines(withinDays = 9999) {
    return allVaccines().filter((v) => v.due && !S.vaccines[v.id] && daysBetween(today(), v.due) <= withinDays);
  }
  function examsTodo(withinDays = 9999) {
    if (!S.child.birth) return [];
    const doneIds = new Set(S.exams.filter((e) => e.sugId).map((e) => e.sugId));
    const sug = SUGGESTED_EXAMS.filter((x) => !doneIds.has(x.id)).map((x) => ({ ...x, due: addDays(S.child.birth, x.ageD), sug: true }));
    const sched = S.exams.filter((e) => e.status === 'agendado' && e.date).map((e) => ({ id: e.id, name: e.name, due: e.date, info: e.note }));
    const ageDays = daysBetween(S.child.birth, today());
    return [...sched, ...sug.filter((x) => x.ageD >= ageDays - 120)]
      .filter((x) => daysBetween(today(), x.due) <= withinDays)
      .sort((a, b) => a.due.localeCompare(b.due));
  }

  /* ---------- fases ---------- */
  function currentPhase() {
    const m = ageMonths();
    return PHASES.find((p) => m >= p.from && m < p.to) || (m >= 72 ? PHASES[PHASES.length - 1] : PHASES[0]);
  }
  function phaseProgress(p) {
    const done = p.goals.filter((_, i) => S.milestones[`${p.id}:${i}`]).length;
    return { done, total: p.goals.length, pct: Math.round((done / p.goals.length) * 100) };
  }
  const doneToday = (key) => (S.activityLog[today()] || []).includes(key);

  /* ---------- crescimento ---------- */
  const sortedGrowth = () => [...S.growth].sort((a, b) => a.date.localeCompare(b.date));
  function latest(metric) {
    const g2 = sortedGrowth().filter((e) => num(e[metric]) != null);
    return g2.length ? g2[g2.length - 1] : null;
  }
  function refAt(table, m) {
    if (m <= table[0][0]) return table[0];
    for (let i = 1; i < table.length; i++) {
      const [x1] = table[i];
      if (m <= x1) {
        const a = table[i - 1], b = table[i], k = (m - a[0]) / (b[0] - a[0]);
        return [m, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k, a[3] + (b[3] - a[3]) * k];
      }
    }
    return null;
  }
  function band(metric, value, date) {
    const table = metric === 'weight' ? WHO_WEIGHT_GIRLS : metric === 'height' ? WHO_HEIGHT_GIRLS : null;
    if (!table || S.child.sex !== 'F' || !S.child.birth) return '';
    const r = refAt(table, ageMonths(date)); if (!r) return '';
    if (value < r[1]) return '<span class="tag late">abaixo do P3</span>';
    if (value > r[3]) return '<span class="tag soon">acima do P97</span>';
    return `<span class="tag ok">${value < r[2] ? 'entre P3 e P50' : 'entre P50 e P97'}</span>`;
  }

  /* ========== TELAS ========== */
  function header() {
    $('#topName').textContent = S.child.name || 'SuperBaby';
    const sl = syncLabel();
    $('#topAge').textContent = (needsLogin() ? 'Entre na conta do bebê' : S.child.birth ? ageText() : 'Toque para cadastrar') + (sl ? ' · ' + sl : '');
    const a = $('#topAvatar');
    a.style.backgroundImage = S.child.photo ? `url('${S.child.photo}')` : '';
    a.textContent = S.child.photo ? '' : initials();
  }

  function render() {
    header();
    document.querySelectorAll('.tabs button').forEach((b) => b.setAttribute('aria-current', b.dataset.tab === ui.tab ? 'page' : 'false'));
    if (needsLogin()) { view.innerHTML = loginScreen(); return; }
    if (!S.child.name || !S.child.birth) { view.innerHTML = welcome(); return; }
    view.innerHTML = { inicio, crescimento, saude, atividades, lembretes }[ui.tab]();
    if (ui.tab === 'crescimento') drawChart();
    if (ui.tab === 'atividades' && !ui.phase) {
      const c = $('#phaseChips'), b = c && c.querySelector('[aria-pressed=true]');
      if (b) c.scrollLeft = b.offsetLeft - c.offsetLeft - 8;
    }
  }

  function welcome() {
    return `<section class="welcome card">
      <div class="avatar" style="width:96px;height:96px;margin:0 auto 14px;background-color:var(--rose);color:#fff;font-size:40px">S</div>
      <h1>Bem-vinda ao SuperBaby</h1>
      <p>Acompanhe o crescimento da sua filha: peso, altura, fotos, vacinas, exames, lembretes e atividades de 30 minutos para cada fase — dos primeiros dias e do puerpério até os 6 anos.</p>
      <p class="note">Tudo fica salvo apenas neste aparelho. Faça backups em Configurações.</p>
      <button type="button" class="btn" data-act="profile">Cadastrar minha filha</button>
    </section>`;
  }

  function loginScreen() {
    const up = ui.auth === 'signup';
    return `<section class="card welcome" style="text-align:left">
      <div class="avatar" style="width:84px;height:84px;margin:0 auto 12px;background-color:var(--rose);color:#fff;font-size:36px">S</div>
      <h1 style="text-align:center">SuperBaby</h1>
      <p style="text-align:center">Acompanhe o crescimento juntos: entre com o <strong>nome do bebê</strong> e a <strong>senha</strong> da família. Pai, mãe (e quem mais vocês quiserem) usam o mesmo login e veem tudo sincronizado.</p>
      <div class="seg" role="group" aria-label="Acesso">
        <button type="button" data-auth="login" aria-pressed="${!up}">Entrar</button>
        <button type="button" data-auth="signup" aria-pressed="${up}">Criar conta</button>
      </div>
      <form id="authForm" style="display:grid;gap:12px">
        <label>Nome do bebê<input id="aName" name="name" required autocomplete="username" placeholder="Ex.: Alice Souza"></label>
        <label>Senha<input id="aPass" name="password" type="password" required minlength="${up ? 6 : 1}" autocomplete="${up ? 'new-password' : 'current-password'}"></label>
        ${up ? '<label>Repita a senha<input id="aPass2" name="password2" type="password" required minlength="6" autocomplete="new-password"></label><p class="note">Use nome e sobrenome se o nome for comum. Combine a senha com quem vai compartilhar. Os dados que já estão neste aparelho vão para a nova conta.</p>' : ''}
        <p class="note" id="authMsg" role="alert" style="color:var(--red)"></p>
        <button class="btn block" id="authBtn">${up ? 'Criar conta do bebê' : 'Entrar'}</button>
      </form>
      <p style="text-align:center;margin-top:14px"><button type="button" class="btn plain small" data-act="local-only">Usar só neste aparelho, sem conta</button></p>
    </section>`;
  }

  async function submitAuth(e) {
    e.preventDefault();
    const up = ui.auth === 'signup';
    const name = $('#aName').value.trim(), pw = $('#aPass').value, msg = $('#authMsg'), btn = $('#authBtn');
    msg.textContent = '';
    if (up && pw !== $('#aPass2').value) { msg.textContent = 'As senhas não conferem'; return; }
    if (!up && S.child.name && !name.toLowerCase().startsWith(S.child.name.trim().toLowerCase()) &&
      !confirm(`Este aparelho tem dados de ${S.child.name}. Se a conta "${name}" já tiver dados, eles vão substituir os deste aparelho. Continuar?`)) return;
    btn.disabled = true; btn.textContent = up ? 'Criando…' : 'Entrando…';
    try {
      if (up) {
        if (!S.child.name) { S.child.name = name.split(' ')[0]; }
        await Store.save(S);
        await Sync.signup(name, pw);
        toast('Conta criada! Compartilhe o nome e a senha com quem vai acompanhar junto.');
      } else {
        const r = await Sync.login(name, pw);
        toast(r.hadData ? `Bem-vindo(a)! Dados de ${r.name} carregados.` : 'Conta conectada');
      }
      S.settings.localOnly = false; await Store.save(S);
      render();
      if (!S.child.birth) profileForm();
    } catch (err) {
      msg.textContent = err.message || 'Não foi possível entrar';
      btn.disabled = false; btn.textContent = up ? 'Criar conta do bebê' : 'Entrar';
    }
  }
  document.addEventListener('submit', (e) => { if (e.target.id === 'authForm') submitAuth(e); });

  function inicio() {
    const p = currentPhase(), pr = phaseProgress(p);
    const w = latest('weight'), h = latest('height');
    const pend = pendingVaccines(30);
    const late = pendingVaccines(-1).length;
    const next = [
      ...pendingVaccines(60).map((v) => ({ t: `${v.name} — ${v.dose}`, due: v.due, kind: 'Vacina' })),
      ...examsTodo(60).map((x) => ({ t: x.name, due: x.due, kind: 'Consulta/exame' })),
      ...S.reminders.filter((r) => !r.done && r.at).map((r) => ({ t: r.title, due: r.at.slice(0, 10), kind: 'Lembrete' })),
    ].sort((a, b) => a.due.localeCompare(b.due)).slice(0, 5);
    const todayDone = p.routine.filter((_, i) => doneToday(`${p.id}:${i}`));
    const mins = todayDone.reduce((s, a) => s + a.m, 0);
    const photos = sortedGrowth().filter((e) => e.photo).slice(-6).reverse();
    const birthday = S.child.birth.slice(8) === today().slice(8) && S.child.birth !== today();

    return `
    <section class="hero">
      <div class="photo" ${bgPhoto(S.child.photo)}>${S.child.photo ? '' : esc(initials())}</div>
      <div>
        <h1>${esc(S.child.name)}</h1>
        <div class="age">${esc(ageText())}</div>
        <div class="phase">Fase: <strong>${esc(p.name)}</strong> · nasceu em ${fmt(S.child.birth)}</div>
        ${birthday ? `<div class="phase"><span class="tag soon">Hoje é mesversário!</span></div>` : ''}
      </div>
    </section>

    <div class="grid2" style="margin-bottom:14px">
      <div class="stat"><span>Peso</span><b>${w ? br(num(w.weight), 2) + ' kg' : '–'}</b><span>${w ? fmt(w.date) : 'sem medida'}</span></div>
      <div class="stat"><span>Altura</span><b>${h ? br(num(h.height)) + ' cm' : '–'}</b><span>${h ? fmt(h.date) : 'sem medida'}</span></div>
      <div class="stat ${late ? 'hot' : ''}"><span>Vacinas</span><b>${Object.keys(S.vaccines).length}/${allVaccines().length}</b><span>${late ? `${late} atrasada${late > 1 ? 's' : ''}` : pend.length ? `${pend.length} no próximo mês` : 'em dia'}</span></div>
      <div class="stat"><span>Marcos da fase</span><b>${pr.done}/${pr.total}</b><span>${esc(p.name)}</span></div>
    </div>

    <section class="card">
      <div class="row between"><h2>Atividades de hoje</h2><span class="tag rose">${mins} de ${p.routine.reduce((s, a) => s + a.m, 0)} min</span></div>
      <div class="progress" style="background:var(--rose-2)"><i style="width:${Math.min(100, Math.round(mins / 30 * 100))}%"></i></div>
      <p class="muted">${todayDone.length ? `Já feitas: ${todayDone.map((a) => esc(a.t)).join(', ')}.` : 'Uma rotina de ~30 minutos pensada para esta fase. Pode dividir em várias sessões ao longo do dia.'}</p>
      <div class="row"><button type="button" class="btn" data-act="timer" data-phase="${p.id}">Iniciar rotina guiada</button>
      <button type="button" class="btn ghost" data-go="atividades">Ver atividades e marcos</button></div>
    </section>

    <section class="card">
      <div class="row between"><h2>Próximos compromissos</h2><button type="button" class="btn plain small" data-go="lembretes">Ver todos</button></div>
      ${next.length ? `<ul class="list">${next.map((n) => { const st = status(n.due); return `<li><div class="grow"><div class="title">${esc(n.t)}</div><small>${n.kind} · ${fmt(n.due)}</small></div><span class="tag ${st.k}">${st.t}</span></li>`; }).join('')}</ul>` : '<p class="empty">Nada nos próximos 60 dias.</p>'}
    </section>

    <section class="card">
      <div class="row between"><h2>Álbum do crescimento</h2><button type="button" class="btn small" data-act="growth">+ Medida e foto</button></div>
      ${photos.length ? `<div class="gallery">${photos.map((e) => `<figure><img src="${e.photo}" alt="Foto de ${fmt(e.date)}"><figcaption>${esc(ageText(e.date))}</figcaption></figure>`).join('')}</div>` : '<p class="muted">Registre uma foto a cada mesversário junto com o peso e a altura.</p>'}
    </section>`;
  }

  function crescimento() {
    const m = ui.growthMetric;
    const label = { weight: 'Peso (kg)', height: 'Altura (cm)', head: 'Perímetro cefálico (cm)' }[m];
    const entries = sortedGrowth().reverse();
    const photos = sortedGrowth().filter((e) => e.photo).reverse();
    return `
    <div class="row between"><h1>Crescimento</h1><button type="button" class="btn" data-act="growth">+ Nova medida</button></div>
    <div class="seg" role="group" aria-label="Medida">
      ${[['weight', 'Peso'], ['height', 'Altura'], ['head', 'Cabeça']].map(([k, t]) => `<button type="button" data-metric="${k}" aria-pressed="${m === k}">${t}</button>`).join('')}
    </div>
    <section class="card">
      <h3>${label}</h3>
      <svg class="chart" id="chart" role="img" aria-label="Gráfico de ${label} por idade"></svg>
      <div class="legend">
        <span><i style="background:var(--rose)"></i>${esc(S.child.name)}</span>
        ${m !== 'head' && S.child.sex === 'F' ? `<span><i style="background:var(--mint)"></i>Mediana OMS (P50)</span><span><i style="background:var(--line);height:10px"></i>Faixa P3–P97</span>` : ''}
      </div>
      <p class="note">${m === 'head' ? 'O perímetro cefálico é avaliado pela pediatra nas consultas.' : 'Curvas aproximadas da OMS para meninas, apenas como referência — quem interpreta o crescimento é a pediatra.'}</p>
    </section>
    <section class="card">
      <h2>Histórico</h2>
      ${entries.length ? `<ul class="list">${entries.map((e) => `
        <li>
          ${e.photo ? `<img src="${e.photo}" alt="" style="width:52px;height:52px;border-radius:12px;object-fit:cover">` : ''}
          <div class="grow">
            <div class="title">${fmt(e.date)} · ${esc(ageText(e.date))}</div>
            <div>${[num(e.weight) != null ? `${br(num(e.weight), 3)} kg` : '', num(e.height) != null ? `${br(num(e.height))} cm` : '', num(e.head) != null ? `PC ${br(num(e.head))} cm` : ''].filter(Boolean).join(' · ') || '<span class="muted">sem medidas</span>'}</div>
            <div class="row" style="gap:6px;margin-top:4px">${num(e.weight) != null ? band('weight', num(e.weight), e.date) : ''}${num(e.height) != null ? band('height', num(e.height), e.date) : ''}</div>
            ${e.note ? `<small>${esc(e.note)}</small>` : ''}
          </div>
          <button type="button" class="btn plain small" data-act="growth" data-id="${e.id}">Editar</button>
        </li>`).join('')}</ul>` : '<p class="empty">Nenhuma medida ainda. Comece pelo peso e altura do nascimento.</p>'}
    </section>
    ${photos.length ? `<section class="card"><h2>Fotos</h2><div class="gallery">${photos.map((e) => `<figure><img src="${e.photo}" alt="Foto de ${fmt(e.date)}"><figcaption>${esc(ageText(e.date))}</figcaption></figure>`).join('')}</div></section>` : ''}`;
  }

  function drawChart() {
    const svg = $('#chart'); if (!svg) return;
    const W = svg.clientWidth || 320, H = 280, P = { l: 40, r: 12, t: 12, b: 30 };
    const m = ui.growthMetric;
    const pts = sortedGrowth().filter((e) => num(e[m]) != null).map((e) => [ageMonths(e.date), num(e[m])]);
    const table = S.child.sex === 'F' ? (m === 'weight' ? WHO_WEIGHT_GIRLS : m === 'height' ? WHO_HEIGHT_GIRLS : null) : null;
    const lastX = Math.max(ageMonths(), ...pts.map((p) => p[0]), 0);
    const xmax = Math.min(72, Math.max(6, Math.ceil((lastX + 2) / 3) * 3));
    const refs = table ? table.filter((r) => r[0] <= xmax) : [];
    if (table && refs[refs.length - 1][0] < xmax) { const r = refAt(table, xmax); if (r) refs.push(r); }
    const ys = [...pts.map((p) => p[1]), ...refs.flatMap((r) => [r[1], r[3]])];
    if (!ys.length) { svg.innerHTML = `<text x="${W / 2}" y="${H / 2}" text-anchor="middle">Adicione medidas para ver o gráfico</text>`; return; }
    let ymin = Math.min(...ys), ymax = Math.max(...ys);
    const padY = (ymax - ymin) * 0.08 || 1; ymin = Math.max(0, ymin - padY); ymax += padY;
    const X = (x) => P.l + (x / xmax) * (W - P.l - P.r);
    const Y = (y) => H - P.b - ((y - ymin) / (ymax - ymin)) * (H - P.t - P.b);
    const stepX = xmax <= 12 ? 1 : xmax <= 24 ? 3 : xmax <= 48 ? 6 : 12;
    const rawStep = (ymax - ymin) / 5, mag = 10 ** Math.floor(Math.log10(rawStep));
    const stepY = [1, 2, 5, 10].map((k) => k * mag).find((s) => s >= rawStep);
    let s = '';
    for (let y = Math.ceil(ymin / stepY) * stepY; y <= ymax; y += stepY) s += `<line x1="${P.l}" x2="${W - P.r}" y1="${Y(y)}" y2="${Y(y)}" stroke="var(--line)"/><text x="${P.l - 6}" y="${Y(y) + 4}" text-anchor="end">${br(y)}</text>`;
    for (let x = 0; x <= xmax; x += stepX) s += `<text x="${X(x)}" y="${H - 10}" text-anchor="middle">${x < 24 || x % 12 ? x + 'm' : x / 12 + 'a'}</text>`;
    if (refs.length) {
      const area = refs.map((r) => `${X(r[0])},${Y(r[3])}`).join(' ') + ' ' + [...refs].reverse().map((r) => `${X(r[0])},${Y(r[1])}`).join(' ');
      s += `<polygon points="${area}" fill="var(--line)" opacity=".8"/>`;
      s += `<polyline points="${refs.map((r) => `${X(r[0])},${Y(r[2])}`).join(' ')}" fill="none" stroke="var(--mint)" stroke-width="2" stroke-dasharray="5 4"/>`;
    }
    if (pts.length) {
      s += `<polyline points="${pts.map((p) => `${X(p[0])},${Y(p[1])}`).join(' ')}" fill="none" stroke="var(--rose)" stroke-width="3" stroke-linejoin="round"/>`;
      s += pts.map((p) => `<circle cx="${X(p[0])}" cy="${Y(p[1])}" r="5" fill="var(--rose)" stroke="var(--card)" stroke-width="2"><title>${br(p[1], 3)} aos ${br(p[0])} meses</title></circle>`).join('');
    }
    svg.setAttribute('viewBox', `0 0 ${W} ${H}`);
    svg.innerHTML = s;
  }
  const ro = new ResizeObserver(() => { if (ui.tab === 'crescimento') drawChart(); });
  ro.observe(view);

  function saude() {
    const seg = ui.saudeSeg;
    return `
    <h1>Saúde</h1>
    <div class="seg" role="group" aria-label="Seção">
      <button type="button" data-seg="vacinas" aria-pressed="${seg === 'vacinas'}">Vacinas</button>
      <button type="button" data-seg="exames" aria-pressed="${seg === 'exames'}">Exames e consultas</button>
    </div>
    ${seg === 'vacinas' ? vacinas() : exames()}`;
  }

  function vacinas() {
    const list = allVaccines();
    const taken = list.filter((v) => S.vaccines[v.id]).length;
    const late = list.filter((v) => !S.vaccines[v.id] && v.due && daysBetween(today(), v.due) < 0).length;
    const groups = [];
    for (const v of list) {
      const key = v.custom ? 'Vacinas adicionadas' : v.ageM === 0 ? 'Ao nascer' : v.ageM < 24 ? `${v.ageM} meses` : `${Math.round(v.ageM / 12)} anos`;
      let gr = groups.find((x) => x.k === key); if (!gr) groups.push(gr = { k: key, items: [] });
      gr.items.push(v);
    }
    return `
    <div class="grid3" style="margin-bottom:14px">
      <div class="stat"><span>Tomadas</span><b>${taken}</b></div>
      <div class="stat ${late ? 'hot' : ''}"><span>Atrasadas</span><b>${late}</b></div>
      <div class="stat"><span>A tomar</span><b>${list.length - taken - late}</b></div>
    </div>
    <div class="row" style="margin-bottom:14px">
      <button type="button" class="btn" data-act="ics-vac">Lembretes no calendário</button>
      <button type="button" class="btn ghost" data-act="custom-vac">+ Outra vacina</button>
      ${late ? '<button type="button" class="btn plain" data-act="vac-all">Já tomou as atrasadas? Marcar todas</button>' : ''}
    </div>
    ${groups.map((gr) => `
      <section class="card">
        <h3>${esc(gr.k)}${gr.items[0].due && !gr.items[0].custom ? ` <small>· ${fmt(gr.items[0].due)}</small>` : ''}</h3>
        <ul class="list">${gr.items.map((v) => { const d = S.vaccines[v.id]; const st = status(v.due, d); return `
          <li>
            <button type="button" class="check" aria-pressed="${!!d}" data-act="vac" data-id="${esc(v.id)}" aria-label="Marcar ${esc(v.name)} ${esc(v.dose)} como tomada"></button>
            <div class="grow">
              <div class="title">${esc(v.name)}</div>
              <div>${esc(v.dose)}</div>
              <small>${esc(v.prevents || '')}</small>
              ${d ? `<div><small>Tomada em ${fmt(d.date)}${d.place ? ' · ' + esc(d.place) : ''}${d.lot ? ' · lote ' + esc(d.lot) : ''}</small></div>` : ''}
            </div>
            <span class="tag ${st.k}">${st.t}</span>
          </li>`; }).join('')}</ul>
      </section>`).join('')}
    <p class="note">Baseado no Calendário Nacional de Vacinação (SUS) para crianças. O calendário oficial é atualizado com frequência e pode haver campanhas e vacinas da rede privada (ex.: meningo B, pneumo 13/15/20, dengue): confirme sempre na caderneta, na UBS e com a pediatra.</p>`;
  }

  function exames() {
    const done = [...S.exams].sort((a, b) => (b.date || '').localeCompare(a.date || ''));
    const todo = examsTodo();
    return `
    <div class="row" style="margin-bottom:14px">
      <button type="button" class="btn" data-act="exam">+ Registrar exame ou consulta</button>
    </div>
    <section class="card">
      <h2>Registrados</h2>
      ${done.length ? `<ul class="list">${done.map((e) => `
        <li>
          ${e.photo ? `<img src="${e.photo}" alt="" style="width:52px;height:52px;border-radius:12px;object-fit:cover">` : ''}
          <div class="grow">
            <div class="title">${esc(e.name)}</div>
            <small>${e.date ? fmt(e.date) : 'sem data'}</small>
            ${e.result ? `<div>${esc(e.result)}</div>` : ''}
            ${e.note ? `<small>${esc(e.note)}</small>` : ''}
          </div>
          <div style="display:grid;gap:4px;justify-items:end">
            <span class="tag ${e.status === 'agendado' ? 'soon' : 'ok'}">${e.status === 'agendado' ? 'Agendado' : 'Feito'}</span>
            <button type="button" class="btn plain small" data-act="exam" data-id="${e.id}">Editar</button>
          </div>
        </li>`).join('')}</ul>` : '<p class="muted">Registre resultados, pedidos médicos e consultas — pode anexar uma foto do exame.</p>'}
    </section>
    <section class="card">
      <h2>Sugestões e próximos</h2>
      <ul class="list">${todo.map((x) => { const st = status(x.due); return `
        <li>
          <div class="grow"><div class="title">${esc(x.name)}</div><small>${fmt(x.due)}${x.info ? ' · ' + esc(x.info) : ''}</small></div>
          <div style="display:grid;gap:4px;justify-items:end">
            <span class="tag ${st.k}">${st.t}</span>
            ${x.sug ? `<button type="button" class="btn plain small" data-act="exam" data-sug="${x.id}">Registrar</button>` : ''}
          </div>
        </li>`; }).join('') || '<li class="muted">Tudo em dia!</li>'}</ul>
      <p class="note">Triagem neonatal e consultas de puericultura recomendadas pelo Ministério da Saúde. A agenda real é definida pela pediatra.</p>
    </section>`;
  }

  function atividades() {
    const cur = currentPhase();
    const p = PHASES.find((x) => x.id === ui.phase) || cur;
    const pr = phaseProgress(p);
    const total = p.routine.reduce((s, a) => s + a.m, 0);
    const colors = ['var(--rose)', 'var(--sun)', 'var(--mint)', 'var(--plum)', '#ef8aa3', '#f0a35e'];
    return `
    <h1>Atividades e marcos</h1>
    <div class="chips" id="phaseChips" role="group" aria-label="Fases">
      ${PHASES.map((x) => `<button type="button" data-phase="${x.id}" aria-pressed="${x.id === p.id}" class="${x.id === cur.id ? 'now' : ''}">${esc(x.name)}<small>${x.id === cur.id ? 'fase atual' : esc(x.range)}</small></button>`).join('')}
    </div>

    <section class="phase-head">
      <h1>${esc(p.name)}</h1>
      <div class="range">${esc(p.range)}${p.id === cur.id ? ' · fase atual' : ''}</div>
      <p>${esc(g(p.intro))}</p>
      <div class="progress" aria-hidden="true"><i style="width:${pr.pct}%"></i></div>
      <div class="progress-label">${pr.done} de ${pr.total} marcos alcançados</div>
    </section>

    <section class="card">
      <h2>Marcos a atingir</h2>
      <p class="muted">Objetivos para o fim desta fase. Toque para marcar quando acontecer — a data fica registrada.</p>
      <ul class="list">${p.goals.map((t, i) => { const k = `${p.id}:${i}`, d = S.milestones[k]; return `
        <li><button type="button" class="check" aria-pressed="${!!d}" data-act="mile" data-k="${k}" aria-label="Marcar marco"></button>
        <div class="grow"><div class="${d ? 'title' : ''}">${esc(g(t))}</div>${d ? `<small>Alcançado em ${fmt(d)} · ${esc(ageText(d))}</small>` : ''}</div></li>`; }).join('')}</ul>
    </section>

    <section class="card">
      <div class="row between"><h2>Rotina de ${total} minutos</h2><button type="button" class="btn small" data-act="timer" data-phase="${p.id}">Iniciar guiada</button></div>
      <div class="timebar" aria-hidden="true">${p.routine.map((a, i) => `<i style="width:${a.m / total * 100}%;background:${colors[i % colors.length]}"></i>`).join('')}</div>
      <ul class="list">${p.routine.map((a, i) => { const k = `${p.id}:${i}`, d = doneToday(k); return `
        <li class="act">
          <div class="min"><b>${a.m}</b>min</div>
          <div><div class="title">${esc(a.t)}</div><p>${esc(g(a.d))}</p><div class="why">${esc(g(a.b))}</div></div>
          <button type="button" class="check" aria-pressed="${d}" data-act="actdone" data-k="${k}" aria-label="Feito hoje: ${esc(a.t)}"></button>
        </li>`; }).join('')}</ul>
      <p class="note">Marque o que fez hoje. Sem pressa: se o bebê estiver cansado, com fome ou irritado, pare e tente mais tarde. Sempre com supervisão de um adulto.</p>
    </section>

    ${p.mom ? `<section class="card mom">
      <h2>${esc(p.mom.title)}</h2>
      <p>${esc(p.mom.intro)}</p>
      <ul class="list">${p.mom.items.map((a) => `<li class="act"><div class="min"><b>${a.m}</b>min</div><div><div class="title">${esc(a.t)}</div><p>${esc(a.d)}</p></div><span></span></li>`).join('')}</ul>
      <p class="note">Pare se sentir dor, tontura, aumento do sangramento ou sensação de peso na vagina. Siga a orientação da sua obstetra/fisioterapeuta.</p>
    </section>` : ''}

    <section class="card alerts">
      <h3>Converse com a pediatra se notar</h3>
      <ul>${p.alerts.map((a) => `<li>${esc(g(a))}</li>`).join('')}</ul>
      <p class="note" style="margin-top:8px">Cada criança tem o seu ritmo. Os marcos são referência (Caderneta da Criança / CDC), não uma prova. Em emergência ligue 192 (SAMU).</p>
    </section>`;
  }

  function lembretes() {
    const perm = 'Notification' in window ? Notification.permission : 'unsupported';
    const rs = [...S.reminders].sort((a, b) => (a.done - b.done) || (a.at || '').localeCompare(b.at || ''));
    const auto = [
      ...pendingVaccines(90).map((v) => ({ t: `Vacina: ${v.name} (${v.dose})`, due: v.due, id: v.id })),
      ...examsTodo(90).map((x) => ({ t: x.name, due: x.due, id: x.id })),
    ].sort((a, b) => a.due.localeCompare(b.due));
    return `
    <div class="row between"><h1>Lembretes</h1><button type="button" class="btn" data-act="reminder">+ Novo</button></div>

    <section class="card">
      <h3>Como receber os avisos</h3>
      <p><strong>No calendário do celular (recomendado):</strong> exporte as vacinas e consultas — o próprio calendário avisa 7 dias antes e na véspera, mesmo com o app fechado.</p>
      <div class="row" style="margin-bottom:10px"><button type="button" class="btn" data-act="ics-all">Exportar tudo para o calendário</button></div>
      <p><strong>Notificações do app:</strong> avisam quando o app estiver aberto ou em segundo plano.
      ${perm === 'granted' ? '<span class="tag ok">ativadas</span>' : perm === 'denied' ? '<span class="tag late">bloqueadas no navegador</span>' : perm === 'unsupported' ? '<span class="tag">não suportado aqui</span>' : ''}</p>
      ${perm === 'default' ? '<button type="button" class="btn ghost" data-act="notify">Ativar notificações</button>' : ''}
    </section>

    <section class="card">
      <h2>Meus lembretes</h2>
      ${rs.length ? `<ul class="list">${rs.map((r) => { const late = !r.done && r.at && new Date(r.at) < new Date(); return `
        <li>
          <button type="button" class="check" aria-pressed="${!!r.done}" data-act="remdone" data-id="${r.id}" aria-label="Concluir lembrete"></button>
          <div class="grow" style="${r.done ? 'opacity:.6' : ''}">
            <div class="title">${esc(r.title)}</div>
            <small>${fmtDT(r.at)}</small>
            ${r.note ? `<div><small>${esc(r.note)}</small></div>` : ''}
          </div>
          <div style="display:grid;gap:4px;justify-items:end">
            ${late ? '<span class="tag late">Passou</span>' : ''}
            <button type="button" class="btn plain small" data-act="reminder" data-id="${r.id}">Editar</button>
            <button type="button" class="btn plain small" data-act="ics-one" data-id="${r.id}">Calendário</button>
          </div>
        </li>`; }).join('')}</ul>` : '<p class="muted">Crie lembretes de remédios, consultas, mesversário, exames…</p>'}
    </section>

    <section class="card">
      <h2>Automáticos: vacinas e consultas</h2>
      <p class="muted">Próximos 90 dias e atrasados, calculados pela data de nascimento.</p>
      <ul class="list">${auto.map((a) => { const st = status(a.due); return `<li><div class="grow"><div class="title">${esc(a.t)}</div><small>${fmt(a.due)}</small></div><span class="tag ${st.k}">${st.t}</span></li>`; }).join('') || '<li class="muted">Nada pendente nos próximos 90 dias.</li>'}</ul>
    </section>`;
  }

  /* ========== FORMULÁRIOS ========== */
  function profileForm() {
    const c = S.child;
    modal(`
      <h2>${c.name ? 'Perfil' : 'Cadastrar minha filha'}</h2>
      <div class="photo-pick"><span class="avatar" id="pfPrev" ${bgPhoto(c.photo)}>${c.photo ? '' : esc(initials())}</span>
        <label style="flex:1">Foto<input type="file" accept="image/*" id="pfPhoto" name="photoFile"></label></div>
      <label>Nome<input name="name" id="pfName" required value="${esc(c.name)}" autocomplete="off"></label>
      <label>Data de nascimento<input type="date" name="birth" id="pfBirth" required value="${esc(c.birth)}" max="${today()}"></label>
      <label>Sexo<select name="sex" id="pfSex"><option value="F" ${c.sex === 'F' ? 'selected' : ''}>Menina</option><option value="M" ${c.sex === 'M' ? 'selected' : ''}>Menino</option></select></label>
      <div class="grid2">
        <label>Peso ao nascer (kg)<input name="birthWeight" id="pfBW" inputmode="decimal" placeholder="3,2" value="${esc(c.birthWeight)}"></label>
        <label>Comprimento (cm)<input name="birthHeight" id="pfBH" inputmode="decimal" placeholder="49" value="${esc(c.birthHeight)}"></label>
      </div>
      <div class="actions">${c.name ? '<button class="btn ghost" value="cancel" formnovalidate>Cancelar</button>' : ''}<button class="btn" value="ok">Salvar</button></div>`,
    async (d) => {
      const file = $('#pfPhoto').files[0];
      if (file) c.photo = await readPhoto(file, 600);
      Object.assign(c, { name: d.name.trim(), birth: d.birth, sex: d.sex, birthWeight: d.birthWeight, birthHeight: d.birthHeight });
      if (num(d.birthWeight) != null || num(d.birthHeight) != null) {
        let e = S.growth.find((x) => x.id === 'birth');
        if (!e) S.growth.push(e = { id: 'birth', note: 'Nascimento' });
        Object.assign(e, { date: d.birth, weight: d.birthWeight, height: d.birthHeight });
      }
      await save(); render(); toast('Perfil salvo');
    });
    $('#pfPhoto').addEventListener('change', async (e) => {
      const p = await readPhoto(e.target.files[0], 300); const prev = $('#pfPrev');
      prev.style.backgroundImage = `url('${p}')`; prev.textContent = '';
    });
  }

  function growthForm(id) {
    const e = S.growth.find((x) => x.id === id) || { date: today() };
    modal(`
      <h2>${id ? 'Editar medida' : 'Nova medida'}</h2>
      <label>Data<input type="date" name="date" id="gDate" required value="${esc(e.date)}" max="${today()}"></label>
      <div class="grid3">
        <label>Peso (kg)<input name="weight" id="gW" inputmode="decimal" placeholder="5,4" value="${esc(e.weight)}"></label>
        <label>Altura (cm)<input name="height" id="gH" inputmode="decimal" placeholder="58" value="${esc(e.height)}"></label>
        <label>Cabeça (cm)<input name="head" id="gC" inputmode="decimal" placeholder="38" value="${esc(e.head)}"></label>
      </div>
      <label>Foto do dia (opcional)<input type="file" accept="image/*" name="photoFile" id="gPhoto"></label>
      ${e.photo ? `<img src="${e.photo}" alt="" style="width:90px;border-radius:12px">` : ''}
      <label>Observação<textarea name="note" id="gNote" placeholder="Ex.: consulta de 2 meses, mamando bem">${esc(e.note)}</textarea></label>
      <div class="actions">
        ${id ? '<button class="btn danger" value="delete" formnovalidate>Excluir</button>' : ''}
        <button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Salvar</button>
      </div>`,
    async (d, action) => {
      if (action === 'delete') { if (!confirm('Excluir esta medida?')) return true; S.growth = S.growth.filter((x) => x.id !== id); }
      else {
        if (num(d.weight) == null && num(d.height) == null && num(d.head) == null && !$('#gPhoto').files[0] && !e.photo) { toast('Preencha ao menos uma medida ou foto'); return true; }
        const file = $('#gPhoto').files[0];
        const rec = id ? e : { id: uid() };
        Object.assign(rec, { date: d.date, weight: d.weight, height: d.height, head: d.head, note: d.note });
        if (file) rec.photo = await readPhoto(file);
        if (!id) S.growth.push(rec);
      }
      await save(); render(); toast('Salvo');
    });
  }

  function vaccineForm(vid) {
    const v = allVaccines().find((x) => x.id === vid); if (!v) return;
    const d = S.vaccines[vid] || { date: today() };
    modal(`
      <h2>${esc(v.name)}</h2><p class="muted">${esc(v.dose)} · prevista para ${fmt(v.due) || '—'}</p>
      <label>Data em que tomou<input type="date" name="date" id="vDate" required value="${esc(d.date)}" max="${today()}"></label>
      <div class="grid2">
        <label>Local<input name="place" id="vPlace" placeholder="UBS, clínica…" value="${esc(d.place)}"></label>
        <label>Lote<input name="lot" id="vLot" value="${esc(d.lot)}"></label>
      </div>
      <label>Reações / observação<textarea name="note" id="vNote" placeholder="Ex.: febre baixa no dia seguinte">${esc(d.note)}</textarea></label>
      <div class="actions">
        ${S.vaccines[vid] ? '<button class="btn danger" value="delete" formnovalidate>Desmarcar</button>' : ''}
        ${v.custom ? '<button class="btn danger" value="remove" formnovalidate>Excluir vacina</button>' : ''}
        <button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Salvar</button>
      </div>`,
    async (f, action) => {
      if (action === 'delete') delete S.vaccines[vid];
      else if (action === 'remove') { S.customVaccines = S.customVaccines.filter((x) => x.id !== vid); delete S.vaccines[vid]; }
      else S.vaccines[vid] = { date: f.date, place: f.place, lot: f.lot, note: f.note };
      await save(); render(); toast(action === 'ok' ? 'Vacina registrada' : 'Atualizado');
    });
  }

  function customVaccineForm() {
    modal(`
      <h2>Adicionar vacina</h2>
      <p class="muted">Para vacinas da rede privada, campanhas ou doses anuais (ex.: gripe).</p>
      <label>Nome<input name="name" id="cvName" required placeholder="Ex.: Meningocócica B"></label>
      <label>Dose<input name="dose" id="cvDose" placeholder="1ª dose"></label>
      <label>Data prevista<input type="date" name="due" id="cvDue" required value="${today()}"></label>
      <label>Protege contra<input name="prevents" id="cvPrev"></label>
      <div class="actions"><button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Adicionar</button></div>`,
    async (d) => {
      S.customVaccines.push({ id: 'c-' + uid(), name: d.name.trim(), dose: d.dose || 'Dose', due: d.due, prevents: d.prevents });
      await save(); render(); toast('Vacina adicionada');
    });
  }

  function examForm(id, sugId) {
    const sug = SUGGESTED_EXAMS.find((x) => x.id === sugId);
    const e = S.exams.find((x) => x.id === id) || { name: sug ? sug.name : '', date: today(), status: 'feito', sugId: sugId || '' };
    modal(`
      <h2>${id ? 'Editar' : 'Registrar'} exame ou consulta</h2>
      <label>Nome<input name="name" id="eName" required value="${esc(e.name)}" placeholder="Ex.: Hemograma, consulta de 4 meses"></label>
      <div class="grid2">
        <label>Situação<select name="status" id="eStatus"><option value="feito" ${e.status === 'feito' ? 'selected' : ''}>Feito</option><option value="agendado" ${e.status === 'agendado' ? 'selected' : ''}>Agendado</option></select></label>
        <label>Data<input type="date" name="date" id="eDate" value="${esc(e.date)}"></label>
      </div>
      <label>Resultado<textarea name="result" id="eResult" placeholder="Ex.: normal / valores principais">${esc(e.result)}</textarea></label>
      <label>Observações<input name="note" id="eNote" value="${esc(e.note)}" placeholder="Médica, local, orientações"></label>
      <label>Foto do exame ou pedido (opcional)<input type="file" accept="image/*" name="photoFile" id="ePhoto"></label>
      ${e.photo ? `<img src="${e.photo}" alt="" style="width:100%;border-radius:12px">` : ''}
      <div class="actions">
        ${id ? '<button class="btn danger" value="delete" formnovalidate>Excluir</button>' : ''}
        <button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Salvar</button>
      </div>`,
    async (d, action) => {
      if (action === 'delete') { if (!confirm('Excluir este registro?')) return true; S.exams = S.exams.filter((x) => x.id !== id); }
      else {
        const rec = id ? e : { id: uid(), sugId: e.sugId };
        Object.assign(rec, { name: d.name.trim(), status: d.status, date: d.date, result: d.result, note: d.note });
        const file = $('#ePhoto').files[0];
        if (file) rec.photo = await readPhoto(file, 1400);
        if (!id) S.exams.push(rec);
        if (rec.status === 'agendado' && rec.date && !id) {
          S.reminders.push({ id: uid(), title: rec.name, at: `${rec.date}T08:00`, note: 'Agendado em Exames', done: false });
        }
      }
      await save(); render(); toast('Salvo');
    });
  }

  function reminderForm(id) {
    const r = S.reminders.find((x) => x.id === id) || { at: `${addDays(today(), 1)}T09:00` };
    modal(`
      <h2>${id ? 'Editar lembrete' : 'Novo lembrete'}</h2>
      <label>O quê?<input name="title" id="rTitle" required value="${esc(r.title)}" placeholder="Ex.: Vitamina D, consulta, mesversário"></label>
      <label>Quando<input type="datetime-local" name="at" id="rAt" required value="${esc(r.at)}"></label>
      <label>Repetir<select name="repeat" id="rRep">
        ${[['', 'Não repetir'], ['day', 'Todo dia'], ['week', 'Toda semana'], ['month', 'Todo mês']].map(([v, t]) => `<option value="${v}" ${(r.repeat || '') === v ? 'selected' : ''}>${t}</option>`).join('')}
      </select></label>
      <label>Observação<input name="note" id="rNote" value="${esc(r.note)}"></label>
      <div class="actions">
        ${id ? '<button class="btn danger" value="delete" formnovalidate>Excluir</button>' : ''}
        <button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Salvar</button>
      </div>`,
    async (d, action) => {
      if (action === 'delete') S.reminders = S.reminders.filter((x) => x.id !== id);
      else {
        const rec = id ? r : { id: uid(), done: false };
        Object.assign(rec, { title: d.title.trim(), at: d.at, note: d.note, repeat: d.repeat, notified: false });
        if (!id) S.reminders.push(rec);
      }
      await save(); render(); toast('Lembrete salvo');
      if ('Notification' in window && Notification.permission === 'default') askNotify();
    });
  }

  function settingsForm() {
    const size = new Blob([JSON.stringify(S)]).size;
    modal(`
      <h2>Configurações</h2>
      <button class="btn ghost block" value="profile" formnovalidate>Editar perfil</button>
      <h3>Conta compartilhada</h3>
      ${Sync.session() ? `
        <p>Conectado como <strong>${esc(Sync.session().name)}</strong> · <span class="tag ${Sync.status.state === 'ok' ? 'ok' : Sync.status.state === 'error' ? 'late' : ''}">${esc(syncLabel() || 'aguardando')}</span>
        ${Sync.status.at ? `<br><small>Última sincronização: ${Sync.status.at.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })}</small>` : ''}
        ${Sync.status.state === 'error' ? `<br><small style="color:var(--red)">${esc(Sync.status.msg)}</small>` : ''}</p>
        <p class="muted">Para compartilhar, passe o <strong>nome do bebê</strong> e a <strong>senha</strong> para sua esposa (ou avós, babá…): no aparelho dela, é só entrar com os mesmos dados.</p>
        <div class="row"><button class="btn ghost small" value="sync" formnovalidate>Sincronizar agora</button>
        <button class="btn ghost small" value="password" formnovalidate>Trocar senha</button>
        <button class="btn danger small" value="logout" formnovalidate>Sair da conta</button></div>` : `
        <p class="muted">Este aparelho está sem conta: os dados não são compartilhados. Crie uma conta com o nome do bebê e uma senha para acompanhar junto com outras pessoas.</p>
        <button class="btn block" value="login" formnovalidate>Entrar ou criar conta</button>`}
      <h3>Backup</h3>
      <p class="muted">Os dados (${(size / 1048576).toFixed(1)} MB, com fotos) ficam só neste aparelho. Salve um backup de vez em quando — por exemplo no Google Drive ou e-mail — para não perder nada se trocar de celular.</p>
      <button class="btn block" value="export" formnovalidate>Baixar backup</button>
      <label>Restaurar backup<input type="file" accept="application/json,.json" id="impFile" name="impFile"></label>
      <h3>Instalar no celular</h3>
      <p class="muted">Android (Chrome): menu ⋮ → "Instalar app". iPhone (Safari): Compartilhar → "Adicionar à Tela de Início".</p>
      <div class="actions"><button class="btn danger" value="wipe" formnovalidate>Apagar tudo</button><button class="btn" value="cancel" formnovalidate>Fechar</button></div>`,
    async (d, action) => {
      if (action === 'profile') { setTimeout(profileForm, 0); return; }
      if (action === 'sync') { await Sync.run(); setTimeout(settingsForm, 0); toast(Sync.status.state === 'ok' ? 'Sincronizado' : Sync.status.msg); return; }
      if (action === 'password') { setTimeout(passwordForm, 0); return; }
      if (action === 'logout') {
        if (!confirm('Sair da conta neste aparelho? Os dados continuam salvos aqui, mas deixam de sincronizar.')) return true;
        await Sync.logout(); S.settings.localOnly = false; await Store.save(S); render(); toast('Você saiu da conta'); return;
      }
      if (action === 'login') { S.settings.localOnly = false; await Store.save(S); render(); return; }
      if (action === 'export') { download(`superbaby-backup-${today()}.json`, JSON.stringify(S), 'application/json'); toast('Backup baixado'); return true; }
      if (action === 'wipe') {
        if (!confirm(Sync.session() ? 'Sair da conta e apagar os dados deste aparelho? Os dados da conta continuam salvos na nuvem.' : 'Apagar todos os dados deste aparelho? Isso não pode ser desfeito.')) return true;
        if (Sync.session()) await Sync.logout();
        S = Store.empty(); await Store.save(S); await Store.set('photos', {}); render(); toast('Dados apagados'); return;
      }
    });
    $('#impFile').addEventListener('change', async (e) => {
      const f = e.target.files[0]; if (!f) return;
      try {
        const data = JSON.parse(await f.text());
        if (!data.child) throw new Error('arquivo inválido');
        if (!confirm(`Restaurar o backup de ${data.child.name || 'sem nome'}? Os dados atuais serão substituídos${Sync.session() ? ' — também na conta compartilhada' : ''}.`)) return;
        const keep = S.settings; S = Store.merge(data); S.settings = keep; await save(); closeModal(); render(); toast('Backup restaurado');
      } catch (err) { toast('Não foi possível ler este arquivo'); }
    });
  }

  function passwordForm() {
    modal(`
      <h2>Trocar senha</h2>
      <p class="muted">A nova senha vale para todos que usam a conta de ${esc(Sync.session()?.name || '')}. Os aparelhos já conectados continuam conectados.</p>
      <label>Senha atual<input type="password" name="old" id="pwOld" required autocomplete="current-password"></label>
      <label>Nova senha<input type="password" name="new1" id="pwNew" required minlength="6" autocomplete="new-password"></label>
      <label>Repita a nova senha<input type="password" name="new2" id="pwNew2" required minlength="6" autocomplete="new-password"></label>
      <div class="actions"><button class="btn ghost" value="cancel" formnovalidate>Cancelar</button><button class="btn" value="ok">Trocar</button></div>`,
    async (d) => {
      if (d.new1 !== d.new2) { toast('As senhas não conferem'); return true; }
      try { await Sync.changePassword(d.old, d.new1); toast('Senha alterada'); }
      catch (e) { toast(e.message); return true; }
    });
  }

  /* ---------- rotina guiada (timer) ---------- */
  let T = null;
  function stopTimer() { if (T && T.h) clearInterval(T.h); T = null; }
  function beep() {
    try {
      const ctx = new (window.AudioContext || window.webkitAudioContext)();
      const o = ctx.createOscillator(), gn = ctx.createGain();
      o.frequency.value = 880; o.connect(gn); gn.connect(ctx.destination);
      gn.gain.setValueAtTime(0.2, ctx.currentTime); gn.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.8);
      o.start(); o.stop(ctx.currentTime + 0.8);
    } catch (e) {}
    try { navigator.vibrate && navigator.vibrate([200, 100, 200]); } catch (e) {}
  }
  function timerForm(phaseId) {
    const p = PHASES.find((x) => x.id === phaseId); if (!p) return;
    T = { p, i: 0, left: p.routine[0].m * 60, run: false, h: null };
    const paint = () => {
      if (!T) return;
      const a = T.p.routine[T.i];
      form.innerHTML = `
        <div class="timer">
          <div class="step">Atividade ${T.i + 1} de ${T.p.routine.length} · ${esc(T.p.name)}</div>
          <h2 style="margin-top:6px">${esc(a.t)}</h2>
          <div class="clock" aria-live="off">${pad(Math.floor(T.left / 60))}:${pad(T.left % 60)}</div>
          <p>${esc(g(a.d))}</p>
          <p class="why" style="color:var(--mint);font-weight:700">${esc(g(a.b))}</p>
          <div class="progress" style="background:var(--rose-2)"><i style="width:${(1 - T.left / (a.m * 60)) * 100}%"></i></div>
        </div>
        <div class="actions" style="justify-content:center">
          <button class="btn ghost" value="prev" ${T.i === 0 ? 'disabled' : ''}>Anterior</button>
          <button class="btn" value="toggle">${T.run ? 'Pausar' : T.left < a.m * 60 ? 'Continuar' : 'Começar'}</button>
          <button class="btn ghost" value="next">${T.i === T.p.routine.length - 1 ? 'Concluir' : 'Próxima'}</button>
        </div>
        <div class="actions" style="justify-content:center"><button class="btn plain" value="cancel">Fechar</button></div>`;
    };
    const markDone = (i) => {
      const k = `${T.p.id}:${i}`, d = today();
      S.activityLog[d] = S.activityLog[d] || [];
      if (!S.activityLog[d].includes(k)) S.activityLog[d].push(k);
      save();
    };
    const go = (i) => {
      if (i >= T.p.routine.length) { stopTimer(); closeModal(); render(); toast('Rotina concluída! Muito bem!'); return; }
      T.i = Math.max(0, i); T.left = T.p.routine[T.i].m * 60; paint();
    };
    const tick = () => {
      if (!T) return;
      T.left--;
      if (T.left <= 0) { beep(); markDone(T.i); go(T.i + 1); return; }
      const c = form.querySelector('.clock'); if (c) c.textContent = `${pad(Math.floor(T.left / 60))}:${pad(T.left % 60)}`;
      const bar = form.querySelector('.timer .progress i'); if (bar) bar.style.width = `${(1 - T.left / (T.p.routine[T.i].m * 60)) * 100}%`;
    };
    modal('', async (d, action) => {
      if (!T) return;
      if (action === 'toggle') { T.run = !T.run; if (T.run) T.h = setInterval(tick, 1000); else clearInterval(T.h); paint(); }
      if (action === 'next') { markDone(T.i); go(T.i + 1); }
      if (action === 'prev') go(T.i - 1);
      return true;
    });
    paint();
  }

  /* ---------- notificações ---------- */
  async function askNotify() {
    if (!('Notification' in window)) return toast('Este navegador não suporta notificações');
    const r = await Notification.requestPermission();
    S.settings.notify = r === 'granted'; await save(); render();
    if (r === 'granted') { notify('SuperBaby', 'Notificações ativadas! Vamos avisar sobre lembretes e vacinas.'); }
  }
  async function notify(title, body) {
    try {
      const reg = navigator.serviceWorker && await navigator.serviceWorker.getRegistration();
      if (reg) return reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: title + body });
      new Notification(title, { body, icon: 'icons/icon-192.png' });
    } catch (e) {}
  }
  function nextRepeat(at, rep) {
    const d = new Date(at);
    if (rep === 'day') d.setDate(d.getDate() + 1);
    if (rep === 'week') d.setDate(d.getDate() + 7);
    if (rep === 'month') d.setMonth(d.getMonth() + 1);
    return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
  }
  async function checkReminders() {
    if (!S) return;
    const can = 'Notification' in window && Notification.permission === 'granted';
    let changed = false;
    const now = new Date();
    for (const r of S.reminders) {
      if (r.done || !r.at || r.notified) continue;
      if (new Date(r.at) <= now) {
        if (can) notify(`Lembrete: ${r.title}`, r.note || fmtDT(r.at));
        else toast(`Lembrete: ${r.title}`);
        if (r.repeat) { r.at = nextRepeat(r.at, r.repeat); while (new Date(r.at) <= now) r.at = nextRepeat(r.at, r.repeat); }
        else r.notified = true;
        changed = true;
      }
    }
    if (can && S.child.birth && S.settings.lastAutoNotify !== today()) {
      const soon = pendingVaccines(7), ex = examsTodo(7);
      if (soon.length || ex.length) {
        const parts = [];
        if (soon.length) parts.push(`${soon.length} vacina${soon.length > 1 ? 's' : ''} (${soon.slice(0, 3).map((v) => v.name).join(', ')})`);
        if (ex.length) parts.push(`${ex.length} consulta/exame`);
        notify(`${S.child.name}: pendências desta semana`, parts.join(' e ') + ' — atrasadas ou nos próximos 7 dias.');
      }
      S.settings.lastAutoNotify = today(); changed = true;
    }
    if (changed) { await save(); if (ui.tab === 'lembretes' || ui.tab === 'inicio') render(); }
  }

  /* ---------- eventos ---------- */
  function go(tab) { ui.tab = tab; if (location.hash !== '#' + tab) history.replaceState(null, '', '#' + tab); render(); window.scrollTo(0, 0); }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('button'); if (!t || t.closest('dialog')) return;
    if (t.dataset.tab) return go(t.dataset.tab);
    if (t.dataset.go) return go(t.dataset.go);
    if (t.dataset.metric) { ui.growthMetric = t.dataset.metric; return render(); }
    if (t.dataset.seg) { ui.saudeSeg = t.dataset.seg; return render(); }
    if (t.dataset.auth) { ui.auth = t.dataset.auth; return render(); }
    if (t.dataset.phase && !t.dataset.act) {
      ui.phase = t.dataset.phase; const x = window.scrollX, sc = $('#phaseChips').scrollLeft; render();
      $('#phaseChips').scrollLeft = sc; window.scrollTo(x, 0); return;
    }
    const a = t.dataset.act; if (!a) return;
    if (a === 'profile') return profileForm();
    if (a === 'local-only') { S.settings.localOnly = true; await Store.save(S); render(); if (!S.child.name) profileForm(); return; }
    if (a === 'growth') return growthForm(t.dataset.id);
    if (a === 'vac') return vaccineForm(t.dataset.id);
    if (a === 'custom-vac') return customVaccineForm();
    if (a === 'exam') return examForm(t.dataset.id, t.dataset.sug);
    if (a === 'reminder') return reminderForm(t.dataset.id);
    if (a === 'timer') return timerForm(t.dataset.phase);
    if (a === 'notify') return askNotify();
    if (a === 'vac-all') {
      const late = pendingVaccines(-1);
      if (!confirm(`Marcar ${late.length} vacinas atrasadas como tomadas na data prevista? Você pode ajustar cada uma depois, conferindo a caderneta.`)) return;
      for (const v of late) S.vaccines[v.id] = { date: v.due, place: '', lot: '', note: 'Marcada em lote' };
      await save(); render(); toast('Vacinas marcadas'); return;
    }
    if (a === 'mile') {
      const k = t.dataset.k;
      if (S.milestones[k]) delete S.milestones[k]; else { S.milestones[k] = today(); toast('Marco alcançado! Que orgulho!'); }
      await save(); const y = window.scrollY; render(); window.scrollTo(0, y); return;
    }
    if (a === 'actdone') {
      const k = t.dataset.k, d = today();
      const list = S.activityLog[d] = S.activityLog[d] || [];
      const i = list.indexOf(k); if (i >= 0) list.splice(i, 1); else list.push(k);
      await save(); const y = window.scrollY; render(); window.scrollTo(0, y); return;
    }
    if (a === 'remdone') {
      const r = S.reminders.find((x) => x.id === t.dataset.id);
      if (r) { r.done = !r.done; await save(); render(); }
      return;
    }
    const name = S.child.name;
    if (a === 'ics-vac') return downloadIcs(pendingVaccines().map((v) => ({ uid: 'vac-' + v.id, date: v.due < today() ? today() : v.due, title: `Vacina ${name}: ${v.name} (${v.dose})`, desc: v.prevents })), 'vacinas.ics');
    if (a === 'ics-one') {
      const r = S.reminders.find((x) => x.id === t.dataset.id);
      return r && downloadIcs([{ uid: 'rem-' + r.id, at: r.at, title: r.title, desc: r.note }], 'lembrete.ics');
    }
    if (a === 'ics-all') {
      const ev = [
        ...pendingVaccines().map((v) => ({ uid: 'vac-' + v.id, date: v.due < today() ? today() : v.due, title: `Vacina ${name}: ${v.name} (${v.dose})`, desc: v.prevents })),
        ...examsTodo().map((x) => ({ uid: 'ex-' + x.id, date: x.due < today() ? today() : x.due, title: `${name}: ${x.name}`, desc: x.info })),
        ...S.reminders.filter((r) => !r.done && r.at && new Date(r.at) > new Date()).map((r) => ({ uid: 'rem-' + r.id, at: r.at, title: r.title, desc: r.note })),
      ];
      return downloadIcs(ev, 'superbaby-agenda.ics');
    }
  });
  $('#who').addEventListener('click', () => { if (!needsLogin()) profileForm(); });
  $('#settingsBtn').addEventListener('click', settingsForm);
  addEventListener('hashchange', () => { const h = location.hash.slice(1); if (['inicio', 'crescimento', 'saude', 'atividades', 'lembretes'].includes(h)) { ui.tab = h; render(); } });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) { checkReminders(); render(); } });

  /* ---------- início ---------- */
  (async () => {
    S = await Store.load();
    const h = location.hash.slice(1);
    if (['inicio', 'crescimento', 'saude', 'atividades', 'lembretes'].includes(h)) ui.tab = h;
    await Sync.init({
      getState: () => S,
      setState: async (part) => { Object.assign(S, part); await Store.save(S); if (!dlg.open) render(); else header(); },
      onStatus: (st) => { if (st.state === 'expired') { toast('Sessão expirada: entre novamente'); render(); } else header(); },
    });
    render();
    if (!needsLogin() && !S.child.name) profileForm();
    checkReminders();
    setInterval(checkReminders, 30000);
    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
  })();
}
