# Mi Terreno

App web mobile-first para seguir las cuotas de un terreno en dólares y ver dónde conviene comprar los dólares cada mes.

## Qué hace
- **Login local** (usuario + contraseña). La contraseña se guarda como hash PBKDF2 con sal, nunca en texto. Es una traba para el teléfono, no seguridad bancaria.
- **Lote 30 BN 26 precargado**: 57 cuotas de US$ 160, primer vencimiento 10/09/2024, cuotas 1 a 27 marcadas como pagadas (recibos 0001-00011995 y 0001-00022770 cargados).
- **Registrar pagos**: cuota, fecha, monto, dólar pagado, dónde compraste, n° de recibo. Resta del total y calcula cuánto llevás en pesos.
- **Dólar más barato**: ranking en vivo de bancos, billeteras y casas de cambio (CriptoYa) + MEP, cripto, blue y oficial como referencia (DolarApi). Tus entidades (ICBC, Brubank, Nación, Mercado Pago) marcadas con ★. Mercado Pago no tiene API pública: se carga a mano desde la app.
- **Historial**: guarda el mejor valor de cada día que abrís la app.
- **Botón +**: terreno nuevo / simulador → entrega + cuotas = total, meses, duración, años que abarca y cuánto se paga por año.
- **Backup**: descargar `.json`, compartir (WhatsApp/Drive en el celular), copiar como texto; restaurar desde archivo o texto pegado.

## Publicar en Cloudflare Pages (recomendado)
1. Subí esta carpeta a un repo de GitHub.
2. Cloudflare → Pages → Connect to Git → sin build command, output `/`.
3. La carpeta `functions/` se despliega sola: `/api/cotizaciones` junta las cotizaciones del lado del servidor (sin problemas de CORS) y las cachea 5 min.
4. En el celular: abrir la URL → "Agregar a pantalla de inicio".

También funciona abriendo `index.html` directo o con cualquier hosting estático; en ese caso pide las cotizaciones directo a CriptoYa/DolarApi desde el navegador.

## Estructura
```
index.html               vistas y orden de carga
css/styles.css           diseño (claro/oscuro)
js/config.js             entidades, fuentes, datos iniciales, backend
js/utils.js              formatos y fechas locales
js/storage.js            Repo + adapters (LocalAdapter hoy, SupabaseAdapter listo para completar)
js/auth.js               login local
js/calc.js               cronograma, resumen y simulador (sin DOM)
js/quotes.js             cotizaciones, cache, manuales, historial
js/app.js                UI
functions/api/cotizaciones.js   proxy Cloudflare
db/schema.sql            tablas + RLS + vista resumen para Supabase
```

## Pasar a base de datos (Supabase)
1. Ejecutar `db/schema.sql` en el SQL editor.
2. Cargar `@supabase/supabase-js@2` en `index.html`.
3. En `js/config.js`: `backend: 'supabase'` y completar `supabase.url` / `anonKey`.
4. Reemplazar `js/auth.js` por Supabase Auth (email + contraseña).
5. Migrar datos: exportar backup y subir terrenos/pagos (los campos ya coinciden con las tablas).

La UI sólo habla con `App.Repo`, así que el cambio de backend no toca las pantallas.
