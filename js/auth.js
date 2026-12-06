/* =========================================================
   Login local
   La contraseña NO se guarda: se guarda un hash PBKDF2 con sal.
   Es una traba de acceso en el teléfono, no seguridad bancaria:
   quien tenga el navegador abierto con herramientas puede ver los datos.
   Para seguridad real -> Supabase Auth (ver storage.js).
   ========================================================= */
(function () {
  const { Repo } = App;
  const SESSION = 'mi-terreno:session';

  const toHex = (buf) => Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
  const randSalt = () => toHex(crypto.getRandomValues(new Uint8Array(16)));

  async function hash(pass, salt) {
    if (crypto.subtle) {
      const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(pass), 'PBKDF2', false, ['deriveBits']);
      const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt: new TextEncoder().encode(salt), iterations: 120000, hash: 'SHA-256' }, key, 256);
      return { algo: 'pbkdf2', hash: toHex(bits) };
    }
    // Respaldo si la página no corre en https (crypto.subtle no disponible)
    let h = 2166136261;
    const s = salt + ':' + pass;
    for (let r = 0; r < 5000; r++) for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i) + r; h = Math.imul(h, 16777619) >>> 0; }
    return { algo: 'fnv', hash: h.toString(16) };
  }

  const Auth = {
    hasUser: () => !!Repo.getUser(),
    async register(name, pass) {
      const salt = randSalt();
      const { algo, hash: h } = await hash(pass, salt);
      await Repo.setUser({ name: name.trim(), salt, hash: h, algo, creado: new Date().toISOString() });
    },
    async login(name, pass) {
      const u = Repo.getUser();
      if (!u || u.name.toLowerCase() !== name.trim().toLowerCase()) return false;
      const { hash: h } = await hash(pass, u.salt);
      return h === u.hash;
    },
    startSession(keep) {
      try {
        sessionStorage.setItem(SESSION, '1');
        if (keep) localStorage.setItem(SESSION, '1'); else localStorage.removeItem(SESSION);
      } catch (e) {}
    },
    isLogged() {
      try { return sessionStorage.getItem(SESSION) === '1' || localStorage.getItem(SESSION) === '1'; } catch (e) { return false; }
    },
    isTabSession() { try { return sessionStorage.getItem(SESSION) === '1'; } catch (e) { return false; } },
    logout() { try { sessionStorage.removeItem(SESSION); localStorage.removeItem(SESSION); } catch (e) {} },
    async changePassword(oldPass, newPass) {
      const u = Repo.getUser();
      if (!(await this.login(u.name, oldPass))) return false;
      await this.register(u.name, newPass);
      return true;
    }
  };

  App.Auth = Auth;
})();
