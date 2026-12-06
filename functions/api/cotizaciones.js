/**
 * Cloudflare Pages Function -> GET /api/cotizaciones
 * Junta CriptoYa (bancos/billeteras) + DolarApi (MEP, cripto, blue, oficial),
 * evita problemas de CORS en el navegador y cachea 5 minutos en el edge.
 * No necesita configuración: se despliega sola con la carpeta /functions.
 */
const SOURCES = {
  bancos: 'https://criptoya.com/api/bancostodos',
  dolares: 'https://dolarapi.com/v1/dolares'
};

async function grab(url) {
  try {
    const r = await fetch(url, { cf: { cacheTtl: 300, cacheEverything: true }, headers: { accept: 'application/json' } });
    if (!r.ok) return null;
    return await r.json();
  } catch (e) {
    return null;
  }
}

export async function onRequestGet() {
  const [bancos, dolares] = await Promise.all([grab(SOURCES.bancos), grab(SOURCES.dolares)]);
  return new Response(JSON.stringify({ at: Date.now(), bancos, dolares }), {
    status: bancos || dolares ? 200 : 502,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'public, max-age=300',
      'access-control-allow-origin': '*'
    }
  });
}
