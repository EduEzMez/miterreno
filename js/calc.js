/* Cálculos del plan de cuotas (sin DOM, fácil de testear o mover al backend) */
(function () {
  const { U } = App;

  /* Fecha de vencimiento de la cuota n (1..N) */
  const vencimiento = (t, n) => U.addMonths(U.parse(t.primerVenc), n - 1);

  /* Valor de la cuota n: el base o el del último tramo que empieza en o antes de n.
     tramos = [{ desde: 30, monto: 180 }, ...]  (cambios de valor del plan) */
  function montoDe(t, n) {
    let m = Number(t.cuotaMonto) || 0;
    for (const tr of (t.tramos || []).slice().sort((a, b) => a.desde - b.desde)) if (n >= tr.desde) m = Number(tr.monto) || m;
    return m;
  }
  const totalPlan = (t) => { let s = 0; for (let n = 1; n <= t.cuotasTotal; n++) s += montoDe(t, n); return s; };

  /* Cronograma completo con estado de cada cuota */
  function cronograma(t, hoy = U.today()) {
    const pagadas = new Map();
    for (const p of t.pagos) pagadas.set(p.nro, (pagadas.get(p.nro) || []).concat(p));
    let proximaMarcada = false;
    const out = [];
    for (let n = 1; n <= t.cuotasTotal; n++) {
      const venc = vencimiento(t, n);
      const monto = montoDe(t, n);
      const pagos = pagadas.get(n) || [];
      const pagadoUSD = pagos.reduce((s, p) => s + (Number(p.montoUSD) || 0), 0);
      const recargoUSD = pagos.reduce((s, p) => s + (Number(p.recargoUSD) || 0), 0);
      let estado;
      if (pagadoUSD >= monto - 0.005) estado = 'pagada';
      else if (venc < hoy) estado = 'vencida';
      else if (!proximaMarcada) { estado = 'proxima'; proximaMarcada = true; }
      else estado = 'pendiente';
      out.push({ n, venc, monto, estado, pagos, pagadoUSD, recargoUSD, falta: Math.max(0, monto - pagadoUSD), parcial: pagadoUSD > 0 && estado !== 'pagada' });
    }
    return out;
  }

  /* Próximas cuotas sin pagar a partir de n (para pagar varias juntas) */
  function impagasDesde(t, n, cant) {
    return cronograma(t).filter((c) => c.n >= n && c.estado !== 'pagada').slice(0, cant);
  }

  /* Días de atraso de un pago respecto del vencimiento de su cuota */
  function atraso(t, nro, fechaIso) {
    const d = U.daysBetween(vencimiento(t, nro), U.parse(fechaIso));
    return d > 0 ? d : 0;
  }

  function resumen(t, hoy = U.today()) {
    const cron = cronograma(t, hoy);
    const plan = totalPlan(t);
    const anticipo = Number(t.anticipo) || 0;
    const total = anticipo + plan;
    const pagadoCuotas = t.pagos.reduce((s, p) => s + (Number(p.montoUSD) || 0), 0);
    const recargos = t.pagos.reduce((s, p) => s + (Number(p.recargoUSD) || 0), 0);
    const pagado = anticipo + pagadoCuotas;
    const restante = Math.max(0, total - pagado);
    const pagadas = cron.filter((c) => c.estado === 'pagada').length;
    const vencidas = cron.filter((c) => c.estado === 'vencida');
    const siguiente = vencidas[0] || cron.find((c) => c.estado === 'proxima') || null;
    const conTC = t.pagos.filter((p) => p.tc);
    const arsGastado = conTC.reduce((s, p) => s + ((Number(p.montoUSD) || 0) + (Number(p.recargoUSD) || 0)) * p.tc, 0);
    const usdConTC = conTC.reduce((s, p) => s + (Number(p.montoUSD) || 0) + (Number(p.recargoUSD) || 0), 0);
    const tcPromedio = usdConTC ? arsGastado / usdConTC : null;
    const fin = vencimiento(t, t.cuotasTotal);
    const restantesN = t.cuotasTotal - pagadas;
    const montos = new Set(cron.map((c) => c.monto));
    return {
      cron, total, totalPlan: plan, pagado, pagadoCuotas, recargos, restante, pagadas, restantesN, vencidas, siguiente,
      pct: total ? pagado / total : 0, fin, inicio: vencimiento(t, 1), arsGastado, tcPromedio, cuotasConTC: conTC.length,
      diasAlVenc: siguiente ? U.daysBetween(hoy, siguiente.venc) : null,
      cuotaVariable: montos.size > 1, proximoMonto: siguiente ? siguiente.falta : 0
    };
  }

  /* Simulador de un terreno nuevo */
  function simular({ anticipo = 0, cuota = 0, cuotas = 0, inicio, tramos = [] }) {
    anticipo = Math.max(0, Number(anticipo) || 0);
    cuota = Math.max(0, Number(cuota) || 0);
    cuotas = Math.max(0, Math.floor(Number(cuotas) || 0));
    const t = { cuotaMonto: cuota, tramos, cuotasTotal: cuotas };
    const start = inicio ? U.parse(inicio) : U.today();
    const fin = cuotas ? U.addMonths(start, cuotas - 1) : start;
    const porAnio = new Map();
    let totalCuotas = 0;
    for (let i = 0; i < cuotas; i++) {
      const y = U.addMonths(start, i).getFullYear();
      const m = montoDe(t, i + 1);
      totalCuotas += m;
      const a = porAnio.get(y) || { cuotas: 0, usd: 0 };
      a.cuotas++; a.usd += m;
      porAnio.set(y, a);
    }
    const anios = Array.from(porAnio.entries()).map(([anio, a]) => ({ anio, ...a }));
    return {
      anticipo, cuota, cuotas, inicio: start, fin,
      meses: cuotas, duracion: U.duracion(cuotas),
      totalCuotas, total: anticipo + totalCuotas,
      anios, aniosCalendario: anios.length, variable: (tramos || []).length > 0
    };
  }

  App.Calc = { vencimiento, montoDe, totalPlan, cronograma, impagasDesde, atraso, resumen, simular };
})();
