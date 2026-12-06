/* Cálculos del plan de cuotas (sin DOM, fácil de testear o mover al backend) */
(function () {
  const { U } = App;

  /* Fecha de vencimiento de la cuota n (1..N) */
  const vencimiento = (t, n) => U.addMonths(U.parse(t.primerVenc), n - 1);

  /* Cronograma completo con estado de cada cuota */
  function cronograma(t, hoy = U.today()) {
    const pagadas = new Map();
    for (const p of t.pagos) pagadas.set(p.nro, (pagadas.get(p.nro) || []).concat(p));
    let proximaMarcada = false;
    const out = [];
    for (let n = 1; n <= t.cuotasTotal; n++) {
      const venc = vencimiento(t, n);
      const pagos = pagadas.get(n) || [];
      const pagadoUSD = pagos.reduce((s, p) => s + (Number(p.montoUSD) || 0), 0);
      let estado;
      if (pagadoUSD >= t.cuotaMonto - 0.005) estado = 'pagada';
      else if (venc < hoy) estado = 'vencida';
      else if (!proximaMarcada) { estado = 'proxima'; proximaMarcada = true; }
      else estado = 'pendiente';
      out.push({ n, venc, estado, pagos, pagadoUSD, parcial: pagadoUSD > 0 && estado !== 'pagada' });
    }
    return out;
  }

  function resumen(t, hoy = U.today()) {
    const cron = cronograma(t, hoy);
    const totalPlan = t.cuotasTotal * t.cuotaMonto;
    const total = (Number(t.anticipo) || 0) + totalPlan;
    const pagadoCuotas = t.pagos.reduce((s, p) => s + (Number(p.montoUSD) || 0), 0);
    const pagado = (Number(t.anticipo) || 0) + pagadoCuotas;
    const restante = Math.max(0, total - pagado);
    const pagadas = cron.filter((c) => c.estado === 'pagada').length;
    const vencidas = cron.filter((c) => c.estado === 'vencida');
    const siguiente = vencidas[0] || cron.find((c) => c.estado === 'proxima') || null;
    const conTC = t.pagos.filter((p) => p.tc);
    const arsGastado = conTC.reduce((s, p) => s + p.montoUSD * p.tc, 0);
    const tcPromedio = conTC.length ? arsGastado / conTC.reduce((s, p) => s + p.montoUSD, 0) : null;
    const fin = vencimiento(t, t.cuotasTotal);
    const restantesN = t.cuotasTotal - pagadas;
    return {
      cron, total, totalPlan, pagado, pagadoCuotas, restante, pagadas, restantesN, vencidas, siguiente,
      pct: total ? pagado / total : 0, fin, inicio: vencimiento(t, 1), arsGastado, tcPromedio, cuotasConTC: conTC.length,
      diasAlVenc: siguiente ? U.daysBetween(hoy, siguiente.venc) : null
    };
  }

  /* Simulador de un terreno nuevo */
  function simular({ anticipo = 0, cuota = 0, cuotas = 0, inicio }) {
    anticipo = Math.max(0, Number(anticipo) || 0);
    cuota = Math.max(0, Number(cuota) || 0);
    cuotas = Math.max(0, Math.floor(Number(cuotas) || 0));
    const start = inicio ? U.parse(inicio) : U.today();
    const fin = cuotas ? U.addMonths(start, cuotas - 1) : start;
    const porAnio = new Map();
    for (let i = 0; i < cuotas; i++) {
      const y = U.addMonths(start, i).getFullYear();
      porAnio.set(y, (porAnio.get(y) || 0) + 1);
    }
    const anios = Array.from(porAnio.entries()).map(([anio, n]) => ({ anio, cuotas: n, usd: n * cuota }));
    return {
      anticipo, cuota, cuotas, inicio: start, fin,
      meses: cuotas, duracion: U.duracion(cuotas),
      totalCuotas: cuotas * cuota, total: anticipo + cuotas * cuota,
      anios, aniosCalendario: anios.length
    };
  }

  App.Calc = { vencimiento, cronograma, resumen, simular };
})();
