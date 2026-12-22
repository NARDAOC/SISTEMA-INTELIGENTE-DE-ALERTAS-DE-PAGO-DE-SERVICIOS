/* Persistencia: localStorage (datos) + IndexedDB (PDFs). Opcional: Supabase (tablas + Storage). */
(function (S) {
  const KEY = 'sia.data.v1', CFG = 'sia.config.v1';
  S.DEFAULT_CONFIG = {
    usuario: 'GFLO (Logística)',
    diasAvisoVencimiento: 5,     // avisar N días antes del vencimiento del recibo
    diasAvisoOrden: 60,          // avisar N días antes del término de la orden
    diasAvisoNuevoRecibo: 2,     // avisar N días antes de la fecha estimada del nuevo recibo
    diasEstancado: 3,            // un trámite sin movimiento por más de N días genera aviso
    mesesCoberturaMin: 2,        // avisar si el saldo cubre menos de N meses
    mesesAmpliacion: 3,
    margen: 10,                  // % de margen sobre la predicción al pedir monto
    uit: 5500,                   // valor de la UIT (S/) — ajustar cada año
    fechaReferencia: '',         // vacío = fecha real del sistema
    notificaciones: false,
    firmantes: {
      ejecutivo: { nombre: 'ARNALDO ANCHELIA DURAN', cargo: 'EJECUTIVO DE LOGISTICA' },
      gerente: { nombre: 'SUSI CABALLERO DEL CASTILLO', cargo: 'GERENTE DE ADMINISTRACION' },
    },
    supabase: { url: '', key: '' },
  };

  /* ---------- IndexedDB (archivos) ---------- */
  let dbp;
  const idb = () => dbp || (dbp = new Promise((res, rej) => {
    const q = indexedDB.open('sia-files', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('files');
    q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
  }));
  const idbOp = async (mode, fn) => { const db = await idb(); return new Promise((res, rej) => { const tx = db.transaction('files', mode); const r = fn(tx.objectStore('files')); tx.oncomplete = () => res(r && r.result); tx.onerror = () => rej(tx.error); }); };

  /* ---------- Supabase ---------- */
  let sb = null; const synced = new Map(); let timer = null; const deleted = { sia_ordenes: new Set(), sia_recibos: new Set() };
  function loadScript(src) { return new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = () => rej(new Error('No se pudo cargar ' + src)); document.head.appendChild(s); }); }
  async function connect(url, key) {
    if (!window.supabase) await loadScript('https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/dist/umd/supabase.min.js');
    const c = window.supabase.createClient(url, key);
    const { error } = await c.from('sia_ordenes').select('id').limit(1);
    if (error) throw new Error('Supabase: ' + error.message + ' (¿ejecutaste supabase/schema.sql?)');
    return c;
  }
  async function pushAll() {
    if (!sb) return;
    for (const [table, arr] of [['sia_ordenes', S.state.ordenes], ['sia_recibos', S.state.recibos]]) {
      const rows = arr.filter((x) => synced.get(table + x.id) !== JSON.stringify(x)).map((x) => ({ id: x.id, data: x, updated_at: new Date().toISOString() }));
      if (rows.length) {
        const { error } = await sb.from(table).upsert(rows);
        if (error) { S.ui?.toast('Error al sincronizar con Supabase: ' + error.message); return; }
        rows.forEach((r) => synced.set(table + r.id, JSON.stringify(r.data)));
      }
      if (deleted[table].size) { await sb.from(table).delete().in('id', [...deleted[table]]); deleted[table].clear(); }
    }
  }

  const store = {
    mode: 'local',
    async init() {
      let cfg = {};
      try { cfg = JSON.parse(localStorage.getItem(CFG) || '{}'); } catch (e) { /* ignore */ }
      const config = Object.assign(structuredClone(S.DEFAULT_CONFIG), cfg);
      config.firmantes = Object.assign(structuredClone(S.DEFAULT_CONFIG.firmantes), cfg.firmantes || {});
      let data = null;
      try { data = JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { /* ignore */ }
      if (S.REALES && (!data || data.demo)) { // documentos/datos-reales.js reemplaza la demostración una sola vez
        if (data) localStorage.setItem(KEY + '.demo', JSON.stringify(data));
        data = Object.assign(structuredClone(S.REALES), { demo: false });
      }
      if (S.REALES && data && !data.demo) store.corregir(data);
      if (!data) { data = S.seed(config.uit); data.demo = true; }
      S.state = { config, ordenes: data.ordenes, recibos: data.recibos, demo: !!data.demo };
      if (config.supabase.url && config.supabase.key) {
        try { await store.useSupabase(config.supabase.url, config.supabase.key, false); }
        catch (e) { store.lastError = e.message; }
      }
      store.saveLocal();
    },
    /* Lleva a los datos ya guardados las etapas corregidas en datos-reales.js, solo en recibos que el usuario no movió. */
    corregir({ ordenes, recibos }) {
      const nuevos = new Map(S.REALES.recibos.map((r) => [r.id, r]));
      recibos.forEach((r) => {
        const n = nuevos.get(r.id);
        // Conformidad enlazada a otro PDF de la carpeta: se actualiza (nunca reemplaza un PDF adjuntado por el usuario).
        if (n?.conformidadFirmada?.ruta && r.conformidadFirmada?.ruta && n.conformidadFirmada.ruta !== r.conformidadFirmada.ruta) r.conformidadFirmada = structuredClone(n.conformidadFirmada);
        if (!n || n.etapa === r.etapa || !(r.historial || []).every((h) => h.usuario === 'Importación')) return;
        ['etapa', 'historial', 'cargos', 'conformidad', 'porConfirmar', 'pago', 'motivos', 'cargoNota'].forEach((k) => { if (n[k] === undefined) delete r[k]; else r[k] = structuredClone(n[k]); });
        (n.cargos || []).forEach((c) => { if (!ordenes.some((o) => o.id === c.ordenId)) { const o = S.REALES.ordenes.find((x) => x.id === c.ordenId); if (o) ordenes.push(structuredClone(o)); } });
        if (!n.conformidadFirmada && r.conformidadFirmada && r.conformidadFirmada.ruta) delete r.conformidadFirmada;
        else if (n.conformidadFirmada && !r.conformidadFirmada) r.conformidadFirmada = structuredClone(n.conformidadFirmada);
      });
    },
    async useSupabase(url, key, pushLocal) {
      sb = await connect(url, key);
      const [o, r] = await Promise.all([sb.from('sia_ordenes').select('id,data'), sb.from('sia_recibos').select('id,data')]);
      if (o.error || r.error) throw new Error((o.error || r.error).message);
      synced.clear();
      if (!o.data.length && !r.data.length || pushLocal) { await pushAll(); }
      else {
        S.state.ordenes = o.data.map((x) => x.data); S.state.recibos = r.data.map((x) => x.data); S.state.demo = false;
        o.data.forEach((x) => synced.set('sia_ordenes' + x.id, JSON.stringify(x.data)));
        r.data.forEach((x) => synced.set('sia_recibos' + x.id, JSON.stringify(x.data)));
      }
      store.mode = 'supabase';
    },
    disconnect() { sb = null; store.mode = 'local'; },
    saveLocal() {
      localStorage.setItem(KEY, JSON.stringify({ ordenes: S.state.ordenes, recibos: S.state.recibos, demo: S.state.demo }));
      localStorage.setItem(CFG, JSON.stringify(S.state.config));
    },
    save() {
      store.saveLocal();
      if (sb) { clearTimeout(timer); timer = setTimeout(pushAll, 500); }
    },
    remove(kind, id) {
      const table = kind === 'orden' ? 'sia_ordenes' : 'sia_recibos';
      const arr = kind === 'orden' ? S.state.ordenes : S.state.recibos;
      const i = arr.findIndex((x) => x.id === id); if (i >= 0) arr.splice(i, 1);
      if (sb) deleted[table].add(id);
      store.save();
    },
    replace(d) { store.reset(structuredClone({ ordenes: d.ordenes, recibos: d.recibos })); },
    reset(datos) {
      const d = datos || S.seed(S.state.config.uit);
      if (sb) { S.state.ordenes.forEach((x) => deleted.sia_ordenes.add(x.id)); S.state.recibos.forEach((x) => deleted.sia_recibos.add(x.id)); synced.clear(); }
      S.state.ordenes = d.ordenes; S.state.recibos = d.recibos; S.state.demo = !datos;
      [...d.ordenes].forEach((x) => deleted.sia_ordenes.delete(x.id)); [...d.recibos].forEach((x) => deleted.sia_recibos.delete(x.id));
      store.save();
    },
    async putFile(file) {
      const key = S.U.uid('f') + '-' + file.name.replace(/[^\w.-]+/g, '_');
      await idbOp('readwrite', (os) => os.put(file, key));
      if (sb) { const { error } = await sb.storage.from('sia-documentos').upload(key, file, { contentType: file.type || 'application/pdf' }); if (error) S.ui?.toast('PDF guardado localmente; no se subió a Supabase Storage: ' + error.message); }
      return { key, nombre: file.name, tipo: file.type, tam: file.size };
    },
    getItem: (k) => idbOp('readonly', (os) => os.get(k)),
    setItem: (k, v) => idbOp('readwrite', (os) => os.put(v, k)),
    async getFileBlob(key) {
      let blob = await idbOp('readonly', (os) => os.get(key));
      if (!blob && sb) { const { data } = await sb.storage.from('sia-documentos').download(key); blob = data; }
      return blob || null;
    },
    async getFileURL(key) { const blob = await store.getFileBlob(key); return blob ? URL.createObjectURL(blob) : null; },
  };
  S.store = store;
})(window.SIA);
