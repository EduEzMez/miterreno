/* =========================================================
   Ingreso con huella / rostro (WebAuthn, autenticador del dispositivo)
   ---------------------------------------------------------
   Usa el lector del propio teléfono o PC (huella, Face ID, Windows Hello).
   El sistema operativo verifica la huella; la app nunca la ve ni la guarda.
   Sólo se guarda el id de la credencial en localStorage.
   Sin servidor no se verifica la firma criptográfica: funciona como
   "desbloqueo del dispositivo", con la misma seguridad que el login local.
   Con Supabase se puede pasar a passkeys verificadas en el servidor.
   Requiere HTTPS (Cloudflare Pages) o localhost.
   ========================================================= */
(function () {
  const { Repo } = App;

  const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unb64u = (s) => {
    const p = s.replace(/-/g, '+').replace(/_/g, '/');
    return Uint8Array.from(atob(p + '='.repeat((4 - (p.length % 4)) % 4)), (c) => c.charCodeAt(0));
  };
  const rand = (n) => crypto.getRandomValues(new Uint8Array(n));

  const Bio = {
    supported() {
      return !!(window.PublicKeyCredential && navigator.credentials && window.isSecureContext);
    },
    async available() {
      if (!this.supported()) return false;
      try { return await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable(); }
      catch (e) { return false; }
    },
    enabled() { return !!Repo.getUser()?.bio?.id; },

    async enable() {
      const u = Repo.getUser();
      const cred = await navigator.credentials.create({
        publicKey: {
          challenge: rand(32),
          rp: { name: 'Mi Terreno' },
          user: { id: rand(16), name: u.name, displayName: u.name },
          pubKeyCredParams: [{ type: 'public-key', alg: -7 }, { type: 'public-key', alg: -257 }],
          authenticatorSelection: { authenticatorAttachment: 'platform', userVerification: 'required', residentKey: 'discouraged' },
          attestation: 'none',
          timeout: 60000
        }
      });
      if (!cred) throw new Error('No se registró la huella.');
      u.bio = { id: b64u(cred.rawId), creado: new Date().toISOString(), host: location.host };
      await Repo.setUser(u);
    },

    async disable() {
      const u = Repo.getUser();
      delete u.bio;
      await Repo.setUser(u);
    },

    /* true si el dispositivo confirmó la huella de la credencial registrada */
    async verify() {
      const bio = Repo.getUser()?.bio;
      if (!bio) return false;
      const a = await navigator.credentials.get({
        publicKey: {
          challenge: rand(32),
          allowCredentials: [{ type: 'public-key', id: unb64u(bio.id), transports: ['internal', 'hybrid'] }],
          userVerification: 'required',
          timeout: 60000
        }
      });
      if (!a || b64u(a.rawId) !== bio.id) return false;
      const flags = new Uint8Array(a.response.authenticatorData)[32];
      return (flags & 0x04) === 0x04; // UV: el usuario fue verificado (huella/rostro/PIN)
    },

    /* Mensaje claro para cada error del navegador */
    errorText(e) {
      const n = e && e.name;
      if (n === 'NotAllowedError') return 'Se canceló o no se reconoció la huella. Probá de nuevo o usá la contraseña.';
      if (n === 'InvalidStateError') return 'Esta huella ya está registrada en este dispositivo.';
      if (n === 'SecurityError') return 'La huella sólo funciona con la app publicada en https.';
      if (n === 'NotSupportedError') return 'Este dispositivo no tiene lector de huella compatible.';
      return 'No se pudo usar la huella en este dispositivo. Ingresá con contraseña.';
    }
  };

  App.Bio = Bio;
})();
