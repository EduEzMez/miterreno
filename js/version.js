/* =========================================================
   VERSIÓN DE LA APP — único lugar donde se cambia.
   Lo leen la página y el service worker (sw.js), así cada
   versión nueva renueva la caché y los teléfonos se actualizan.
   Regla: cada modificación sube el último número (0.0.1 → 0.0.2).
   ========================================================= */
self.APP_VERSION = '0.0.1';

self.APP_CHANGELOG = [
  {
    v: '0.0.1',
    fecha: '2026-12-06',
    cambios: [
      'Seguimiento de cuotas del Lote 30 BN 26 (57 × US$ 160)',
      'Ranking del dólar más barato en bancos y billeteras',
      'Botón + para simular y agregar terrenos',
      'Backup y restauración',
      'Ingreso con huella digital',
      'Instalable como app con ícono'
    ]
  }
];
