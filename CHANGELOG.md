# Cambios

La versión se cambia en un solo lugar: `js/version.js` (`APP_VERSION` + entrada en `APP_CHANGELOG`).
Cada modificación sube el último número: 0.0.1 → 0.0.2 → 0.0.3…
Al publicar una versión nueva, la app instalada muestra "Hay una versión nueva disponible" y se actualiza con un toque.

## v0.0.3 — 06/12/2026
- Cotizaciones verificadas: se descartan datos viejos (más de 4 días) o muy alejados del resto de los bancos
- Cada entidad muestra hace cuánto se actualizó su precio
- Botón "Corregir valor" en cualquier entidad para cargar el precio que ves en tu banco

## v0.0.2 — 06/12/2026
- Pagar varias cuotas juntas en un solo registro
- Recargo / interés por atraso (aparte del valor del terreno) y aviso de días de atraso
- Cuota variable: cambios de valor desde una cuota determinada
- Alerta de precio del dólar con notificación
- Modo de pago Transferencia / Efectivo: con transferencia se suma el MEP al ranking
- Aviso de Mercado Pago: envía dólares sólo a cuentas de MP o a bancos del mismo titular

## v0.0.1 — 06/12/2026
- Seguimiento de cuotas del Lote 30 BN 26 (57 × US$ 160)
- Ranking del dólar más barato en bancos y billeteras
- Botón + para simular y agregar terrenos
- Backup y restauración
- Ingreso con huella digital (WebAuthn, lector del dispositivo)
- Instalable como app (PWA) con ícono, modo sin conexión y aviso de actualización
