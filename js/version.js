/* =========================================================
   VERSIÓN DE LA APP — único lugar donde se cambia.
   Lo leen la página y el service worker (sw.js), así cada
   versión nueva renueva la caché y los teléfonos se actualizan.
   Regla: cada modificación sube el último número (0.0.1 → 0.0.2).
   ========================================================= */
self.APP_VERSION = '0.0.3';

self.APP_CHANGELOG = [
  {
    v: '0.0.3',
    fecha: '2026-12-06',
    cambios: [
      'Cotizaciones verificadas: se descartan datos viejos (más de 4 días) o muy alejados del resto de los bancos',
      'Cada entidad muestra hace cuánto se actualizó su precio',
      'Botón "Corregir valor" en cualquier entidad para cargar el precio que ves en tu banco'
    ]
  },
  {
    v: '0.0.2',
    fecha: '2026-12-06',
    cambios: [
      'Pagar varias cuotas juntas en un solo registro',
      'Recargo / interés por atraso (aparte del valor del terreno) y aviso de días de atraso',
      'Cuota variable: cambios de valor desde una cuota determinada',
      'Alerta de precio del dólar con notificación',
      'Modo de pago Transferencia / Efectivo: con transferencia se suma el MEP al ranking',
      'Aviso de Mercado Pago: sólo transfiere dólares a cuentas propias'
    ]
  },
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
