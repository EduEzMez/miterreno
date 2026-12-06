/* =========================================================
   Cotizaciones del dólar (precio de VENTA al público = lo que pagás vos)
   Fuentes: proxy propio en Cloudflare -> CriptoYa -> DolarApi
   Mercado Pago no publica API: si la fuente no lo trae, se carga a mano
   desde la app (queda guardado con fecha y se avisa si está viejo).
   ========================================================= */
(function () {
  const { config: C, U, Repo } = App;
  const CACHE = 'mi-terreno:quotes';

  async function getJson(url, ms = 9000) {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), ms);
    try {
      const r = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return await r.json();
    } finally { clearTimeout(t); }
  }

  const num = (v) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? n : null; };

  function normBancos(raw) {
    const out = [];
    if (!raw || typeof raw !== 'object') return out;
    for (const [key, v] of Object.entries(raw)) {
      if (!v || typeof v !== 'object') continue;
      const venta = num(v.ask) ?? num(v.totalAsk);
      if (!venta) continue;
      const meta = C.entidades[key] || { nombre: key, tipo: 'casa' };
      out.push({
        key, nombre: meta.nombre, tipo: meta.tipo, venta,
        ventaTotal: num(v.totalAsk), compra: num(v.bid) ?? num(v.totalBid),
        time: v.time ? Number(v.time) * (v.time < 1e12 ? 1000 : 1) : null, fuente: 'CriptoYa'
      });
    }
    return out;
  }

  function normDolares(raw) {
    const map = { bolsa: 'alt-mep', cripto: 'alt-cripto', blue: 'alt-blue', oficial: 'alt-oficial' };
    const out = [];
    for (const d of Array.isArray(raw) ? raw : []) {
      const key = map[d.casa];
      const venta = num(d.venta);
      if (!key || !venta) continue;
      const meta = C.entidades[key];
      out.push({ key, nombre: meta.nombre, tipo: 'alternativa', info: meta.info, venta, compra: num(d.compra),
        time: d.fechaActualizacion ? Date.parse(d.fechaActualizacion) : null, fuente: 'DolarApi' });
    }
    return out;
  }

  function applyManual(items) {
    const manual = Repo.settings().manual || {};
    for (const [key, m] of Object.entries(manual)) {
      if (!m || !num(m.venta)) continue;
      if (items.some((i) => i.key === key && !i.manual)) continue; // la fuente ya lo trae
      const meta = C.entidades[key] || { nombre: key, tipo: 'billetera' };
      const viejo = Date.now() - m.at > 20 * 3600 * 1000;
      items.push({ key, nombre: meta.nombre, tipo: meta.tipo, venta: Number(m.venta), time: m.at, manual: true, viejo, fuente: 'Cargado por vos' });
    }
    return items;
  }

  async function fetchAll() {
    const errors = [];
    let bancos = null, dolares = null;
    const isHttp = /^https?:$/.test(location.protocol);

    if (isHttp) {
      try {
        const p = await getJson(C.quotes.proxy, 7000);
        bancos = p.bancos || null; dolares = p.dolares || null;
      } catch (e) { /* sin proxy: se va directo */ }
    }
    if (!bancos) { try { bancos = await getJson(C.quotes.bancos); } catch (e) { errors.push('Bancos: ' + e.message); } }
    if (!dolares) { try { dolares = await getJson(C.quotes.dolares); } catch (e) { errors.push('Referencias: ' + e.message); } }

    const items = normBancos(bancos).concat(normDolares(dolares));
    return { at: Date.now(), items, errors };
  }

  const Quotes = {
    last: null,

    cached() {
      try { const c = JSON.parse(localStorage.getItem(CACHE) || 'null'); return c && c.items ? c : null; } catch (e) { return null; }
    },

    async load(force = false) {
      const c = this.cached();
      if (!force && c && Date.now() - c.at < C.quotes.cacheMinutes * 60000) { this.last = c; return this.view(c); }
      const fresh = await fetchAll();
      if (fresh.items.length) {
        try { localStorage.setItem(CACHE, JSON.stringify(fresh)); } catch (e) {}
        this.last = fresh;
        await this.snapshot(fresh);
      } else if (c) {
        this.last = { ...c, errors: fresh.errors, stale: true };
      } else {
        this.last = fresh;
      }
      return this.view(this.last);
    },

    /* Devuelve la lista con manuales aplicados y rankings */
    view(src) {
      const items = applyManual((src.items || []).map((i) => ({ ...i }))).sort((a, b) => a.venta - b.venta);
      const favs = Repo.settings().favoritos || [];
      const compras = items.filter((i) => i.tipo === 'banco' || i.tipo === 'billetera');
      const best = compras[0] || null;
      const favItems = compras.filter((i) => favs.includes(i.key));
      const bestFav = favItems[0] || null;
      const worstFav = favItems[favItems.length - 1] || null;
      return { ...src, items, compras, best, bestFav, worstFav, favs };
    },

    async snapshot(src) {
      const v = this.view(src);
      if (!v.best) return;
      const favs = {};
      for (const i of v.compras) if (v.favs.includes(i.key)) favs[i.key] = i.venta;
      await Repo.saveQuoteSnapshot({ d: U.iso(new Date()), best: { key: v.best.key, venta: v.best.venta }, favs });
    },

    async setManual(key, venta) {
      const manual = { ...(Repo.settings().manual || {}) };
      if (venta) manual[key] = { venta: Number(venta), at: Date.now() }; else delete manual[key];
      await Repo.setSetting('manual', manual);
      if (this.last) await this.snapshot(this.last);
    }
  };

  App.Quotes = Quotes;
})();
