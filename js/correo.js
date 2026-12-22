/* Lectura de los PDF de la carpeta compartida (con permiso del usuario) y armado del correo con adjuntos. */
(function (S) {
  const CLAVE = '__carpeta-documentos';
  let base = null;

  const archivos = {
    disponible: () => 'showDirectoryPicker' in window,
    nombre: () => base?.name || '',
    /* 'lista' = se puede leer · 'permiso' = ya se eligió, falta autorizar en esta sesión · 'elegir' = aún no se elige */
    async estado() {
      if (!base) { try { base = (await S.store.getItem(CLAVE)) || null; } catch (e) { base = null; } }
      if (!base) return 'elegir';
      return (await base.queryPermission({ mode: 'read' })) === 'granted' ? 'lista' : 'permiso';
    },
    async autorizar() { return !!base && (await base.requestPermission({ mode: 'read' })) === 'granted'; },
    async elegir() {
      base = await window.showDirectoryPicker({ id: 'sia-documentos', mode: 'read' });
      try { await S.store.setItem(CLAVE, base); } catch (e) { /* se volverá a pedir la próxima vez */ }
    },
    // Devuelve el PDF como Blob, venga del sistema (key) o de la carpeta compartida (ruta).
    async leer(a) {
      if (!a.ruta) { const b = await S.store.getFileBlob(a.key); if (!b) throw new Error('No se encontró en este equipo'); return b; }
      const p = a.ruta.split('/'); let i = p.indexOf(base.name); i = i < 0 ? 1 : i + 1;
      let d = base;
      try { for (; i < p.length - 1; i++) d = await d.getDirectoryHandle(p[i]); return await (await d.getFileHandle(p[p.length - 1])).getFile(); }
      catch (e) { throw new Error(`No se encontró dentro de la carpeta elegida ("${base.name}")`); }
    },
  };

  const utf8 = (s) => { let b = ''; new TextEncoder().encode(s).forEach((x) => { b += String.fromCharCode(x); }); return btoa(b); };
  const lineas = (s) => (s.match(/.{1,76}/g) || ['']).join('\r\n');
  const limpio = (s) => String(s || '').replace(/[\r\n]+/g, ' ').trim();
  function encabezado(s) { // RFC 2047, en trozos cortos sin partir caracteres
    const out = []; let t = '';
    for (const ch of limpio(s)) { if (new TextEncoder().encode(t + ch).length > 42) { out.push(t); t = ''; } t += ch; }
    if (t) out.push(t);
    return out.map((x) => `=?UTF-8?B?${utf8(x)}?=`).join('\r\n ');
  }
  const base64 = (blob) => new Promise((res, rej) => { const f = new FileReader(); f.onload = () => res(f.result.slice(f.result.indexOf(',') + 1)); f.onerror = () => rej(f.error); f.readAsDataURL(blob); });

  /* Mensaje .eml en modo borrador (X-Unsent): Outlook lo abre listo para revisar y enviar. */
  S.eml = async ({ para, cc, asunto, cuerpo, adjuntos }) => {
    const sep = '----=_SIA_' + Date.now().toString(36); const partes = [];
    const dir = (k, v) => (limpio(v) ? [`${k}: ${limpio(v).replace(/;/g, ',')}`] : []);
    partes.push(['X-Unsent: 1', ...dir('To', para), ...dir('Cc', cc), 'Subject: ' + encabezado(asunto), 'MIME-Version: 1.0', `Content-Type: multipart/mixed; boundary="${sep}"`].join('\r\n')
      + `\r\n\r\n--${sep}\r\nContent-Type: text/plain; charset="utf-8"\r\nContent-Transfer-Encoding: base64\r\n\r\n${lineas(utf8(cuerpo.replace(/\r?\n/g, '\r\n')))}\r\n`);
    for (const a of adjuntos) {
      const plano = a.nombre.normalize('NFD').replace(/[^\x20-\x7e]/g, '').replace(/["\\]/g, '');
      partes.push(`--${sep}\r\nContent-Type: application/pdf; name="${plano}"\r\nContent-Transfer-Encoding: base64\r\nContent-Disposition: attachment; filename="${plano}"\r\n\r\n`, lineas(await base64(a.blob)), '\r\n');
    }
    partes.push(`--${sep}--\r\n`);
    return new Blob(partes, { type: 'message/rfc822' });
  };
  S.archivos = archivos;
})(window.SIA);
