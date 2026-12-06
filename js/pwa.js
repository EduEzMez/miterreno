/* =========================================================
   App instalable (PWA): ícono en pantalla de inicio / escritorio,
   funciona sin conexión y avisa cuando hay una versión nueva.
   ========================================================= */
(function () {
  const ua = navigator.userAgent;
  const PWA = {
    deferred: null,
    get installed() { return matchMedia('(display-mode: standalone)').matches || navigator.standalone === true; },
    get canPrompt() { return !!this.deferred; },
    get isIOS() { return /iphone|ipad|ipod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1); },
    get isAndroid() { return /android/i.test(ua); },
    swOk: 'serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1'),

    async install() {
      if (!this.deferred) return false;
      this.deferred.prompt();
      const r = await this.deferred.userChoice;
      this.deferred = null;
      emit();
      return r.outcome === 'accepted';
    },

    /* Instrucciones cuando el navegador no ofrece el botón automático */
    manualSteps() {
      if (this.isIOS) return 'En iPhone/iPad abrí la app en Safari, tocá Compartir (cuadrado con flecha) y elegí "Agregar a inicio".';
      if (this.isAndroid) return 'En Chrome tocá el menú ⋮ y elegí "Instalar app" o "Agregar a la pantalla principal".';
      return 'En Chrome o Edge de la PC usá el ícono de instalar en la barra de direcciones, o el menú ⋮ → "Instalar Mi Terreno". Queda en el escritorio y en el menú Inicio.';
    },

    waiting: null,
    updating: false,
    update() { if (this.waiting) { this.updating = true; this.waiting.postMessage('SKIP_WAITING'); } else location.reload(); }
  };

  const emit = () => document.dispatchEvent(new CustomEvent('pwa-change'));

  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); PWA.deferred = e; emit(); });
  window.addEventListener('appinstalled', () => { PWA.deferred = null; emit(); document.dispatchEvent(new CustomEvent('pwa-installed')); });

  if (PWA.swOk) {
    window.addEventListener('load', async () => {
      try {
        const reg = await navigator.serviceWorker.register('sw.js', { updateViaCache: 'none' });
        const track = (w) => w && w.addEventListener('statechange', () => {
          if (w.state === 'installed' && navigator.serviceWorker.controller) { PWA.waiting = w; document.dispatchEvent(new CustomEvent('pwa-update')); }
        });
        if (reg.waiting && navigator.serviceWorker.controller) { PWA.waiting = reg.waiting; document.dispatchEvent(new CustomEvent('pwa-update')); }
        reg.addEventListener('updatefound', () => track(reg.installing));
        setInterval(() => reg.update().catch(() => {}), 60 * 60 * 1000);
      } catch (e) { console.warn('Service worker no registrado', e); }
    });
    let reloaded = false;
    navigator.serviceWorker.addEventListener('controllerchange', () => { if (PWA.updating && !reloaded) { reloaded = true; location.reload(); } });
  }

  App.PWA = PWA;
})();
