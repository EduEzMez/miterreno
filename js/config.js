/* =========================================================
   Configuración global de Mi Terreno
   - Entidades donde comprar dólares
   - Fuentes de cotización
   - Datos iniciales (tu lote 30 BN 26)
   - Backend de datos: 'local' hoy, 'supabase' a futuro
   ========================================================= */
window.App = window.App || {};

App.config = {
  version: 1,
  storageKey: 'mi-terreno:v1',

  /* Cambiar a 'supabase' cuando esté la base (ver db/schema.sql y js/storage.js) */
  backend: 'local',
  supabase: { url: '', anonKey: '' },

  /* Fuentes de cotización, en orden de intento.
     1) Función propia de Cloudflare Pages (functions/api/cotizaciones.js): evita CORS y cachea.
     2) CriptoYa directo (bancos y billeteras).
     3) DolarApi (oficial, MEP, blue, cripto) como respaldo y "alternativas". */
  quotes: {
    proxy: '/api/cotizaciones',
    bancos: 'https://criptoya.com/api/bancostodos',
    dolares: 'https://dolarapi.com/v1/dolares',
    cacheMinutes: 10,
    maxAgeDays: 4,      // más viejo que esto no entra al ranking (cubre fines de semana largos)
    maxDesvio: 0.03,    // ±3% de la mediana de los bancos = dato dudoso
    historyDays: 180
  },

  /* Tus entidades habituales (se marcan con ★ y se pueden cambiar en Backup → Preferencias) */
  favoritosDefault: ['icbc', 'brubank', 'bna', 'mercadopago'],

  /* Cómo pagás la cuota: 'transferencia' (dólares en cuenta) o 'efectivo' (billete).
     Con transferencia se suma el MEP al ranking, porque llega a tu cuenta en dólares. */
  modoPagoDefault: 'transferencia',

  /* Catálogo de entidades. key = clave en CriptoYa. tipo: banco | billetera | casa | alternativa */
  entidades: {
    icbc:        { nombre: 'ICBC', tipo: 'banco' },
    brubank:     { nombre: 'Brubank', tipo: 'banco' },
    bna:         { nombre: 'Banco Nación', tipo: 'banco' },
    mercadopago: { nombre: 'Mercado Pago', tipo: 'billetera', manual: true, soloPropias: true },
    bapro:       { nombre: 'Banco Provincia', tipo: 'banco' },
    ciudad:      { nombre: 'Banco Ciudad', tipo: 'banco' },
    galicia:     { nombre: 'Galicia', tipo: 'banco' },
    santander:   { nombre: 'Santander', tipo: 'banco' },
    bbva:        { nombre: 'BBVA', tipo: 'banco' },
    macro:       { nombre: 'Macro', tipo: 'banco' },
    hsbc:        { nombre: 'HSBC', tipo: 'banco' },
    patagonia:   { nombre: 'Banco Patagonia', tipo: 'banco' },
    supervielle: { nombre: 'Supervielle', tipo: 'banco' },
    hipotecario: { nombre: 'Hipotecario', tipo: 'banco' },
    rebanking:   { nombre: 'Reba', tipo: 'banco' },
    naranjax:    { nombre: 'Naranja X', tipo: 'billetera' },
    prex:        { nombre: 'Prex', tipo: 'billetera' },
    balanz:      { nombre: 'Balanz', tipo: 'billetera' },
    dolariol:    { nombre: 'Dolariol', tipo: 'casa' },
    buendolar:   { nombre: 'Buendólar', tipo: 'casa' },
    plus:        { nombre: 'Plus Cambio', tipo: 'casa' },
    cambioposadas:{ nombre: 'Cambio Posadas', tipo: 'casa' },
    cambioar:    { nombre: 'CambioAR', tipo: 'casa' },
    dolaria:     { nombre: 'Dolaria', tipo: 'casa' },
    cambiosroca: { nombre: 'Cambios Roca', tipo: 'casa' },
    davsa:       { nombre: 'Davsa', tipo: 'casa' },
    globalcambio:{ nombre: 'Global Cambio', tipo: 'casa' },
    cambiodieza: { nombre: 'Cambio Dieza', tipo: 'casa' },
    plazacambio: { nombre: 'Plaza Cambio', tipo: 'casa' },
    triacambio:  { nombre: 'Tria Cambio', tipo: 'casa' },
    /* Alternativas (DolarApi) — no son "dólar billete en tu banco" */
    'alt-mep':     { nombre: 'Dólar MEP', tipo: 'alternativa', info: 'Vía bonos desde el homebanking o un broker. Puede tardar 1 día hábil y tener comisión.' },
    'alt-cripto':  { nombre: 'Dólar cripto (USDT)', tipo: 'alternativa', info: 'Stablecoin, no dólar billete. Hay que pasarlo a dólares.' },
    'alt-blue':    { nombre: 'Dólar blue', tipo: 'alternativa', info: 'Mercado informal. Sólo como referencia.' },
    'alt-oficial': { nombre: 'Oficial (referencia BNA)', tipo: 'alternativa', info: 'Promedio de referencia.' }
  },

  tipos: {
    banco: 'Bancos',
    billetera: 'Billeteras y apps',
    casa: 'Casas de cambio',
    alternativa: 'Alternativas'
  },

  /* Datos iniciales tomados de tus recibos (Palmeras / Monte Urbano):
     Cuota 1/57 venc. 10/09/2024 — Recibo 0001-00011995 (02/09/2024)
     Cuota 27/57 venc. 10/11/2026 — Recibo 0001-00022770 (02/11/2026) */
  seed: {
    nombre: 'Lote 30 BN 26',
    operacion: '30 BN 26',
    desarrollador: 'Monte Urbano · Palmeras',
    ubicacion: 'Canning, GBA Sur',
    anticipo: 0,
    cuotaMonto: 160,
    cuotasTotal: 57,
    primerVenc: '2024-09-10',
    pagadasHasta: 27,
    recibos: {
      1:  { fecha: '2024-09-02', recibo: '0001-00011995' },
      27: { fecha: '2026-11-02', recibo: '0001-00022770' }
    }
  }
};
