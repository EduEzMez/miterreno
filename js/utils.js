/* Utilidades: formato, fechas locales, escape de HTML, ids */
(function () {
  const U = {};

  U.esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

  U.uid = () => (crypto.randomUUID ? crypto.randomUUID() : 'id-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 8));

  const nfUSD = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  const nfARS = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 0, maximumFractionDigits: 0 });
  const nfTC = new Intl.NumberFormat('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  U.usd = (n) => 'US$ ' + nfUSD.format(Number(n) || 0);
  U.ars = (n) => '$ ' + nfARS.format(Math.round(Number(n) || 0));
  U.tc = (n) => '$ ' + nfTC.format(Number(n) || 0);

  /* Fechas siempre en hora local (YYYY-MM-DD) para no correr un día por UTC */
  U.parse = (s) => { const [y, m, d] = String(s).split('-').map(Number); return new Date(y, (m || 1) - 1, d || 1); };
  U.iso = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  U.today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  U.addMonths = (date, n) => {
    const d = new Date(date.getFullYear(), date.getMonth() + n, 1);
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
    d.setDate(Math.min(date.getDate(), last));
    return d;
  };
  U.daysBetween = (a, b) => Math.round((b - a) / 86400000);

  const MES = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];
  const MES_L = ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'];
  U.mes = (d) => MES[d.getMonth()];
  U.mesLargo = (d) => MES_L[d.getMonth()];
  U.fmtDate = (d) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}/${d.getFullYear()}`;
  U.fmtMonth = (d) => `${MES[d.getMonth()]} ${d.getFullYear()}`;
  U.ago = (ts) => {
    const m = Math.round((Date.now() - ts) / 60000);
    if (m < 1) return 'recién';
    if (m < 60) return `hace ${m} min`;
    const h = Math.round(m / 60);
    if (h < 24) return `hace ${h} h`;
    return `hace ${Math.round(h / 24)} d`;
  };
  U.plural = (n, s, p) => `${n} ${n === 1 ? s : (p || s + 's')}`;
  U.duracion = (meses) => {
    const a = Math.floor(meses / 12), m = meses % 12;
    if (!a) return U.plural(m, 'mes', 'meses');
    if (!m) return U.plural(a, 'año');
    return `${U.plural(a, 'año')} y ${U.plural(m, 'mes', 'meses')}`;
  };

  U.$ = (sel, root = document) => root.querySelector(sel);
  U.$$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

  App.U = U;
})();
