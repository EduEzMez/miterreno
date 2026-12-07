/* =========================================================
   UI de Mi Terreno (vanilla JS, sin dependencias)
   ========================================================= */
(function () {
  const { config: C, U, Repo, Auth, Calc, Quotes, Bio, PWA } = App;
  const VER = 'v' + (self.APP_VERSION || '0.0.0');
  const { esc, $, $$ } = U;

  const state = { view: 'inicio', cuotasFiltro: 'pendientes', dolarFiltro: 'todos', q: null, qLoading: false, bioOk: false, update: false };

  /* ---------------- Toast / hoja modal ---------------- */
  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.textContent = msg; el.classList.add('show');
    clearTimeout(toastT); toastT = setTimeout(() => el.classList.remove('show'), 2600);
  }
  function openSheet(title, html, onMount) {
    $('#sheetTitle').textContent = title;
    $('#sheetBody').innerHTML = html;
    $('#sheet').hidden = false;
    document.body.style.overflow = 'hidden';
    onMount && onMount($('#sheetBody'));
    const f = $('#sheetBody input, #sheetBody select'); if (f && matchMedia('(min-width:700px)').matches) f.focus();
  }
  function closeSheet() { $('#sheet').hidden = true; document.body.style.overflow = ''; }
  function confirmSheet(title, msg, okText, danger = true) {
    return new Promise((res) => {
      openSheet(title, `<p>${esc(msg)}</p><div class="btn-row"><button class="btn" data-r="0">Cancelar</button><button class="btn ${danger ? 'danger' : 'primary'}" data-r="1">${esc(okText)}</button></div>`, (b) => {
        b.addEventListener('click', (e) => { const r = e.target.closest('[data-r]'); if (r) { closeSheet(); res(r.dataset.r === '1'); } });
      });
    });
  }
  $('#sheet').addEventListener('click', (e) => { if (e.target.closest('[data-close]')) closeSheet(); });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#sheet').hidden) closeSheet(); });

  /* ---------------- Auth ---------------- */
  function showAuth() {
    const reg = !Auth.hasUser();
    $('#auth').hidden = false; $('#app').hidden = true;
    $('#authPass2Wrap').hidden = !reg;
    $('#authPass2').required = reg;
    $('#authBtn').textContent = reg ? 'Crear mi cuenta' : 'Ingresar';
    $('#authSub').textContent = reg ? 'Primera vez: creá un usuario y contraseña para este dispositivo.' : 'Hola de nuevo. Ingresá para ver tu lote.';
    $('#authPass').autocomplete = reg ? 'new-password' : 'current-password';
    $('#authErr').textContent = '';
    const showBio = !reg && Bio.enabled() && state.bioOk;
    $('#bioBtn').hidden = !showBio; $('#bioOr').hidden = !showBio;
    if (!reg && Repo.getUser()) $('#authUser').value = Repo.getUser().name;
  }
  async function bioLogin() {
    const err = $('#authErr'); err.textContent = '';
    try {
      if (await Bio.verify()) { Auth.startSession(false); startApp(); }
      else err.textContent = 'No se pudo verificar la huella. Usá la contraseña.';
    } catch (e) { err.textContent = Bio.errorText(e); }
  }
  $('#bioBtn').addEventListener('click', bioLogin);
  $('#authForm').addEventListener('submit', async (e) => {
    e.preventDefault();
    const u = $('#authUser').value.trim(), p = $('#authPass').value, keep = $('#authKeep').checked;
    const err = $('#authErr');
    if (!Auth.hasUser()) {
      if (p !== $('#authPass2').value) { err.textContent = 'Las contraseñas no coinciden.'; return; }
      await Auth.register(u, p);
      await Repo.ensureSeed();
    } else if (!(await Auth.login(u, p))) { err.textContent = 'Usuario o contraseña incorrectos.'; return; }
    Auth.startSession(keep && !Bio.enabled());
    $('#authPass').value = ''; $('#authPass2').value = '';
    startApp();
  });
  $('#authRestore').addEventListener('click', () => $('#fileImport').click());

  /* ---------------- Navegación ---------------- */
  const VIEWS = ['inicio', 'cuotas', 'dolar', 'terrenos', 'ajustes'];
  function go(v, push = true) {
    if (!VIEWS.includes(v)) v = 'inicio';
    state.view = v;
    $$('.view').forEach((s) => (s.hidden = s.dataset.view !== v));
    $$('.tabbar button').forEach((b) => b.classList.toggle('on', b.dataset.go === v));
    $('#fab').hidden = v === 'ajustes';
    if (push && location.hash !== '#' + v) history.replaceState(null, '', '#' + v);
    render();
    window.scrollTo({ top: 0 });
  }
  $('.tabbar').addEventListener('click', (e) => { const b = e.target.closest('[data-go]'); if (b) go(b.dataset.go); });
  window.addEventListener('hashchange', () => go(location.hash.slice(1), false));
  $('#fab').addEventListener('click', () => sheetTerreno());

  /* ---------------- Render general ---------------- */
  function render() {
    renderSwitch();
    const t = Repo.activo();
    ({ inicio: renderInicio, cuotas: renderCuotas, dolar: renderDolar, terrenos: renderTerrenos, ajustes: renderAjustes })[state.view](t);
  }

  function renderSwitch() {
    const ts = Repo.terrenos(), a = Repo.activo();
    $('#lotSwitch').innerHTML = ts.length > 1
      ? ts.map((t) => `<button class="chip ${a && t.id === a.id ? 'on' : ''}" data-lot="${esc(t.id)}">${esc(t.nombre)}</button>`).join('')
      : '';
  }
  $('#lotSwitch').addEventListener('click', async (e) => {
    const b = e.target.closest('[data-lot]'); if (!b) return;
    await Repo.setActivo(b.dataset.lot); render();
  });

  const emptyLot = () => `<div class="card empty"><b>Todavía no cargaste ningún terreno</b>Tocá el botón + para agregar uno.</div>`;

  /* ---------- Plano de loteo (cada cuota = una parcela) ---------- */
  function plotSvg(cron) {
    const N = cron.length, cols = Math.min(10, N), rows = Math.ceil(N / cols);
    const cell = 32, gap = 4, street = 12, pad = 4;
    const half = Math.ceil(cols / 2);
    const W = pad * 2 + cols * cell + (cols - 1) * gap + (cols > 5 ? street : 0);
    const H = pad * 2 + rows * cell + (rows - 1) * gap;
    const fill = { pagada: '#7c9a5e', vencida: '#b3261e', proxima: '#e08a4c', pendiente: 'transparent' };
    const lots = cron.map((c, i) => {
      const col = i % cols, row = Math.floor(i / cols);
      const x = pad + col * (cell + gap) + (cols > 5 && col >= half ? street : 0);
      const y = pad + row * (cell + gap);
      const paid = c.estado === 'pagada';
      return `<g class="${c.estado === 'proxima' ? 'pulse' : ''}">
        <rect x="${x}" y="${y}" width="${cell}" height="${cell}" rx="5" fill="${fill[c.estado]}" stroke="${paid ? '#9dbb7d' : c.estado === 'pendiente' ? '#4d6a55' : 'none'}" stroke-width="1.2"/>
        ${paid ? `<path d="M${x + 6} ${y + cell - 7}q4 -7 8 0q4 -9 8 0q3 -6 6 0" stroke="#a9c78a" stroke-width="1.3" fill="none" opacity=".8"/>` : ''}
        <text x="${x + cell / 2}" y="${y + 14}" text-anchor="middle" font-size="10" font-weight="700" fill="${paid ? '#eaf3df' : c.estado === 'pendiente' ? '#8fae95' : '#fff'}" font-family="Manrope,sans-serif">${c.n}</text>
      </g>`;
    }).join('');
    const streetLine = cols > 5 ? `<rect x="${pad + half * (cell + gap) - gap / 2}" y="0" width="${street - gap + gap}" height="${H}" fill="#2a4a35"/>` : '';
    return `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Plano de cuotas: ${cron.filter((c) => c.estado === 'pagada').length} pagadas de ${N}">${streetLine}${lots}</svg>`;
  }

  function ringSvg(pct) {
    const r = 36, c = 2 * Math.PI * r, v = Math.max(0, Math.min(1, pct));
    return `<svg class="ring" viewBox="0 0 88 88" aria-hidden="true">
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="#ffffff22" stroke-width="9"/>
      <circle cx="44" cy="44" r="${r}" fill="none" stroke="#e08a4c" stroke-width="9" stroke-linecap="round"
        stroke-dasharray="${(c * v).toFixed(1)} ${c.toFixed(1)}" transform="rotate(-90 44 44)"/>
      <text x="44" y="50" text-anchor="middle" font-family="Fraunces,serif" font-size="19" font-weight="700" fill="#fff">${Math.round(v * 100)}%</text>
    </svg>`;
  }

  /* ---------------- INICIO ---------------- */
  function renderInicio(t) {
    const el = $('#v-inicio');
    if (!t) { el.innerHTML = emptyLot(); return; }
    const r = Calc.resumen(t);
    const q = state.q;
    const s = r.siguiente;
    const best = q?.best;
    const st = Repo.settings();
    const needBackup = st.dirty && (!st.lastBackup || Date.now() - st.lastBackup > 7 * 864e5);

    let dueHtml;
    if (!s) dueHtml = `<div class="card"><h2>¡Terreno pagado! 🎉</h2><p class="muted">Completaste las ${t.cuotasTotal} cuotas.</p></div>`;
    else {
      const late = s.estado === 'vencida';
      const dias = r.diasAlVenc;
      const when = late ? `Vencida hace ${U.plural(-dias, 'día')}` : dias === 0 ? 'Vence hoy' : `Vence en ${U.plural(dias, 'día')}`;
      dueHtml = `<div class="card">
        <div class="due">
          <div class="due-date"><b>${s.venc.getDate()}</b><span>${U.mes(s.venc)}</span></div>
          <div class="due-body">
            <div class="kicker">Próxima cuota</div>
            <h2>Cuota ${s.n} de ${t.cuotasTotal}</h2>
            <p><span class="badge ${late ? 'bad' : ''}">${when}</span> · <span class="nowrap">${U.usd(s.falta)}</span>
            ${best ? ` · <span class="nowrap">≈ ${U.ars(s.falta * best.venta)}</span>` : ''}</p>
          </div>
        </div>
        <div class="btn-row" style="margin-top:14px">
          <button class="btn primary" data-act="pagar" data-n="${s.n}">Registrar pago</button>
          <button class="btn" data-go2="dolar">Ver dólar hoy</button>
        </div>
        ${r.vencidas.length > 1 ? `<p class="fine">Tenés ${r.vencidas.length} cuotas vencidas sin registrar.</p>` : ''}
      </div>`;
    }

    const bestHtml = best ? `<div class="card">
        <div class="card-head"><span class="kicker">Dólar más barato ahora (${q.modo})</span><span class="fine" style="margin:0">${q.stale ? 'sin conexión · ' : ''}${U.ago(q.at)}</span></div>
        <div class="best">
          <div><div class="name">${esc(best.nombre)}</div><div class="muted" style="font-size:14px">venta por US$ 1</div></div>
          <div class="price">${U.tc(best.venta)}</div>
          ${q.worstFav && q.worstFav.key !== best.key ? `<div class="sub">Frente a ${esc(q.worstFav.nombre)} (${U.tc(q.worstFav.venta)}) ahorrás <b>${U.ars((q.worstFav.venta - best.venta) * (r.proximoMonto || t.cuotaMonto))}</b> en esta cuota.</div>` : ''}
        </div></div>`
      : `<div class="card"><span class="kicker">Dólar más barato ahora</span><div class="loading" style="margin-top:10px"></div></div>`;

    const showInstall = !PWA.installed && (PWA.canPrompt || PWA.isIOS) && !st.hideInstall;
    el.innerHTML = `
      ${state.update ? `<button class="note row-btn" data-act="update"><b>Hay una versión nueva disponible.</b> Tocá para actualizar.</button>` : ''}
      ${showInstall ? `<div class="card install"><img src="icons/icon-192.png" alt="">
        <div><h3>Instalá Mi Terreno</h3><p class="fine" style="margin:2px 0 0">Queda con su ícono en el inicio y se abre como una app.</p></div>
        <div class="btn-row"><button class="btn primary" data-act="install">Instalar</button><button class="btn" data-act="hideInstall">Ahora no</button></div></div>` : ''}
      ${q?.alerta?.hit ? `<button class="card row-btn alert-hit" data-go2="dolar"><span class="kicker">🔔 Alerta de precio</span>
        <b>${esc(q.alerta.hit.nombre)} está a ${U.tc(q.alerta.hit.venta)}</b><span>Tu objetivo era ${U.tc(q.alerta.precio)} o menos. Buen momento para comprar.</span></button>` : ''}
      ${needBackup ? `<button class="note row-btn" data-go2="ajustes">Tenés cambios sin respaldar. <b>Tocá para hacer un backup.</b></button>` : ''}
      <div class="card hero">
        <div class="hero-top">
          <div>
            <div class="kicker">${esc(t.desarrollador || 'Mi terreno')}${t.ubicacion ? ' · ' + esc(t.ubicacion) : ''}</div>
            <h1>${esc(t.nombre)}</h1>
            <p class="hero-sub">${r.pagadas} de ${t.cuotasTotal} cuotas · termina en ${U.mesLargo(r.fin)} ${r.fin.getFullYear()}</p>
          </div>
          ${ringSvg(r.pct)}
        </div>
        <div class="plot">${plotSvg(r.cron)}</div>
        <div class="legend"><span><i style="background:#7c9a5e"></i>Pagada</span><span><i style="background:#e08a4c"></i>Próxima</span><span><i style="background:#b3261e"></i>Vencida</span><span><i style="border:1.2px solid #4d6a55"></i>Por pagar</span></div>
      </div>
      ${dueHtml}
      <div class="stats">
        <div class="stat"><span>Ya pagaste</span><b>${U.usd(r.pagado)}</b></div>
        <div class="stat hl"><span>Te falta</span><b>${U.usd(r.restante)}</b></div>
        <div class="stat"><span>Total del terreno</span><b>${U.usd(r.total)}</b></div>
        <div class="stat"><span>Cuotas restantes</span><b>${r.restantesN}</b></div>
      </div>
      ${best && r.restante ? `<p class="note">Lo que falta, al mejor dólar de hoy, son unos <b class="nowrap">${U.ars(r.restante * best.venta)}</b>. Es una foto de hoy: el valor real depende del dólar de cada mes.</p>` : ''}
      ${r.recargos ? `<p class="note">Pagaste <b>${U.usd(r.recargos)}</b> en recargos por atraso (aparte del valor del terreno).</p>` : ''}
      ${r.cuotasConTC ? `<div class="card"><span class="kicker">En pesos (cuotas con tipo de cambio cargado)</span>
        <div class="stats" style="margin-top:8px"><div class="stat"><span>Pesos gastados</span><b>${U.ars(r.arsGastado)}</b></div>
        <div class="stat"><span>Dólar promedio</span><b>${U.tc(r.tcPromedio)}</b></div></div></div>` : ''}
      ${bestHtml}`;
  }

  /* ---------------- CUOTAS ---------------- */
  function renderCuotas(t) {
    const el = $('#v-cuotas');
    if (!t) { el.innerHTML = emptyLot(); return; }
    const r = Calc.resumen(t);
    const f = state.cuotasFiltro;
    const rows = r.cron.filter((c) => f === 'todas' || (f === 'pagadas' ? c.estado === 'pagada' : c.estado !== 'pagada'));
    const badge = { pagada: '<span class="badge ok">Pagada</span>', vencida: '<span class="badge bad">Vencida</span>', proxima: '<span class="badge">Próxima</span>', pendiente: '<span class="badge muted">Pendiente</span>' };
    const dotCls = { pagada: 'paid', vencida: 'late', proxima: 'next', pendiente: '' };
    el.innerHTML = `
      <div class="toolbar">
        <h2 style="font-size:26px">Cuotas</h2>
        <div class="seg" role="tablist">
          ${['pendientes', 'pagadas', 'todas'].map((k) => `<button data-cf="${k}" class="${f === k ? 'on' : ''}">${k[0].toUpperCase() + k.slice(1)}</button>`).join('')}
        </div>
      </div>
      <div class="card">
        <div class="card-head"><span class="kicker">${r.pagadas}/${t.cuotasTotal} pagadas · ${r.cuotaVariable ? 'cuota variable' : U.usd(t.cuotaMonto) + ' c/u'}</span><span class="kicker">${U.fmtMonth(r.inicio)} → ${U.fmtMonth(r.fin)}</span></div>
        <div class="bar"><i style="width:${(r.pct * 100).toFixed(1)}%"></i></div>
        <ul class="list" style="margin-top:8px">
          ${rows.length ? rows.map((c) => {
            const p = c.pagos[c.pagos.length - 1];
            const sub = c.estado === 'pagada'
              ? `Pagada ${U.fmtDate(U.parse(p.fecha))}${p.recibo ? ' · Recibo ' + esc(p.recibo) : ''}${p.tc ? ' · ' + U.tc(p.tc) : ''}`
              : `Vence ${U.fmtDate(c.venc)}${c.parcial ? ' · pagado ' + U.usd(c.pagadoUSD) : ''}`;
            return `<li><span class="dot ${dotCls[c.estado]}"></span>
              <button class="row-btn" data-act="${c.estado === 'pagada' ? 'verpago' : 'pagar'}" data-n="${c.n}">
                <div class="t">Cuota ${c.n}/${t.cuotasTotal}</div><div class="s">${sub}</div></button>
              <div class="r">${badge[c.estado]}</div></li>`;
          }).join('') : `<li><span></span><div class="empty" style="padding:14px 0">No hay cuotas en este filtro.</div><span></span></li>`}
        </ul>
      </div>
      <p class="fine">Tocá una cuota pendiente para registrarla, o una pagada para ver, editar o borrar el pago.</p>`;
  }
  $('#v-cuotas').addEventListener('click', (e) => {
    const b = e.target.closest('[data-cf]'); if (b) { state.cuotasFiltro = b.dataset.cf; render(); }
  });

  /* ---------------- DÓLAR ---------------- */
  function sparkSvg(hist) {
    if (hist.length < 2) return '';
    const vals = hist.map((h) => h.best.venta), min = Math.min(...vals), max = Math.max(...vals);
    const W = 300, H = 70, span = max - min || 1;
    const pts = vals.map((v, i) => `${((i / (vals.length - 1)) * (W - 8) + 4).toFixed(1)},${(H - 8 - ((v - min) / span) * (H - 22)).toFixed(1)}`);
    return `<svg class="spark" viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-label="Mejor dólar de los últimos días">
      <polyline points="${pts.join(' ')}" fill="none" stroke="var(--green)" stroke-width="2.2" vector-effect="non-scaling-stroke"/>
      <circle cx="${pts[pts.length - 1].split(',')[0]}" cy="${pts[pts.length - 1].split(',')[1]}" r="3.5" fill="var(--earth)"/></svg>
      <div class="toolbar fine" style="margin:0"><span>${U.fmtDate(U.parse(hist[0].d))}</span><span>mín ${U.tc(min)} · máx ${U.tc(max)}</span><span>hoy</span></div>`;
  }

  function renderDolar(t) {
    const el = $('#v-dolar');
    const q = state.q;
    const cuota = t ? (Calc.resumen(t).proximoMonto || t.cuotaMonto) : 160;
    const head = `<div class="toolbar"><h2 style="font-size:26px">¿Dónde compro?</h2>
      <button class="btn" data-act="refresh" ${state.qLoading ? 'disabled' : ''}>${state.qLoading ? 'Actualizando…' : 'Actualizar'}</button></div>
      <div class="seg" aria-label="Cómo pagás la cuota">
        <span class="kicker" style="align-self:center;margin-right:4px">Pago la cuota con</span>
        ${[['transferencia', 'Transferencia'], ['efectivo', 'Efectivo']].map(([k, l]) => `<button data-modo="${k}" class="${(Repo.settings().modoPago || C.modoPagoDefault) === k ? 'on' : ''}">${l}</button>`).join('')}
      </div>`;
    if (!q) { el.innerHTML = head + `<div class="card"><div class="loading"></div></div>`; return; }

    const favs = q.favs;
    const f = state.dolarFiltro;
    const pool0 = f === 'todos' ? q.compras : f === 'mios' ? q.compras.filter((i) => favs.includes(i.key)) : q.items.filter((i) => i.tipo === f && !i.descartado);
    const fuera = q.descartados.filter((i) => f === 'todos' ? (i.tipo === 'banco' || i.tipo === 'billetera') : f === 'mios' ? favs.includes(i.key) : i.tipo === f);
    const pool = pool0.concat(fuera);
    const best = q.best;
    const mpMissing = !q.items.some((i) => i.key === 'mercadopago');

    const row = (i, idx) => {
      const out = !!i.descartado;
      const diff = !out && best && i.tipo !== 'alternativa' ? (i.venta - best.venta) * cuota : null;
      const cuando = i.manual ? `Cargado por vos ${U.ago(i.time)}` : `${esc(i.fuente)}${i.time ? ' · ' + U.ago(i.time) : ''}`;
      return `<li class="${out ? 'off' : ''}">
        <span class="rank ${!out && idx === 0 && i.tipo !== 'alternativa' ? 'gold' : ''}">${out ? '—' : idx + 1}</span>
        <div><div class="t">${esc(i.nombre)} ${favs.includes(i.key) ? '<span class="fav-star" title="Tu entidad">★</span>' : ''}</div>
          <div class="s">${cuando}${i.info ? ' · ' + esc(i.info) : ''}
          ${out ? `<br><b style="color:var(--warn)">${esc(i.descartado)}.</b> No se usa en el ranking.` : ''}
          ${i.soloPropias && q.modo === 'transferencia' ? '<br><b style="color:var(--warn)">Envía dólares sólo a cuentas de MP o a bancos a tu nombre:</b> pasalos a tu banco antes de pagarle a la desarrolladora.' : ''}
          ${i.tipo !== 'alternativa' ? `<br><button class="link mini-link" data-act="manual" data-key="${esc(i.key)}">${i.manual ? 'Actualizar mi valor' : 'Corregir valor'}</button>` : ''}</div></div>
        <div class="r"><div class="num" style="font-size:18px">${U.tc(i.venta)}</div>
          ${out ? '' : `<div class="s nowrap">${U.usd(cuota)} = ${U.ars(i.venta * cuota)}</div>`}
          ${diff ? `<div class="s nowrap" style="color:var(--warn)">+${U.ars(diff)}</div>` : ''}</div></li>`;
    };

    const favRows = q.compras.filter((i) => favs.includes(i.key)).concat(q.descartados.filter((i) => favs.includes(i.key)));
    const hist = Repo.db.quoteHistory.slice(-60);

    el.innerHTML = `${head}
      ${q.errors?.length && !q.items.length ? `<p class="note">No se pudieron traer cotizaciones (${esc(q.errors.join(' · '))}). Revisá la conexión o publicá la app en Cloudflare Pages para usar el proxy incluido.</p>` : ''}
      ${q.stale ? `<p class="note">Sin conexión: mostrando las últimas cotizaciones guardadas (${U.ago(q.at)}).</p>` : ''}
      ${best ? `<div class="card hero" style="padding:18px">
        <div class="kicker">Más barato ${q.modo === 'transferencia' ? 'para pagar por transferencia' : 'entre bancos y billeteras'} · ${U.ago(q.at)}</div>
        <div class="best" style="margin-top:6px">
          <div class="name" style="color:#fff;font-size:22px">${esc(best.nombre)}</div>
          <div class="price" style="color:#f6d9a8">${U.tc(best.venta)}</div>
          <div class="sub" style="color:#cfe0c4">Tu cuota de ${U.usd(cuota)} te sale <b style="color:#fff">${U.ars(best.venta * cuota)}</b>.
          ${q.bestFav && q.bestFav.key !== best.key ? `De tus entidades, la mejor es ${esc(q.bestFav.nombre)} (${U.tc(q.bestFav.venta)}): ${U.ars((q.bestFav.venta - best.venta) * cuota)} más.` : q.bestFav ? 'Es una de tus entidades habituales.' : ''}</div>
        </div></div>` : ''}

      <div class="card">
        <div class="card-head"><h3>Tus entidades</h3><span class="kicker">${U.usd(cuota)} por cuota</span></div>
        <ul class="list">${favRows.length ? favRows.map(row).join('') : '<li><span></span><div class="s">Elegí tus entidades en Backup → Preferencias.</div><span></span></li>'}</ul>
        ${mpMissing && favs.includes('mercadopago') ? `<button class="btn block" style="margin-top:10px" data-act="manual" data-key="mercadopago">Cargar cotización de Mercado Pago</button>
          <p class="fine">Mercado Pago no publica su cotización en ninguna API abierta: miralo en la app (Inicio → Dólares) y cargalo acá.</p>`
          : favs.includes('mercadopago') && q.items.some((i) => i.key === 'mercadopago' && i.manual) ? `<button class="link" data-act="manual" data-key="mercadopago">Actualizar valor de Mercado Pago</button>` : ''}
      </div>

      <div class="card">
        <div class="card-head"><h3>Todas las cotizaciones</h3></div>
        <div class="seg" style="margin-bottom:6px">
          ${[['todos', 'Bancos y billeteras'], ['mios', 'Mías'], ['banco', 'Bancos'], ['billetera', 'Billeteras'], ['casa', 'Casas de cambio'], ['alternativa', 'Alternativas']]
            .map(([k, l]) => `<button data-df="${k}" class="${f === k ? 'on' : ''}">${l}</button>`).join('')}
        </div>
        <ul class="list">${pool.length ? pool.map(row).join('') : '<li><span></span><div class="s">Sin datos para este filtro.</div><span></span></li>'}</ul>
        ${f === 'alternativa' ? '<p class="note" style="margin-top:8px">MEP y cripto pueden salir más baratos, pero no son dólar billete en tu cuenta al instante: hay que operar en un broker o exchange y después transferir. El blue es informal. Se muestran sólo para comparar.</p>' : ''}
        ${f === 'casa' ? '<p class="note" style="margin-top:8px">Las casas de cambio venden billete en mostrador; muchas están en CABA o en otras provincias.</p>' : ''}
      </div>

      ${alertCard(q)}
      <div class="card">
        <div class="card-head"><h3>Al comenzar el mes</h3></div>
        <p style="margin:0 0 8px">Para pagar el día 10, comprá entre el 1 y el 9 en la entidad que esté arriba en la lista. La app guarda el mejor valor de cada día que la abrís, así vas viendo cómo se mueve:</p>
        ${hist.length >= 2 ? sparkSvg(hist) : '<p class="note">Todavía no hay historial. Abrí la app algunos días y se arma solo.</p>'}
        <p class="note" style="margin-top:10px">${q.modo === 'transferencia'
          ? 'Pagás por transferencia: los precios de la lista son los del homebanking/app, que es lo que vas a pagar. El MEP entra en el ranking porque los dólares quedan en tu cuenta, pero puede tardar 1 día hábil y tener comisión. Antes de elegir, fijate que esa cuenta te deje transferir dólares a terceros.'
          : 'Si pagás en efectivo, contá el paso de sacar los dólares: en billeteras como Mercado Pago o Brubank primero hay que transferirlos a una cuenta en dólares de un banco con cajero o ventanilla. Un par de pesos de diferencia no compensa un viaje extra.'}</p>
      </div>
      <p class="fine">Precio de venta al público informado por CriptoYa y DolarApi. Puede diferir unos pesos del que ves en el home banking. No es una recomendación financiera.</p>`;
  }
  $('#v-dolar').addEventListener('click', (e) => {
    const b = e.target.closest('[data-df]'); if (b) { state.dolarFiltro = b.dataset.df; render(); }
  });

  function alertCard(q) {
    const a = Repo.settings().alerta || {};
    const al = q.alerta;
    const sug = Quotes.sugerencias(q);
    const estado = !al ? '<p class="muted" style="margin:0 0 10px">Elegí un precio y te aviso cuando alguna entidad llegue a ese valor o menos.</p>'
      : al.hit ? `<p class="note" style="border-style:solid;border-color:var(--ok);margin:0 0 10px"><b>Llegó:</b> ${esc(al.hit.nombre)} está a ${U.tc(al.hit.venta)}.</p>`
      : al.mejor ? `<p class="muted" style="margin:0 0 10px">Hoy el mejor ${al.soloMias ? 'de los tuyos ' : ''}es ${esc(al.mejor.nombre)} a ${U.tc(al.mejor.venta)}: faltan <b>${U.tc(al.falta)}</b> por dólar para tu objetivo.</p>` : '';
    return `<div class="card">
      <div class="card-head"><h3>🔔 Alerta de precio</h3>${al ? `<span class="badge ${al.hit ? 'ok' : 'muted'}">${al.hit ? 'Cumplida' : 'Esperando'}</span>` : ''}</div>
      ${estado}
      <form class="form" id="fAlerta">
        <label>Avisame si el dólar está a (o menos de)<input name="precio" inputmode="decimal" placeholder="${esc(sug[0] ? sug[0].v : '')}" value="${esc(a.precio || '')}"></label>
        ${sug.length ? `<div class="seg">${sug.map((x) => `<button type="button" data-sug="${x.v}">${esc(x.label)}: ${U.tc(x.v)}</button>`).join('')}</div>` : ''}
        <label class="check"><input type="checkbox" name="soloMias" ${a.soloMias !== false ? 'checked' : ''}> Sólo en mis entidades</label>
        <label class="check"><input type="checkbox" name="notif" ${a.notif ? 'checked' : ''}> Notificación en el celular o PC</label>
        <div class="btn-row"><button class="btn primary">Guardar alerta</button>${a.precio ? '<button class="btn" type="button" data-act="alertaOff">Quitar</button>' : ''}</div>
      </form>
      <p class="fine">El aviso se revisa cada vez que abrís la app o tocás Actualizar. Sin servidor no puede avisarte con la app cerrada (eso llega con Supabase + Cloudflare).</p>
    </div>`;
  }
  $('#v-dolar').addEventListener('click', async (e) => {
    const m = e.target.closest('[data-modo]');
    if (m) { await Repo.setSetting('modoPago', m.dataset.modo); if (Quotes.last) state.q = Quotes.view(Quotes.last); render(); return; }
    const sg = e.target.closest('[data-sug]');
    if (sg) { $('#fAlerta').precio.value = sg.dataset.sug; }
  });
  $('#v-dolar').addEventListener('submit', async (e) => {
    if (e.target.id !== 'fAlerta') return;
    e.preventDefault();
    const f = e.target, precio = numIn(f.precio.value);
    if (!(precio > 0)) { toast('Poné un precio válido'); return; }
    let notif = f.notif.checked;
    if (notif && 'Notification' in window && Notification.permission !== 'granted') {
      try { notif = (await Notification.requestPermission()) === 'granted'; } catch (err) { notif = false; }
      if (!notif) toast('El navegador no dio permiso para notificar: el aviso queda dentro de la app');
    }
    await Repo.setSetting('alerta', { precio, soloMias: f.soloMias.checked, notif, avisado: null });
    if (Quotes.last) state.q = Quotes.view(Quotes.last);
    render(); notifyAlert(); toast('Alerta guardada');
  });

  /* Notificación local (una vez por día como máximo) */
  async function notifyAlert() {
    const al = state.q?.alerta, a = Repo.settings().alerta;
    if (!al?.hit || !a?.notif || !('Notification' in window) || Notification.permission !== 'granted') return;
    const hoy = U.iso(new Date());
    if (a.avisado === hoy) return;
    const title = `Dólar a ${U.tc(al.hit.venta)} en ${al.hit.nombre}`;
    const body = `Llegó a tu objetivo de ${U.tc(al.precio)}. Abrí Mi Terreno para ver el ranking.`;
    try {
      const reg = navigator.serviceWorker && (await navigator.serviceWorker.getRegistration());
      if (reg) await reg.showNotification(title, { body, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', tag: 'alerta-dolar' });
      else new Notification(title, { body, icon: 'icons/icon-192.png' });
      await Repo.setSetting('alerta', { ...a, avisado: hoy });
    } catch (e) { console.warn('No se pudo notificar', e); }
  }

  /* ---------------- TERRENOS ---------------- */
  function renderTerrenos() {
    const el = $('#v-terrenos');
    const ts = Repo.terrenos(), a = Repo.activo();
    el.innerHTML = `<div class="toolbar"><h2 style="font-size:26px">Terrenos</h2><button class="btn earth" data-act="nuevo">+ Nuevo / simular</button></div>
      ${ts.length ? ts.map((t) => {
        const r = Calc.resumen(t);
        return `<div class="card">
          <div class="card-head"><div><h3>${esc(t.nombre)}</h3><div class="fine" style="margin:2px 0 0">${esc([t.desarrollador, t.ubicacion].filter(Boolean).join(' · ') || 'Sin datos extra')}</div></div>
            ${a && a.id === t.id ? '<span class="badge ok">Activo</span>' : ''}</div>
          <div class="bar"><i style="width:${(r.pct * 100).toFixed(1)}%"></i></div>
          <div class="stats" style="margin-top:12px">
            <div class="stat"><span>Cuotas</span><b>${r.pagadas}/${t.cuotasTotal}</b></div>
            <div class="stat"><span>${r.cuotaVariable ? 'Próx. cuota' : 'Cuota'}</span><b>${U.usd(r.siguiente ? r.siguiente.monto : t.cuotaMonto)}</b></div>
            <div class="stat"><span>Pagado</span><b>${U.usd(r.pagado)}</b></div>
            <div class="stat hl"><span>Falta</span><b>${U.usd(r.restante)}</b></div>
          </div>
          <p class="fine">${U.fmtMonth(r.inicio)} → ${U.fmtMonth(r.fin)} · ${U.duracion(t.cuotasTotal)}${t.anticipo ? ' · entrega ' + U.usd(t.anticipo) : ''} · total ${U.usd(r.total)}</p>
          <div class="btn-row" style="margin-top:12px">
            ${a && a.id === t.id ? '' : `<button class="btn primary" data-act="activar" data-id="${esc(t.id)}">Ver este</button>`}
            <button class="btn" data-act="editar" data-id="${esc(t.id)}">Editar</button>
            <button class="btn danger" data-act="borrarT" data-id="${esc(t.id)}">Borrar</button>
          </div></div>`;
      }).join('') : emptyLot()}`;
  }

  /* ---------------- BACKUP / AJUSTES ---------------- */
  function renderAjustes() {
    const st = Repo.settings();
    const u = Repo.getUser();
    const opts = Object.entries(C.entidades).filter(([, m]) => m.tipo === 'banco' || m.tipo === 'billetera');
    const canShare = !!(navigator.canShare && window.File);
    $('#v-ajustes').innerHTML = `
      <h2 style="font-size:26px">Backup y ajustes</h2>
      <div class="card">
        <div class="card-head"><h3>Copia de seguridad</h3>${st.dirty ? '<span class="badge">Cambios sin respaldar</span>' : '<span class="badge ok">Al día</span>'}</div>
        <p class="muted" style="margin:0 0 12px">Tus datos viven sólo en este navegador. Si cambiás o perdés el celular, o borrás datos del navegador, se pierden. Guardá el archivo en Drive, mail o WhatsApp.</p>
        <div class="btn-row">
          <button class="btn primary" data-act="export">Descargar backup</button>
          ${canShare ? '<button class="btn" data-act="share">Compartir…</button>' : ''}
          <button class="btn" data-act="copy">Copiar como texto</button>
        </div>
        <p class="fine">Último backup: ${st.lastBackup ? U.fmtDate(new Date(st.lastBackup)) + ' (' + U.ago(st.lastBackup) + ')' : 'nunca'}</p>
      </div>
      <div class="card">
        <h3>Restaurar</h3>
        <p class="muted" style="margin:6px 0 12px">Reemplaza todo lo de este dispositivo por el contenido del backup (incluye usuario y contraseña).</p>
        <div class="btn-row"><button class="btn" data-act="import">Elegir archivo .json</button><button class="btn" data-act="paste">Pegar texto</button></div>
      </div>
      <div class="card">
        <div class="switch-row"><div><h3>Ingreso con huella</h3>
          <p class="fine" style="margin:4px 0 0">${state.bioOk ? (Bio.enabled() ? 'Activado: se pide la huella cada vez que abrís la app.' : 'Usá la huella (o el rostro) del teléfono en lugar de la contraseña.') : Bio.supported() ? 'Este dispositivo no tiene un lector de huella disponible.' : 'Se activa con la app publicada en https (Cloudflare Pages).'}</p></div>
          ${state.bioOk ? `<button class="btn ${Bio.enabled() ? 'danger' : 'primary'}" data-act="${Bio.enabled() ? 'bioOff' : 'bioOn'}">${Bio.enabled() ? 'Desactivar' : 'Activar'}</button>` : ''}</div>
        <p class="fine">La huella la verifica el teléfono: la app nunca la ve ni la guarda. La contraseña sigue sirviendo como respaldo.</p>
      </div>
      <div class="card install">
        <img src="icons/icon-192.png" alt="">
        <div><h3>Instalar la app</h3><p class="fine" style="margin:2px 0 0">${PWA.installed ? 'Ya la estás usando instalada. ✓' : 'Ícono en el inicio del celular o en el escritorio de la PC, pantalla completa y funciona sin conexión.'}</p></div>
        ${PWA.installed ? '' : PWA.canPrompt ? '<div class="btn-row"><button class="btn primary" data-act="install">Instalar Mi Terreno</button></div>' : `<p class="note" style="grid-column:1/-1">${esc(PWA.manualSteps())}</p>`}
      </div>
      <div class="card">
        <h3>Tus entidades habituales</h3>
        <p class="muted" style="margin:6px 0 10px">Se marcan con ★ y se comparan primero.</p>
        <div class="form">${opts.map(([k, m]) => `<label class="check"><input type="checkbox" data-fav="${esc(k)}" ${st.favoritos.includes(k) ? 'checked' : ''}> ${esc(m.nombre)}</label>`).join('')}</div>
      </div>
      <div class="card">
        <h3>Cuenta</h3>
        <p class="muted" style="margin:6px 0 12px">Usuario: <b>${esc(u?.name || '')}</b></p>
        <div class="btn-row"><button class="btn" data-act="pass">Cambiar contraseña</button><button class="btn" data-act="logout">Cerrar sesión</button></div>
        <button class="link" data-act="wipe" style="color:var(--bad)">Borrar todos los datos de este dispositivo</button>
      </div>
      <p class="fine">Datos guardados en: ${esc(Repo.adapter.name === 'local' ? 'este dispositivo (localStorage)' : 'Supabase')}</p>`;
  }
  $('#v-ajustes').addEventListener('change', async (e) => {
    const c = e.target.closest('[data-fav]'); if (!c) return;
    const favs = new Set(Repo.settings().favoritos);
    c.checked ? favs.add(c.dataset.fav) : favs.delete(c.dataset.fav);
    await Repo.setSetting('favoritos', Array.from(favs));
    if (Quotes.last) state.q = Quotes.view(Quotes.last);
    toast('Preferencias guardadas');
  });

  /* ---------------- Hojas: pago ---------------- */
  function entidadOptions(sel) {
    const favs = Repo.settings().favoritos;
    const all = Object.entries(C.entidades).filter(([, m]) => m.tipo !== 'alternativa');
    const fav = all.filter(([k]) => favs.includes(k)), rest = all.filter(([k]) => !favs.includes(k));
    const o = ([k, m]) => `<option value="${esc(k)}" ${sel === k ? 'selected' : ''}>${esc(m.nombre)}</option>`;
    return `<option value="">— Sin indicar —</option><optgroup label="Mis entidades">${fav.map(o).join('')}</optgroup>
      <optgroup label="Otras">${rest.map(o).join('')}<option value="efectivo" ${sel === 'efectivo' ? 'selected' : ''}>Dólares que ya tenía</option></optgroup>`;
  }
  const quoteFor = (key) => state.q?.items.find((i) => i.key === key)?.venta || '';

  /* Números escritos a mano: "1.450,50", "1450.5" o "160" */
  const numIn = (v) => {
    const r = String(v ?? '').trim().replace(/\s|\$|US/g, '');
    if (!r) return null;
    const n = parseFloat(r.includes(',') ? r.replace(/\./g, '').replace(',', '.') : r);
    return Number.isFinite(n) ? n : NaN;
  };

  function sheetPago(t, n, pago) {
    const editing = !!pago;
    const cron = Calc.cronograma(t);
    const c = cron[n - 1];
    const ent = pago?.entidad ?? (state.q?.bestFav?.key || state.q?.best?.key || '');
    const p = pago || { nro: n, fecha: U.iso(new Date()), montoUSD: c ? c.falta : t.cuotaMonto, recargoUSD: '', tc: quoteFor(ent) || '', recibo: '', nota: '' };
    const maxCant = Calc.impagasDesde(t, n, 999).length || 1;
    openSheet(editing ? `Editar pago · cuota ${p.nro}` : 'Registrar pago', `
      <form class="form" id="fPago">
        <div class="row2">
          <label>${editing ? 'Cuota' : 'Desde la cuota'}<select name="nro">${cron.map((x) => `<option value="${x.n}" ${x.n === p.nro ? 'selected' : ''}>${x.n}/${t.cuotasTotal}${x.estado === 'pagada' && x.n !== p.nro ? ' ✓' : ''}</option>`).join('')}</select></label>
          ${editing ? `<label>Fecha de pago<input type="date" name="fecha" value="${esc(p.fecha)}" required></label>`
            : `<label>Cantidad de cuotas<select name="cant">${Array.from({ length: Math.min(maxCant, 24) }, (_, i) => `<option value="${i + 1}">${i + 1}${i ? ' cuotas' : ' cuota'}</option>`).join('')}</select></label>`}
        </div>
        ${editing ? '' : `<label>Fecha de pago<input type="date" name="fecha" value="${esc(p.fecha)}" required></label>`}
        <p class="hint" id="pVenc"></p>
        <div class="row2">
          <label><span id="lMonto">Monto (US$)</span><input name="monto" inputmode="decimal" value="${esc(p.montoUSD)}" required></label>
          <label>Dólar pagado ($)<input name="tc" inputmode="decimal" placeholder="Ej. ${esc(Math.round(quoteFor(ent) || 0) || '')}" value="${esc(p.tc ?? '')}"></label>
        </div>
        <label>Recargo / interés por atraso (US$)<input name="recargo" inputmode="decimal" placeholder="0" value="${esc(p.recargoUSD || '')}">
          <span class="hint">No descuenta del terreno: se suma aparte como recargo pagado.</span></label>
        <label>¿Dónde compraste los dólares?<select name="entidad">${entidadOptions(ent)}</select></label>
        <div class="row2">
          <label>N° de recibo<input name="recibo" placeholder="0001-000…" value="${esc(p.recibo || '')}"></label>
          <label>Nota<input name="nota" value="${esc(p.nota || '')}"></label>
        </div>
        <p class="note" id="pArs"></p>
        <p class="err" id="pErr"></p>
        <button class="btn primary block" type="submit" id="pOk">${editing ? 'Guardar cambios' : 'Guardar pago'}</button>
        ${editing ? '<button class="btn danger block" type="button" id="pDel">Borrar este pago</button>' : ''}
      </form>`, (b) => {
      const f = $('#fPago', b);
      let lastAuto = String(p.montoUSD);
      const sel = () => editing ? [cron[Number(f.nro.value) - 1]] : Calc.impagasDesde(t, Number(f.nro.value), Number(f.cant.value));
      const upd = (ev) => {
        const nro = Number(f.nro.value);
        if (!editing && (ev?.target === f.nro || ev?.target === f.cant)) {
          // cuotas máximas posibles desde la elegida
          const max = Math.min(Calc.impagasDesde(t, nro, 999).length || 1, 24), cur = Math.min(Number(f.cant.value), max);
          f.cant.innerHTML = Array.from({ length: max }, (_, i) => `<option value="${i + 1}" ${i + 1 === cur ? 'selected' : ''}>${i + 1}${i ? ' cuotas' : ' cuota'}</option>`).join('');
        }
        const lista = sel();
        const totalFalta = lista.reduce((s, x) => s + (x ? x.falta : 0), 0);
        if (!editing && (String(f.monto.value) === lastAuto || ev?.target === f.nro || ev?.target === f.cant)) { f.monto.value = String(totalFalta); lastAuto = f.monto.value; }
        const multi = !editing && lista.length > 1;
        $('#lMonto', b).textContent = multi ? 'Total (US$)' : 'Monto (US$)';
        f.monto.readOnly = multi;
        const desc = multi ? `Cuotas ${lista[0].n} a ${lista[lista.length - 1].n} · vencen del ${U.fmtDate(lista[0].venc)} al ${U.fmtDate(lista[lista.length - 1].venc)}`
          : `Vencimiento de la cuota ${nro}: ${U.fmtDate(Calc.vencimiento(t, nro))}`;
        const atr = f.fecha.value ? Calc.atraso(t, nro, f.fecha.value) : 0;
        $('#pVenc', b).innerHTML = esc(desc) + (atr ? ` · <b style="color:var(--warn)">${U.plural(atr, 'día')} de atraso</b>` : '');
        const m = numIn(f.monto.value), tc = numIn(f.tc.value), rec = numIn(f.recargo.value) || 0;
        $('#pArs', b).innerHTML = m && tc ? `Pagaste <b>${U.ars((m + rec) * tc)}</b> en pesos${rec ? ` (incluye ${U.usd(rec)} de recargo)` : ''}.` : 'Cargá el dólar pagado para llevar la cuenta en pesos.';
        $('#pOk', b).textContent = editing ? 'Guardar cambios' : multi ? `Guardar ${lista.length} cuotas` : 'Guardar pago';
      };
      f.addEventListener('input', upd);
      f.addEventListener('change', upd);
      f.entidad.addEventListener('change', () => { const v = quoteFor(f.entidad.value); if (v) { f.tc.value = v; upd(); } });
      upd();
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const err = $('#pErr', b);
        const monto = numIn(f.monto.value), tc = numIn(f.tc.value), rec = numIn(f.recargo.value);
        if (!(monto > 0)) { err.textContent = 'Poné un monto válido.'; return; }
        if (Number.isNaN(tc) || (tc !== null && !(tc > 0))) { err.textContent = 'El dólar pagado no es un número válido.'; return; }
        if (Number.isNaN(rec) || (rec !== null && rec < 0)) { err.textContent = 'El recargo no es un número válido.'; return; }
        const base = { fecha: f.fecha.value, tc, entidad: f.entidad.value || null, recibo: f.recibo.value.trim(), nota: f.nota.value.trim(), historico: false };
        if (editing) {
          await Repo.updatePago(t.id, pago.id, { ...base, nro: Number(f.nro.value), montoUSD: monto, recargoUSD: rec || 0 });
          closeSheet(); render(); toast('Pago actualizado'); return;
        }
        const lista = sel();
        const pagos = lista.length > 1
          ? lista.map((x, i) => ({ ...base, nro: x.n, montoUSD: x.falta, recargoUSD: i === 0 ? rec || 0 : 0, nota: base.nota || `Pago conjunto de ${lista.length} cuotas` }))
          : [{ ...base, nro: Number(f.nro.value), montoUSD: monto, recargoUSD: rec || 0 }];
        await Repo.addPagos(t.id, pagos);
        closeSheet(); render();
        toast(pagos.length > 1 ? `${pagos.length} cuotas registradas (${pagos[0].nro} a ${pagos[pagos.length - 1].nro})` : `Cuota ${pagos[0].nro} registrada`);
        if (Repo.settings().dirty) setTimeout(() => toast('Acordate de hacer un backup'), 2800);
      });
      const del = $('#pDel', b);
      del && del.addEventListener('click', async () => {
        if (await confirmSheet('Borrar pago', `¿Borrar el pago de la cuota ${pago.nro}?`, 'Borrar')) { await Repo.deletePago(t.id, pago.id); render(); toast('Pago borrado'); }
      });
    });
  }

  function sheetVerPago(t, n) {
    const c = Calc.cronograma(t)[n - 1];
    openSheet(`Cuota ${n}/${t.cuotasTotal}`, `
      <p class="muted" style="margin-top:0">Vencimiento ${U.fmtDate(c.venc)} · ${U.usd(c.monto)}</p>
      <ul class="list">${c.pagos.map((p) => {
        const atr = Calc.atraso(t, p.nro, p.fecha);
        return `<li><span class="dot paid"></span>
        <div><div class="t">${U.usd(p.montoUSD)}${p.recargoUSD ? ` + ${U.usd(p.recargoUSD)} recargo` : ''} · ${U.fmtDate(U.parse(p.fecha))}</div>
        <div class="s">${[atr && !p.historico && `${U.plural(atr, 'día')} de atraso`, p.recibo && 'Recibo ' + esc(p.recibo), p.tc && 'Dólar ' + U.tc(p.tc), p.tc && U.ars(p.tc * (p.montoUSD + (p.recargoUSD || 0))), p.entidad && esc(C.entidades[p.entidad]?.nombre || (p.entidad === 'efectivo' ? 'Dólares propios' : p.entidad)), p.nota && esc(p.nota)].filter(Boolean).join(' · ') || 'Sin detalle'}</div></div>
        <button class="btn" data-edit="${esc(p.id)}">Editar</button></li>`;
      }).join('')}</ul>
      ${c.pagos.some((p) => p.historico) ? '<p class="note">Esta cuota se cargó como pagada al iniciar la app. Editala si querés sumar el recibo o el dólar que pagaste.</p>' : ''}`, (b) => {
      b.addEventListener('click', (e) => {
        const x = e.target.closest('[data-edit]'); if (!x) return;
        sheetPago(t, n, c.pagos.find((p) => p.id === x.dataset.edit));
      });
    });
  }

  /* ---------------- Hoja: terreno nuevo / simulador / edición ---------------- */
  function sheetTerreno(t) {
    const editing = !!t;
    const d = t || { nombre: '', anticipo: '', cuotaMonto: '', cuotasTotal: '', primerVenc: U.iso(U.addMonths(new Date(new Date().getFullYear(), new Date().getMonth(), 10), 1)), operacion: '', desarrollador: '', ubicacion: '' };
    openSheet(editing ? 'Editar terreno' : 'Terreno nuevo', `
      <form class="form" id="fT">
        <label>Nombre<input name="nombre" placeholder="Ej. Lote 12 – Barrio Los Álamos" value="${esc(d.nombre)}"></label>
        <div class="row2">
          <label>Entrega (US$)<input name="anticipo" inputmode="decimal" placeholder="0" value="${esc(d.anticipo || '')}"></label>
          <label>Valor cuota (US$)<input name="cuota" inputmode="decimal" placeholder="160" value="${esc(d.cuotaMonto)}" required></label>
        </div>
        <div class="row2">
          <label>Cantidad de cuotas<input name="cuotas" inputmode="numeric" placeholder="57" value="${esc(d.cuotasTotal)}" required></label>
          <label>1er vencimiento<input type="date" name="inicio" value="${esc(d.primerVenc)}" required></label>
        </div>
        <div class="tramos">
          <div class="switch-row"><span class="kicker">¿La cuota cambia de valor?</span><button class="btn" type="button" id="tAdd" style="min-height:40px">+ Cambio de valor</button></div>
          <div id="tList"></div>
          <p class="hint" style="margin:0">Ej.: desde la cuota 30 pasa a US$ 180. Si el valor es fijo, dejalo vacío.</p>
        </div>
        <details><summary class="hint" style="cursor:pointer;padding:6px 0">Más datos (opcional)</summary>
          <div class="form" style="margin-top:8px">
            <label>N° de operación<input name="operacion" value="${esc(d.operacion || '')}"></label>
            <label>Desarrolladora / barrio<input name="desarrollador" value="${esc(d.desarrollador || '')}"></label>
            <label>Ubicación<input name="ubicacion" value="${esc(d.ubicacion || '')}"></label>
          </div></details>
        <div class="sim-out" id="simOut"></div>
        <p class="err" id="tErr"></p>
        <button class="btn primary block" type="submit">${editing ? 'Guardar cambios' : 'Guardar como terreno'}</button>
        ${editing ? '' : '<p class="fine" style="text-align:center">Si sólo querés hacer la cuenta, no hace falta guardar.</p>'}
      </form>`, (b) => {
      const f = $('#fT', b);
      const list = $('#tList', b);
      const addRow = (tr = { desde: '', monto: '' }) => {
        const row = document.createElement('div');
        row.className = 'tramo';
        row.innerHTML = `<label>Desde cuota<input data-k="desde" inputmode="numeric" value="${esc(tr.desde)}" placeholder="30"></label>
          <label>Nuevo valor (US$)<input data-k="monto" inputmode="decimal" value="${esc(tr.monto)}" placeholder="180"></label>
          <button class="icon-btn" type="button" aria-label="Quitar cambio" data-rm>✕</button>`;
        list.appendChild(row);
      };
      (d.tramos || []).forEach(addRow);
      $('#tAdd', b).addEventListener('click', () => { addRow(); upd(); });
      list.addEventListener('click', (e) => { if (e.target.closest('[data-rm]')) { e.target.closest('.tramo').remove(); upd(); } });
      const tramos = () => $$('.tramo', list).map((r) => ({ desde: parseInt($('[data-k=desde]', r).value, 10), monto: numIn($('[data-k=monto]', r).value) }))
        .filter((x) => x.desde > 1 && x.monto > 0).sort((a, b) => a.desde - b.desde);
      const nums = () => ({
        anticipo: parseFloat(String(f.anticipo.value).replace(',', '.')) || 0,
        cuota: parseFloat(String(f.cuota.value).replace(',', '.')) || 0,
        cuotas: parseInt(f.cuotas.value, 10) || 0,
        inicio: f.inicio.value,
        tramos: tramos()
      });
      const upd = () => {
        const s = Calc.simular(nums());
        const out = $('#simOut', b);
        if (!s.cuotas || !s.cuota) { out.innerHTML = '<p class="note">Completá cuota y cantidad para ver meses, años y total.</p>'; return; }
        out.innerHTML = `
          <div class="sim-total"><span>Total a pagar</span><b>${U.usd(s.total)}</b>
            <span>${s.anticipo ? U.usd(s.anticipo) + ' de entrega + ' : ''}${s.variable ? `${s.cuotas} cuotas (valor variable)` : `${s.cuotas} × ${U.usd(s.cuota)}`} = ${U.usd(s.totalCuotas)}</span></div>
          <div class="stats">
            <div class="stat"><span>Meses</span><b>${s.meses}</b></div>
            <div class="stat"><span>Duración</span><b style="font-size:18px;white-space:normal">${s.duracion}</b></div>
            <div class="stat"><span>Primera cuota</span><b style="font-size:18px">${U.fmtMonth(s.inicio)}</b></div>
            <div class="stat"><span>Última cuota</span><b style="font-size:18px">${U.fmtMonth(s.fin)}</b></div>
          </div>
          <div><div class="kicker" style="margin-bottom:6px">Abarca ${U.plural(s.aniosCalendario, 'año calendario', 'años calendario')}</div>
            <div class="years">${s.anios.map((a) => `<span>${a.anio}</span>`).join('')}</div></div>
          <table class="mini"><thead><tr><th>Año</th><th>Cuotas</th><th>US$</th>${state.q?.best ? '<th>≈ $ hoy</th>' : ''}</tr></thead>
            <tbody>${s.anios.map((a) => `<tr><td>${a.anio}</td><td>${a.cuotas}</td><td class="nowrap">${U.usd(a.usd)}</td>${state.q?.best ? `<td class="nowrap">${U.ars(a.usd * state.q.best.venta)}</td>` : ''}</tr>`).join('')}</tbody></table>`;
      };
      f.addEventListener('input', upd); upd();
      f.addEventListener('submit', async (e) => {
        e.preventDefault();
        const n = nums();
        if (!(n.cuota > 0) || !(n.cuotas > 0) || !n.inicio) { $('#tErr', b).textContent = 'Completá valor de cuota, cantidad y primer vencimiento.'; return; }
        if (n.tramos.some((x) => x.desde > n.cuotas)) { $('#tErr', b).textContent = 'Un cambio de valor empieza después de la última cuota.'; return; }
        const data = { nombre: f.nombre.value.trim() || `Terreno ${Repo.terrenos().length + 1}`, anticipo: n.anticipo, cuotaMonto: n.cuota, cuotasTotal: n.cuotas, tramos: n.tramos,
          primerVenc: n.inicio, operacion: f.operacion.value.trim(), desarrollador: f.desarrollador.value.trim(), ubicacion: f.ubicacion.value.trim() };
        if (editing) await Repo.updateTerreno(t.id, data); else await Repo.addTerreno(data);
        closeSheet(); toast(editing ? 'Terreno actualizado' : 'Terreno agregado'); go(editing ? state.view : 'inicio');
      });
    });
  }

  function sheetManual(key) {
    const m = C.entidades[key] || { nombre: key };
    const cur = Repo.settings().manual?.[key];
    openSheet(`Dólar en ${m.nombre}`, `
      <form class="form" id="fM">
        <label>Precio de venta (lo que pagás por US$ 1)<input name="v" inputmode="decimal" placeholder="Ej. 1455,50" value="${cur ? esc(cur.venta) : ''}" required></label>
        <p class="hint">Abrí la app o el homebanking de ${esc(m.nombre)}, entrá a comprar dólares y copiá el precio de venta. Tu valor reemplaza al de la fuente hasta que llegue uno más nuevo.</p>
        <button class="btn primary block">Guardar</button>
        ${cur ? '<button class="btn danger block" type="button" id="mDel">Quitar valor</button>' : ''}
      </form>`, (b) => {
      $('#fM', b).addEventListener('submit', async (e) => {
        e.preventDefault();
        const raw = String(e.target.v.value).trim();
        const v = parseFloat(raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw);
        if (!(v > 0)) return;
        await Quotes.setManual(key, v); state.q = Quotes.view(Quotes.last); closeSheet(); render(); toast('Cotización guardada');
      });
      const d = $('#mDel', b);
      d && d.addEventListener('click', async () => { await Quotes.setManual(key, null); state.q = Quotes.view(Quotes.last); closeSheet(); render(); });
    });
  }

  /* ---------------- Backup ---------------- */
  const fileName = () => `mi-terreno-backup-${U.iso(new Date())}.json`;
  async function doExport() {
    const blob = new Blob([Repo.exportJson()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = fileName();
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    await Repo.markBackup(); render(); toast('Backup descargado');
  }
  async function doShare() {
    const file = new File([Repo.exportJson()], fileName(), { type: 'application/json' });
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      try { await navigator.share({ files: [file], title: 'Backup Mi Terreno' }); await Repo.markBackup(); render(); toast('Backup compartido'); }
      catch (e) { if (e.name !== 'AbortError') toast('No se pudo compartir'); }
    } else doExport();
  }
  async function doCopy() {
    try { await navigator.clipboard.writeText(Repo.exportJson()); await Repo.markBackup(); render(); toast('Copiado: pegalo en una nota o mail'); }
    catch (e) { toast('El navegador no dejó copiar. Usá "Descargar".'); }
  }
  async function doImportText(text) {
    try {
      await Repo.importJson(text);
      toast('Backup restaurado');
      Auth.logout(); closeSheet(); showAuth();
    } catch (e) { toast(e.message); }
  }
  $('#fileImport').addEventListener('change', async (e) => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f) return;
    const text = await f.text();
    if (Repo.terrenos().length && !(await confirmSheet('Restaurar backup', 'Se reemplazarán los datos de este dispositivo por los del archivo.', 'Restaurar', false))) return;
    doImportText(text);
  });
  function sheetPaste() {
    openSheet('Pegar backup', `<form class="form" id="fP"><label>Contenido del backup<textarea name="t" rows="8" required placeholder='{"app":"mi-terreno", …}'></textarea></label>
      <button class="btn primary block">Restaurar</button></form>`, (b) => {
      $('#fP', b).addEventListener('submit', (e) => { e.preventDefault(); doImportText(e.target.t.value); });
    });
  }
  function sheetPass() {
    openSheet('Cambiar contraseña', `<form class="form" id="fPw">
      <label>Contraseña actual<input type="password" name="a" required autocomplete="current-password"></label>
      <label>Nueva contraseña<input type="password" name="b" required minlength="4" autocomplete="new-password"></label>
      <p class="err" id="pwErr"></p><button class="btn primary block">Guardar</button></form>`, (b) => {
      $('#fPw', b).addEventListener('submit', async (e) => {
        e.preventDefault();
        if (await Auth.changePassword(e.target.a.value, e.target.b.value)) { closeSheet(); toast('Contraseña cambiada'); }
        else $('#pwErr', b).textContent = 'La contraseña actual no es correcta.';
      });
    });
  }

  /* ---------------- Acciones (delegadas) ---------------- */
  document.addEventListener('click', async (e) => {
    const g = e.target.closest('[data-go2]'); if (g) { go(g.dataset.go2); return; }
    const b = e.target.closest('[data-act]'); if (!b || $('#app').hidden) return;
    const t = Repo.activo();
    switch (b.dataset.act) {
      case 'pagar': t && sheetPago(t, Number(b.dataset.n)); break;
      case 'verpago': t && sheetVerPago(t, Number(b.dataset.n)); break;
      case 'refresh': loadQuotes(true); break;
      case 'manual': sheetManual(b.dataset.key); break;
      case 'nuevo': sheetTerreno(); break;
      case 'editar': sheetTerreno(Repo.terreno(b.dataset.id)); break;
      case 'activar': await Repo.setActivo(b.dataset.id); go('inicio'); break;
      case 'borrarT': {
        const x = Repo.terreno(b.dataset.id);
        if (await confirmSheet('Borrar terreno', `Se borra "${x.nombre}" con todos sus pagos. Te conviene hacer un backup antes.`, 'Borrar terreno')) { await Repo.deleteTerreno(x.id); render(); toast('Terreno borrado'); }
        break;
      }
      case 'install':
        if (PWA.canPrompt) { if (await PWA.install()) toast('¡Instalada! Buscá el ícono de Mi Terreno'); }
        else openSheet('Instalar la app', `<p>${esc(PWA.manualSteps())}</p>`);
        break;
      case 'hideInstall': await Repo.setSetting('hideInstall', true); render(); break;
      case 'update': PWA.update(); break;
      case 'alertaOff': await Repo.setSetting('alerta', null); if (Quotes.last) state.q = Quotes.view(Quotes.last); render(); toast('Alerta quitada'); break;
      case 'bioOn':
        try { await Bio.enable(); toast('Huella activada'); render(); }
        catch (e) { toast(Bio.errorText(e)); }
        break;
      case 'bioOff':
        if (await confirmSheet('Desactivar huella', 'Vas a ingresar sólo con usuario y contraseña.', 'Desactivar')) { await Bio.disable(); render(); toast('Huella desactivada'); }
        break;
      case 'export': doExport(); break;
      case 'share': doShare(); break;
      case 'copy': doCopy(); break;
      case 'import': $('#fileImport').click(); break;
      case 'paste': sheetPaste(); break;
      case 'pass': sheetPass(); break;
      case 'logout': Auth.logout(); showAuth(); break;
      case 'wipe':
        if (await confirmSheet('Borrar todo', 'Se eliminan usuario, terrenos y pagos de este dispositivo. No se puede deshacer si no tenés backup.', 'Borrar todo')) {
          await Repo.wipe(); Auth.logout(); showAuth();
        }
        break;
    }
  });

  /* ---------------- Versión y novedades ---------------- */
  function paintVersion() { $$('[data-ver]').forEach((b) => { b.textContent = `Mi Terreno ${VER}`; b.title = 'Ver novedades'; }); }
  document.addEventListener('click', (e) => {
    if (!e.target.closest('[data-ver]')) return;
    const log = self.APP_CHANGELOG || [];
    openSheet(`Versión ${VER}`, log.map((r) => `<h3 style="margin:10px 0 4px">v${esc(r.v)} <span class="fine">· ${esc(U.fmtDate(U.parse(r.fecha)))}</span></h3>
      <ul class="cl">${r.cambios.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>`).join('') || '<p>Sin novedades.</p>');
  });
  document.addEventListener('pwa-change', () => { if (!$('#app').hidden) render(); });
  document.addEventListener('pwa-installed', () => toast('App instalada'));
  document.addEventListener('pwa-update', () => { state.update = true; if (!$('#app').hidden) render(); toast('Hay una versión nueva: tocá el aviso en Inicio'); });

  /* ---------------- Cotizaciones ---------------- */
  async function loadQuotes(force) {
    state.qLoading = true; if (state.view === 'dolar') render();
    try { state.q = await Quotes.load(force); }
    catch (e) { console.warn(e); }
    state.qLoading = false;
    if (!$('#app').hidden) render();
    notifyAlert();
    if (force && state.q?.items?.length) toast('Cotizaciones actualizadas');
  }

  /* ---------------- Arranque ---------------- */
  async function startApp() {
    $('#auth').hidden = true; $('#app').hidden = false;
    await Repo.ensureSeed();
    const c = Quotes.cached(); if (c) state.q = Quotes.view(c);
    go(location.hash.slice(1) || 'inicio', false);
    loadQuotes(false);
  }

  (async function boot() {
    await Repo.init();
    state.bioOk = await Bio.available();
    paintVersion();
    // Con huella activada se pide la huella cada vez que se abre la app
    const logged = Auth.hasUser() && (Bio.enabled() ? Auth.isTabSession() : Auth.isLogged());
    if (logged) startApp();
    else {
      showAuth();
      if (Auth.hasUser() && Bio.enabled() && state.bioOk) setTimeout(bioLogin, 250); // en iPhone puede requerir tocar el botón
    }
  })();
})();
