/* =========================================================
   Capa de datos
   ---------------------------------------------------------
   La UI nunca toca localStorage directo: usa App.Repo.
   App.Repo trabaja sobre un "adapter" con la misma interfaz async:
     load()  -> Promise<db|null>
     save(db)-> Promise<void>
     clear() -> Promise<void>
   Hoy: LocalAdapter. Mañana: SupabaseAdapter (ver stub abajo y db/schema.sql).
   ========================================================= */
(function () {
  const { config: C, U } = App;

  /* ---------- Adapter: localStorage ---------- */
  const LocalAdapter = {
    name: 'local',
    async load() {
      try { const raw = localStorage.getItem(C.storageKey); return raw ? JSON.parse(raw) : null; }
      catch (e) { console.warn('No se pudo leer localStorage', e); return null; }
    },
    async save(db) {
      try { localStorage.setItem(C.storageKey, JSON.stringify(db)); }
      catch (e) { console.error('No se pudo guardar', e); throw new Error('No hay espacio o el navegador bloquea el guardado.'); }
    },
    async clear() { try { localStorage.removeItem(C.storageKey); } catch (e) {} }
  };

  /* ---------- Adapter: Supabase (esqueleto para escalar) ----------
     Pasos para activarlo:
     1) Crear tablas con db/schema.sql
     2) Agregar <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
     3) Completar App.config.supabase y poner App.config.backend = 'supabase'
     4) Reemplazar el login local por supabase.auth (email + contraseña)
     El modelo de datos de la app ya es el mismo que el de las tablas. */
  const SupabaseAdapter = {
    name: 'supabase',
    client: null,
    init() {
      if (!window.supabase) throw new Error('Falta cargar supabase-js');
      this.client = this.client || window.supabase.createClient(C.supabase.url, C.supabase.anonKey);
      return this.client;
    },
    async load() {
      const sb = this.init();
      const { data: terrenos, error } = await sb.from('terrenos').select('*, pagos(*)').order('created_at');
      if (error) throw error;
      const { data: prefs } = await sb.from('preferencias').select('*').maybeSingle();
      return {
        version: C.version,
        terrenos: (terrenos || []).map(fromRow),
        settings: prefs?.settings || {},
        quoteHistory: prefs?.quote_history || []
      };
    },
    async save(db) {
      // Estrategia simple: upsert de terrenos/pagos. Para producción conviene guardar por operación.
      const sb = this.init();
      for (const t of db.terrenos) {
        const { pagos, ...rest } = t;
        await sb.from('terrenos').upsert(toRow(rest));
        if (pagos?.length) await sb.from('pagos').upsert(pagos.map((p) => ({ id: p.id, terreno_id: t.id, nro: p.nro, fecha: p.fecha, monto_usd: p.montoUSD, recargo_usd: p.recargoUSD || 0, tc: p.tc, entidad: p.entidad, recibo: p.recibo, nota: p.nota, historico: !!p.historico })));
      }
      await sb.from('preferencias').upsert({ settings: db.settings, quote_history: db.quoteHistory });
    },
    async clear() {}
  };
  const toRow = (t) => ({ id: t.id, nombre: t.nombre, operacion: t.operacion, desarrollador: t.desarrollador, ubicacion: t.ubicacion,
    anticipo: t.anticipo, cuota_monto: t.cuotaMonto, cuotas_total: t.cuotasTotal, primer_venc: t.primerVenc, tramos: t.tramos || [], created_at: t.creado });
  const fromRow = (r) => ({ id: r.id, nombre: r.nombre, operacion: r.operacion, desarrollador: r.desarrollador, ubicacion: r.ubicacion,
    anticipo: Number(r.anticipo), cuotaMonto: Number(r.cuota_monto), cuotasTotal: r.cuotas_total, primerVenc: r.primer_venc, tramos: r.tramos || [],
    creado: r.created_at, pagos: (r.pagos || []).map((p) => ({ id: p.id, nro: p.nro, fecha: p.fecha, montoUSD: Number(p.monto_usd ?? p.montoUSD),
      tc: p.tc == null ? null : Number(p.tc), recargoUSD: Number(p.recargo_usd ?? p.recargoUSD ?? 0), entidad: p.entidad, recibo: p.recibo, nota: p.nota, historico: !!p.historico })) });

  const adapters = { local: LocalAdapter, supabase: SupabaseAdapter };

  /* ---------- Modelo ---------- */
  function emptyDb() {
    return {
      version: C.version,
      user: null,                 // { name, salt, hash, algo }
      terrenos: [],
      settings: { favoritos: C.favoritosDefault.slice(), manual: {}, activo: null, lastBackup: null, dirty: false },
      quoteHistory: []            // [{ d:'YYYY-MM-DD', best:{key,venta}, favs:{key:venta} }]
    };
  }

  function seedTerreno() {
    const s = C.seed;
    const first = U.parse(s.primerVenc);
    const pagos = [];
    for (let n = 1; n <= s.pagadasHasta; n++) {
      const venc = U.addMonths(first, n - 1);
      const r = s.recibos[n];
      pagos.push({
        id: U.uid(), nro: n, fecha: r ? r.fecha : U.iso(venc), montoUSD: s.cuotaMonto, tc: null,
        entidad: null, recibo: r ? r.recibo : '', nota: r ? 'Según recibo' : 'Cargada al iniciar la app', historico: !r
      });
    }
    return {
      id: U.uid(), nombre: s.nombre, operacion: s.operacion, desarrollador: s.desarrollador, ubicacion: s.ubicacion,
      anticipo: s.anticipo, cuotaMonto: s.cuotaMonto, cuotasTotal: s.cuotasTotal, primerVenc: s.primerVenc,
      creado: new Date().toISOString(), pagos
    };
  }

  /* Migraciones futuras: si cambia la forma de los datos, se adapta acá */
  function migrate(db) {
    const base = emptyDb();
    db = Object.assign(base, db || {});
    db.settings = Object.assign(base.settings, db.settings || {});
    db.terrenos = (db.terrenos || []).map((t) => ({ anticipo: 0, pagos: [], tramos: [], ...t }));
    db.quoteHistory = db.quoteHistory || [];
    db.version = C.version;
    return db;
  }

  /* ---------- Repositorio ---------- */
  const Repo = {
    db: null,
    adapter: adapters[C.backend] || LocalAdapter,

    async init() {
      this.db = migrate(await this.adapter.load());
      return this.db;
    },
    async persist(markDirty = true) {
      if (markDirty) this.db.settings.dirty = true;
      await this.adapter.save(this.db);
    },

    /* Usuario */
    getUser() { return this.db.user; },
    async setUser(u) { this.db.user = u; await this.persist(false); },

    /* Terrenos */
    terrenos() { return this.db.terrenos; },
    terreno(id) { return this.db.terrenos.find((t) => t.id === id); },
    activo() {
      const id = this.db.settings.activo;
      return this.terreno(id) || this.db.terrenos[0] || null;
    },
    async setActivo(id) { this.db.settings.activo = id; await this.persist(false); },
    async ensureSeed() {
      if (!this.db.terrenos.length) {
        const t = seedTerreno();
        this.db.terrenos.push(t);
        this.db.settings.activo = t.id;
        await this.persist();
      }
    },
    async addTerreno(data) {
      const t = { id: U.uid(), creado: new Date().toISOString(), pagos: [], anticipo: 0, ...data };
      this.db.terrenos.push(t);
      this.db.settings.activo = t.id;
      await this.persist();
      return t;
    },
    async updateTerreno(id, patch) { Object.assign(this.terreno(id), patch); await this.persist(); },
    async deleteTerreno(id) {
      this.db.terrenos = this.db.terrenos.filter((t) => t.id !== id);
      if (this.db.settings.activo === id) this.db.settings.activo = this.db.terrenos[0]?.id || null;
      await this.persist();
    },

    /* Pagos */
    async addPago(tid, pago) {
      const t = this.terreno(tid);
      t.pagos.push({ id: U.uid(), ...pago });
      t.pagos.sort((a, b) => a.nro - b.nro || a.fecha.localeCompare(b.fecha));
      await this.persist();
    },
    async addPagos(tid, pagos) {
      const t = this.terreno(tid);
      for (const p of pagos) t.pagos.push({ id: U.uid(), ...p });
      t.pagos.sort((a, b) => a.nro - b.nro || a.fecha.localeCompare(b.fecha));
      await this.persist();
    },
    async updatePago(tid, pid, patch) {
      const p = this.terreno(tid).pagos.find((x) => x.id === pid);
      Object.assign(p, patch, { historico: false });
      this.terreno(tid).pagos.sort((a, b) => a.nro - b.nro);
      await this.persist();
    },
    async deletePago(tid, pid) {
      const t = this.terreno(tid);
      t.pagos = t.pagos.filter((p) => p.id !== pid);
      await this.persist();
    },

    /* Preferencias y cotizaciones */
    settings() { return this.db.settings; },
    async setSetting(k, v) { this.db.settings[k] = v; await this.persist(false); },
    async saveQuoteSnapshot(snap) {
      const h = this.db.quoteHistory;
      const i = h.findIndex((x) => x.d === snap.d);
      if (i >= 0) h[i] = snap; else h.push(snap);
      h.sort((a, b) => a.d.localeCompare(b.d));
      while (h.length > C.quotes.historyDays) h.shift();
      await this.persist(false);
    },

    /* Backup */
    exportJson() {
      return JSON.stringify({ app: 'mi-terreno', exportado: new Date().toISOString(), data: this.db }, null, 2);
    },
    async importJson(text) {
      let obj;
      try { obj = JSON.parse(text); } catch (e) { throw new Error('El archivo no es un JSON válido.'); }
      const data = obj && obj.app === 'mi-terreno' ? obj.data : obj;
      if (!data || !Array.isArray(data.terrenos)) throw new Error('No parece un backup de Mi Terreno.');
      this.db = migrate(data);
      this.db.settings.dirty = false;
      await this.adapter.save(this.db);
      return this.db;
    },
    async markBackup() { this.db.settings.lastBackup = Date.now(); this.db.settings.dirty = false; await this.persist(false); },
    async wipe() { await this.adapter.clear(); this.db = emptyDb(); }
  };

  App.Repo = Repo;
  App.adapters = adapters;
})();
