/* Interfaz de usuario. */
(function (S) {
  const U = S.U, L = S.L, E = U.esc;
  const $ = (sel, el = document) => el.querySelector(sel);
  const LOGO = (cls = '') => `<img class="${cls}" src="assets/logo.png" onerror="this.onerror=null;this.src='assets/logo.svg'" alt="PERUPETRO">`;
  const ui = { view: 'panel', drawer: null, pred: { orden: null, h: 12 }, filtros: { orden: '', etapa: '', q: '' } };
  S.ui = ui;

  const VIEWS = [
    { id: 'panel', label: 'Panel de alertas', ico: '🔔' },
    { id: 'seguimiento', label: 'Seguimiento', ico: '🧭' },
    { id: 'recibos', label: 'Recibos', ico: '🧾' },
    { id: 'ordenes', label: 'Órdenes de servicio', ico: '📑' },
    { id: 'predicciones', label: 'Predicciones', ico: '📈' },
    { id: 'conformidades', label: 'Conformidades', ico: '✅' },
    { id: 'config', label: 'Configuración', ico: '⚙️' },
  ];
  const NIVEL = { crit: { cls: 'crit', b: 'b-crit', t: 'Crítico' }, high: { cls: 'high', b: 'b-high', t: 'Alto' }, med: { cls: 'med', b: 'b-med', t: 'Seguimiento' }, info: { cls: 'info', b: 'b-info', t: 'Info' } };

  /* ---------- helpers de presentación ---------- */
  const cfg = () => S.state.config;
  function badgeEtapa(r) {
    const e = L.ETAPAS[r.etapa]; const cls = r.etapa === 'BLOQUEADO' ? 'b-crit' : r.etapa === 'OBSERVADO' ? 'b-high' : r.etapa === 'PAGADO' ? 'b-ok' : 'b-info';
    return `<span class="badge ${cls}">${E(e.label)}</span>`;
  }
  function badgeVenc(r) {
    if (r.etapa === 'PAGADO') return `<span class="badge b-ok">Pagado${r.pago?.fecha ? ' ' + U.fmtDate(r.pago.fecha) : ''}</span>`;
    const d = U.diffDays(L.today(), r.fechaVencimiento);
    if (d < 0) return `<span class="badge b-crit">Vencido hace ${-d} d</span>`;
    if (d === 0) return `<span class="badge b-crit">Vence hoy</span>`;
    if (d <= cfg().diasAvisoVencimiento) return `<span class="badge ${d <= 1 ? 'b-crit' : 'b-high'}">Vence en ${d} d</span>`;
    return `<span class="badge b-gray">Vence en ${d} d</span>`;
  }
  const fileAttr = (a) => (a.ruta ? `data-ruta="${E(a.ruta)}"` : `data-key="${E(a.key)}"`);
  const short = (s, n = 28) => (s.length > n ? s.slice(0, n - 1) + '…' : s);
  function toast(msg, ms = 3800) { const t = document.createElement('div'); t.className = 'toast'; t.textContent = msg; document.body.appendChild(t); setTimeout(() => t.remove(), ms); }
  ui.toast = toast;
  function save() { S.store.save(); }

  /* ---------- overlays ---------- */
  function openModal(html, { wide = false } = {}) {
    closeModal();
    const ov = document.createElement('div'); ov.className = 'overlay center'; ov.id = 'modal';
    ov.innerHTML = `<div class="modal ${wide ? 'wide' : ''}">${html}</div>`;
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) closeModal(); });
    document.body.appendChild(ov); return ov;
  }
  function closeModal() { $('#modal')?.remove(); }
  function ask({ title, fields, ok = 'Guardar', intro = '' }) {
    return new Promise((resolve) => {
      const ov = openModal(`<div class="modal-hd"><h2>${E(title)}</h2><button class="x" data-x>×</button></div>
        <form class="modal-bd">${intro}<div class="form">${fields.map((f) => field(f)).join('')}</div></form>
        <div class="modal-ft"><button class="btn" data-x>Cancelar</button><button class="btn primary" data-ok>${E(ok)}</button></div>`);
      const done = (v) => { closeModal(); resolve(v); };
      ov.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => done(null)));
      const submit = () => {
        const form = ov.querySelector('form'); const v = {};
        for (const f of fields) { const el = form.elements[f.name]; v[f.name] = f.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim(); if (f.required && (v[f.name] === '' || v[f.name] == null)) { el.focus(); toast(`Completa: ${f.label}`); return; } }
        done(v);
      };
      ov.querySelector('[data-ok]').addEventListener('click', submit);
      ov.querySelector('form').addEventListener('submit', (e) => { e.preventDefault(); submit(); });
      ov.querySelector('input,select,textarea')?.focus();
    });
  }
  function field(f) {
    const v = f.value ?? '';
    let input;
    if (f.type === 'select') input = `<select name="${f.name}">${f.options.map((o) => `<option value="${E(o.value)}" ${o.value === v ? 'selected' : ''}>${E(o.label)}</option>`).join('')}</select>`;
    else if (f.type === 'textarea') input = `<textarea name="${f.name}" rows="3">${E(v)}</textarea>`;
    else input = `<input name="${f.name}" type="${f.type || 'text'}" value="${E(v)}" ${f.step ? `step="${f.step}"` : ''} ${f.min != null ? `min="${f.min}"` : ''}>`;
    return `<div class="field ${f.full ? 'full' : ''} ${f.parsed ? 'parsed' : ''}"><label>${E(f.label)}${f.required ? ' *' : ''}</label>${input}${f.hint ? `<div class="hint">${f.hint}</div>` : ''}</div>`;
  }

  /* ---------- shell ---------- */
  function renderShell() {
    const alerts = L.alertas(); const crit = alerts.filter((a) => a.nivel === 'crit').length;
    const pend = S.state.recibos.filter((r) => r.etapa !== 'PAGADO').length;
    $('#nav').innerHTML = VIEWS.map((v) => `<button data-act="nav" data-view="${v.id}" class="${ui.view === v.id ? 'active' : ''}"><span class="nav-ico">${v.ico}</span>${v.label}${v.id === 'panel' && crit ? `<span class="badge b-crit">${crit}</span>` : ''}${v.id === 'seguimiento' && pend ? `<span class="badge b-gray">${pend}</span>` : ''}</button>`).join('');
    $('#foot').innerHTML = `Usuario: <b>${E(cfg().usuario)}</b><br>Hoy: <b>${U.fmtDate(L.today())}</b>${cfg().fechaReferencia ? ' (simulada)' : ''}<br>UIT: <b>${U.money(cfg().uit, 0)}</b>`;
    const v = VIEWS.find((x) => x.id === ui.view);
    $('#title').textContent = v.label;
    $('#chips').innerHTML = (S.store.mode === 'supabase' ? '<span class="chip cloud">● Supabase conectado</span>' : '<span class="chip">Guardado local (este navegador)</span>') + (S.state.demo ? ' <span class="chip demo">Datos simulados de demostración</span>' : ' <span class="chip">Datos reales</span>');
  }
  function render() {
    renderShell();
    const c = $('#content');
    const fn = { panel: viewPanel, seguimiento: viewSeguimiento, recibos: viewRecibos, ordenes: viewOrdenes, predicciones: viewPredicciones, conformidades: viewConformidades, config: viewConfig }[ui.view];
    c.innerHTML = fn();
    if (ui.view === 'predicciones') mountChart();
    if (ui.view === 'recibos') mountDropzone($('#dz'));
    if (ui.drawer) renderDrawer();
    notify();
  }
  ui.render = render;

  /* ---------- Panel ---------- */
  function alertHtml(a) {
    const n = NIVEL[a.nivel]; const acts = [];
    if (a.recibo) acts.push(`<button class="btn sm" data-act="open-recibo" data-id="${a.recibo}">Ver trámite</button>`);
    if (a.orden) acts.push(`<button class="btn sm" data-act="open-orden" data-id="${a.orden}">Ver orden</button>`);
    if (a.subir) acts.push(`<button class="btn sm primary" data-act="upload" data-orden="${a.orden}">Subir recibo</button>`);
    if (a.portal) acts.push(`<a class="btn sm" href="${E(a.portal)}" target="_blank" rel="noopener">Portal del proveedor ↗</a>`);
    return `<div class="alert ${n.cls}"><div class="ico">${a.icon}</div><div><div class="t">${E(a.titulo)}</div><div class="d">${E(a.detalle)}</div><div class="act">${acts.join('')}</div></div><div class="when"><span class="badge ${n.b}">${n.t}</span></div></div>`;
  }
  function viewPanel() {
    const alerts = L.alertas(); const today = L.today();
    const pend = S.state.recibos.filter((r) => r.etapa !== 'PAGADO').sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
    const vig = S.state.ordenes.filter((o) => o.estado !== 'CERRADA');
    const crit = alerts.filter((a) => a.nivel === 'crit').length, high = alerts.filter((a) => a.nivel === 'high').length;
    const next = pend[0];
    const proximos = vig.map((o) => ({ o, nx: L.proximoRecibo(o) })).filter((x) => x.nx && !x.nx.fueraDeOrden).sort((a, b) => a.nx.fecha.localeCompare(b.nx.fecha));
    return `
    <div class="grid g4">
      <div class="card kpi"><div class="label">Alertas</div><div class="value" style="color:var(--crit)">${crit} <span class="small muted">críticas</span></div><div class="sub">${high} altas · ${alerts.length} en total</div></div>
      <div class="card kpi"><div class="label">Recibos por pagar</div><div class="value">${pend.length}</div><div class="sub">${U.money(U.sum(pend.map((r) => r.monto)))} en trámite</div></div>
      <div class="card kpi"><div class="label">Próximo vencimiento</div><div class="value">${next ? U.fmtDate(next.fechaVencimiento).slice(0, 5) : '—'}</div><div class="sub">${next ? `${E(next.numero)} · ${U.diffDays(today, next.fechaVencimiento)} día(s)` : 'Sin pendientes'}</div></div>
      <div class="card kpi"><div class="label">Saldo disponible</div><div class="value">${U.money(U.sum(vig.map((o) => L.saldo(o))), 0)}</div><div class="sub">en ${vig.length} órdenes vigentes</div></div>
    </div>
    <div class="grid g-main" style="margin-top:16px">
      <div class="card"><h2>🔔 Alertas y avisos <span class="muted small">aviso de vencimiento: ${cfg().diasAvisoVencimiento} días antes · <a href="#" data-act="nav" data-view="config">cambiar</a></span></h2>
        <div class="alerts">${alerts.length ? alerts.map(alertHtml).join('') : '<div class="callout ok"><b>Todo al día</b>No hay alertas pendientes.</div>'}</div></div>
      <div class="stack">
        <div class="card"><h2>🧭 Trámites en curso</h2>
          <table class="t compact"><tbody>${pend.map((r) => { const o = L.orden(r.ordenId); const id = L.identificador(r); return `<tr class="click" data-act="open-recibo" data-id="${r.id}"><td><b>${E(id.valor)}</b><div class="small muted">${E(short(o.proveedor, 30))} · ${U.perLabel(r.periodo)}</div></td><td>${badgeEtapa(r)}<div class="small muted" style="margin-top:3px">${E(L.ETAPAS[r.etapa].area)}</div></td><td class="num">${U.money(r.monto)}<div style="margin-top:3px">${badgeVenc(r)}</div></td></tr>`; }).join('') || '<tr><td class="muted">Sin trámites pendientes</td></tr>'}</tbody></table>
        </div>
        <div class="card"><h2>📥 Próximos recibos a descargar</h2>
          <table class="t"><tbody>${proximos.map(({ o, nx }) => { const d = U.diffDays(today, nx.fecha); return `<tr><td><b>${E(short(o.proveedor, 30))}</b><div class="small muted">${U.perLabel(nx.periodo)} · ${E(nx.fuente)}</div></td><td class="num">${U.fmtDate(nx.fecha)}<div>${d <= 0 ? `<span class="badge b-high">${d === 0 ? 'Hoy' : `Disponible hace ${-d} d`}</span>` : `<span class="badge b-gray">en ${d} d</span>`}</div></td><td><button class="btn sm" data-act="upload" data-orden="${o.id}">Subir</button></td></tr>`; }).join('')}</tbody></table>
          <div class="row" style="margin-top:10px"><button class="btn sm" data-act="export-ics">📅 Exportar alertas a Outlook (.ics)</button></div>
        </div>
      </div>
    </div>
    <h2 style="font-size:15px;margin:22px 0 10px">Órdenes vigentes</h2>
    <div class="grid g3">${vig.map(orderCard).join('')}</div>`;
  }
  function orderCard(o) {
    const c = L.contratado(o), f = L.facturado(o), s = c - f, av = f / c; const est = L.estadoOrden(o); const rec = L.recomendacion(o);
    const bar = rec.nivel === 'crit' ? 'crit' : rec.nivel === 'high' ? 'warn' : '';
    return `<div class="card order-card" data-act="open-orden" data-id="${o.id}">
      <div class="hd"><div><div class="num-o">${E(o.numero)}</div><div class="prov">${E(o.proveedor)}</div></div><span class="badge ${est.cls}">${est.label}</span></div>
      <div class="small">${E(o.servicio)}</div>
      <div><div class="row small" style="justify-content:space-between"><span>Avance ${U.pct(av)}</span><span>Saldo <b>${U.money(s)}</b></span></div><div class="bar ${bar}" style="margin-top:4px"><span style="width:${Math.min(100, av * 100)}%"></span></div></div>
      <div class="mini-stats"><div>Contratado<b>${U.money(c, 0)}</b></div><div>Cubre aprox.<b>${rec.cub.toFixed(1)} mes(es)</b></div><div>Vence<b>${U.fmtDate(L.terminoActual(o))}</b></div></div>
      ${rec.recs.length ? `<div class="callout ${rec.nivel === 'crit' ? 'crit' : 'high'} small">${E(rec.resumen)}</div>` : ''}
    </div>`;
  }

  /* ---------- Seguimiento (kanban) ---------- */
  function viewSeguimiento() {
    const cols = ['BLOQUEADO', 'CONFORMIDAD', 'EN_FIRMA', 'FIRMADA', 'RECEPCION', 'OBSERVADO', 'CONTABILIDAD', 'TESORERIA', 'PAGADO'];
    const today = L.today();
    return `<div class="callout info" style="margin-bottom:14px"><b>Flujo del trámite</b>Logística carga el recibo → el sistema genera la conformidad si el saldo cubre y la orden está vigente → firma (≤ 1 UIT: Ejecutivo de Logística; &gt; 1 UIT: además la Gerente de Administración) → Logística envía los 3 documentos a Recepción → Contabilidad registra en SIGAF → Tesorería paga. Hasta Recepción el trámite se identifica con el <b style="display:inline">N° de orden</b>; desde Contabilidad, con el <b style="display:inline">N° de recibo</b>.</div>
    <div class="kanban">${cols.map((e) => {
      let rs = S.state.recibos.filter((r) => r.etapa === e);
      if (e === 'PAGADO') rs = rs.filter((r) => U.diffDays(r.pago?.fecha || r.fechaEmision, today) <= 30);
      rs.sort((a, b) => a.fechaVencimiento.localeCompare(b.fechaVencimiento));
      const meta = L.ETAPAS[e];
      return `<div class="kcol ${e === 'BLOQUEADO' ? 'blocked' : e === 'OBSERVADO' ? 'observed' : ''}"><h3>${meta.label} <span>${rs.length}</span></h3><div class="small muted" style="margin:-6px 4px 10px">${meta.area}${e === 'PAGADO' ? ' · últimos 30 días' : ''}</div>
      ${rs.map((r) => { const o = L.orden(r.ordenId); const id = L.identificador(r); return `<div class="kcard" data-act="open-recibo" data-id="${r.id}"><div class="small muted">${id.tipo}</div><div class="id">${E(id.valor)}</div><div class="muted">${E(short(o.proveedor, 26))}</div><div class="row" style="justify-content:space-between;margin-top:6px"><span>${U.perLabel(r.periodo)}</span><span class="amt">${U.money(r.monto)}</span></div><div style="margin-top:6px">${badgeVenc(r)}${L.requiereGerente(r.monto) && ['CONFORMIDAD', 'EN_FIRMA'].includes(r.etapa) ? ' <span class="badge b-gray">&gt; 1 UIT</span>' : ''}</div></div>`; }).join('')}</div>`;
    }).join('')}</div>`;
  }

  /* ---------- Recibos ---------- */
  function viewRecibos() {
    const f = ui.filtros; const q = f.q.toLowerCase();
    let rs = S.state.recibos.filter((r) => (!f.orden || L.cargos(r).some((c) => c.ordenId === f.orden)) && (!f.etapa || r.etapa === f.etapa || (f.etapa === 'PEND' && r.etapa !== 'PAGADO')));
    if (q) rs = rs.filter((r) => { const o = L.orden(r.ordenId); return (r.numero + ' ' + o.numero + ' ' + L.numerosOrden(r) + ' ' + o.proveedor).toLowerCase().includes(q); });
    rs.sort((a, b) => b.periodo.localeCompare(a.periodo) || a.numero.localeCompare(b.numero));
    return `<div class="card" style="margin-bottom:16px"><div class="dropzone" id="dz"><div class="big">📄</div><b>Arrastra aquí el PDF del recibo</b> o haz clic para seleccionarlo<div class="small muted" style="margin-top:4px">Se leen automáticamente N° de recibo, suministro, mes facturado, fechas de emisión y vencimiento, monto y próxima facturación. Luego se genera la conformidad.</div></div>
      <div class="row" style="margin-top:10px;justify-content:center"><button class="btn sm" data-act="upload-manual">Registrar recibo sin PDF</button></div></div>
    <div class="card"><div class="row" style="margin-bottom:12px">
      <input class="field" style="padding:7px 10px;border:1px solid #cdd6d0;border-radius:7px;min-width:240px" placeholder="Buscar recibo, orden o proveedor…" value="${E(f.q)}" data-filter="q">
      <select data-filter="orden" style="padding:7px;border:1px solid #cdd6d0;border-radius:7px"><option value="">Todas las órdenes</option>${S.state.ordenes.map((o) => `<option value="${o.id}" ${f.orden === o.id ? 'selected' : ''}>${E(o.numero)} — ${E(short(o.proveedor, 30))}</option>`).join('')}</select>
      <select data-filter="etapa" style="padding:7px;border:1px solid #cdd6d0;border-radius:7px"><option value="">Todas las etapas</option><option value="PEND" ${f.etapa === 'PEND' ? 'selected' : ''}>Pendientes de pago</option>${Object.entries(L.ETAPAS).map(([k, v]) => `<option value="${k}" ${f.etapa === k ? 'selected' : ''}>${v.label}</option>`).join('')}</select>
      <span class="muted small">${rs.length} recibo(s)</span></div>
      <div class="table-wrap"><table class="t"><thead><tr><th>Recibo</th><th>Orden</th><th>Proveedor</th><th>Periodo</th><th>Emisión</th><th>Vencimiento</th><th class="right">Monto</th><th>Etapa</th><th>PDF</th></tr></thead><tbody>
      ${rs.map((r) => { const o = L.orden(r.ordenId); return `<tr class="click" data-act="open-recibo" data-id="${r.id}"><td class="mono"><b>${E(r.numero)}</b></td><td>${E(L.numerosOrden(r))}</td><td>${E(short(o.proveedor, 34))}</td><td>${U.perLabel(r.periodo)}</td><td>${U.fmtDate(r.fechaEmision)}</td><td>${U.fmtDate(r.fechaVencimiento)}<div>${r.etapa !== 'PAGADO' ? badgeVenc(r) : ''}</div></td><td class="num">${U.money(r.monto)}</td><td>${badgeEtapa(r)}</td><td>${r.archivo ? '📎' : '<span class="muted small">—</span>'}</td></tr>`; }).join('')}
      </tbody></table></div></div>`;
  }
  function mountDropzone(dz) {
    if (!dz) return;
    const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf'; inp.style.display = 'none'; dz.appendChild(inp);
    dz.addEventListener('click', (e) => { if (e.target !== inp) inp.click(); });
    inp.addEventListener('change', () => inp.files[0] && uploadRecibo({ file: inp.files[0], ordenId: dz.dataset.orden }));
    dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('over'); });
    dz.addEventListener('dragleave', () => dz.classList.remove('over'));
    dz.addEventListener('drop', (e) => { e.preventDefault(); dz.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) uploadRecibo({ file: f, ordenId: dz.dataset.orden }); });
  }

  /* ---------- Subir recibo ---------- */
  const normSum = (s) => String(s || '').replace(/[^\d]/g, '').replace(/^0+/, '');
  async function uploadRecibo({ file = null, ordenId = '', manual = false } = {}) {
    let campos = {}, aviso = '';
    if (!file && !manual) {
      const o = L.orden(ordenId);
      const ov = openModal(`<div class="modal-hd"><h2>Subir recibo${o ? ' — ' + E(o.numero) : ''}</h2><button class="x" data-x>×</button></div><div class="modal-bd">
        ${o?.portal ? `<div class="callout info"><b>1. Descarga el recibo</b>Desde el <a href="${E(o.portal)}" target="_blank" rel="noopener">portal del proveedor ↗</a> (suministro ${E(o.suministro)}).</div>` : ''}
        <div class="dropzone" id="dz2" data-orden="${o ? o.id : ''}"><div class="big">📄</div><b>Arrastra el PDF del recibo</b> o haz clic para elegirlo</div><button class="btn" data-manual>Registrar sin PDF</button></div>`);
      ov.querySelector('[data-x]').onclick = closeModal;
      ov.querySelector('[data-manual]').onclick = () => uploadRecibo({ ordenId, manual: true });
      mountDropzone(ov.querySelector('#dz2'));
      return;
    }
    if (file) {
      openModal(`<div class="modal-bd" style="align-items:center;padding:40px">⏳ Leyendo ${E(file.name)}…</div>`);
      try { campos = (await S.pdf.leerRecibo(file)).campos; aviso = Object.keys(campos).length >= 4 ? `<div class="callout ok"><b>Datos leídos del PDF</b>Los campos en verde se extrajeron automáticamente. Revísalos antes de guardar.</div>` : `<div class="callout high"><b>No se reconoció todo el formato</b>Completa los campos faltantes a mano.</div>`; }
      catch (e) { aviso = `<div class="callout high"><b>No se pudo leer el PDF automáticamente</b>${E(e.message)}. Completa los datos a mano; el PDF igual se adjuntará.</div>`; }
    }
    if (campos.deudaAnterior) aviso += `<div class="callout crit"><b>El recibo trae una deuda anterior de ${U.money(campos.deudaAnterior)}</b>Se registra solo el monto de este mes. Verifica si el recibo anterior ya se pagó.</div>`;
    // emparejar con la orden
    const vig = S.state.ordenes.filter((o) => o.estado !== 'CERRADA');
    let o = vig.find((x) => x.id === ordenId) || (campos.suministro && vig.find((x) => normSum(x.suministro) === normSum(campos.suministro))) || (campos.ruc && vig.find((x) => x.ruc === campos.ruc));
    if (o && !ordenId) aviso += `<div class="callout info"><b>Orden identificada: ${E(o.numero)}</b>Por ${campos.suministro && normSum(o.suministro) === normSum(campos.suministro) ? 'N° de suministro' : 'RUC del proveedor'}.</div>`;
    o = o || vig[0];
    const P = (k) => (campos[k] != null ? { parsed: true } : {});
    const fields = [
      { name: 'ordenId', label: 'Orden de servicio', type: 'select', value: o?.id, options: vig.map((x) => ({ value: x.id, label: `${x.numero} — ${short(x.proveedor, 34)} (sum. ${x.suministro})` })), full: true },
      { name: 'numero', label: 'N° de recibo', value: campos.numero || '', required: true, ...P('numero') },
      { name: 'periodo', label: 'Mes facturado', type: 'month', value: campos.periodo || U.periodoOf(L.today()), required: true, ...P('periodo') },
      { name: 'fechaEmision', label: 'Fecha de emisión', type: 'date', value: campos.fechaEmision || L.today(), required: true, ...P('fechaEmision') },
      { name: 'fechaVencimiento', label: 'Fecha de vencimiento', type: 'date', value: campos.fechaVencimiento || '', required: true, ...P('fechaVencimiento') },
      { name: 'monto', label: 'Monto a pagar (S/)', type: 'number', step: '0.01', value: campos.monto ?? '', required: true, ...P('monto') },
      { name: 'consumo', label: 'Consumo (opcional)', type: 'number', step: '0.01', value: campos.consumo ?? '', ...P('consumo') },
      { name: 'proxFact', label: 'Próxima fecha de facturación (opcional)', type: 'date', value: campos.proxFacturacion?.fechaFacturacion || '', hint: 'Si el recibo la indica, se usa para avisarte cuándo descargar el siguiente.', ...P('proxFacturacion') },
    ];
    const ov = openModal(`<div class="modal-hd"><h2>${file ? 'Recibo: ' + E(file.name) : 'Registrar recibo'}</h2><button class="x" data-x>×</button></div>
      <form class="modal-bd">${aviso}<div class="form">${fields.map(field).join('')}</div><div id="evalbox"></div></form>
      <div class="modal-ft"><button class="btn" data-x>Cancelar</button><button class="btn primary" data-ok>Guardar y generar conformidad</button></div>`, { wide: false });
    const form = ov.querySelector('form');
    ov.querySelectorAll('[data-x]').forEach((b) => (b.onclick = closeModal));
    const evalPreview = () => {
      const oo = L.orden(form.elements.ordenId.value); const monto = +form.elements.monto.value || 0; const fe = form.elements.fechaEmision.value;
      if (!oo) return;
      const saldo = L.saldo(oo); const term = L.terminoActual(oo); const prob = [];
      if (monto > saldo) prob.push(`El saldo disponible (${U.money(saldo)}) <b style="display:inline">no cubre</b> el monto (faltan ${U.money(monto - saldo)}). Quedará como "Requiere gestión": monto adicional (PBS), ampliación o nueva orden.`);
      if (fe && (campos.consumoHasta || fe) > term) prob.push(`La orden venció el ${U.fmtDate(term)}. Requiere ampliación con documento o nueva orden.`);
      const firmas = monto > cfg().uit ? `Ejecutivo de Logística <b style="display:inline">y</b> Gerente de Administración (monto &gt; 1 UIT = ${U.money(cfg().uit)})` : `Ejecutivo de Logística (monto ≤ 1 UIT)`;
      const dv = form.elements.fechaVencimiento.value ? U.diffDays(L.today(), form.elements.fechaVencimiento.value) : null;
      $('#evalbox').innerHTML = (prob.length ? `<div class="callout crit"><b>No se puede generar la conformidad todavía</b>${prob.join('<br>')}</div>` : `<div class="callout ok"><b>✔ El saldo cubre el recibo</b>Saldo actual ${U.money(saldo)} → después ${U.money(saldo - monto)}. Se generará la conformidad automáticamente.<br>Firma: ${firmas}.</div>`) + (dv != null && dv <= cfg().diasAvisoVencimiento ? `<div class="callout high" style="margin-top:8px"><b>Atención</b>El recibo vence en ${dv} día(s): prioriza este trámite.</div>` : '');
    };
    form.addEventListener('input', evalPreview); evalPreview();
    ov.querySelector('[data-ok]').onclick = async () => {
      const v = {}; for (const f of fields) { const el = form.elements[f.name]; v[f.name] = el.value.trim(); if (f.required && !v[f.name]) { el.focus(); toast('Completa: ' + f.label); return; } }
      if (S.state.recibos.some((r) => r.numero.toUpperCase() === v.numero.toUpperCase())) { toast('Ya existe un recibo con ese número.'); return; }
      const r = { id: U.uid('r'), ordenId: v.ordenId, numero: v.numero.toUpperCase(), periodo: v.periodo, fechaEmision: v.fechaEmision, fechaVencimiento: v.fechaVencimiento, monto: U.round2(+v.monto), consumo: v.consumo ? +v.consumo : null, unidadConsumo: L.orden(v.ordenId).unidad, archivo: null, historial: [] };
      if (campos.consumoHasta) r.consumoHasta = campos.consumoHasta;
      if (campos.proxFacturacion) r.proxFacturacion = { ...campos.proxFacturacion, fechaFacturacion: v.proxFact || campos.proxFacturacion.fechaFacturacion };
      else if (v.proxFact) r.proxFacturacion = { mes: U.periodoOf(v.proxFact), fechaFacturacion: v.proxFact };
      if (file) { try { r.archivo = await S.store.putFile(file); } catch (e) { toast('No se pudo guardar el PDF: ' + e.message); } }
      S.state.recibos.push(r);
      const ev = L.procesarNuevo(r); save(); closeModal();
      toast(ev.ok ? '✔ Recibo registrado y conformidad generada automáticamente.' : '⚠ Recibo registrado, pero requiere gestión: ' + ev.motivos.map((m) => m.tipo === 'SALDO' ? 'saldo insuficiente' : 'orden vencida').join(' y '), 5000);
      ui.drawer = { type: 'recibo', id: r.id }; render();
    };
  }

  /* ---------- Drawer de recibo ---------- */
  function renderDrawer() {
    $('#drawer')?.remove();
    const d = ui.drawer; if (!d) return;
    const html = d.type === 'recibo' ? drawerRecibo(L.recibo(d.id)) : drawerOrden(L.orden(d.id));
    if (!html) { ui.drawer = null; return; }
    const ov = document.createElement('div'); ov.className = 'overlay'; ov.id = 'drawer';
    ov.innerHTML = `<div class="drawer">${html}</div>`;
    ov.addEventListener('mousedown', (e) => { if (e.target === ov) { ui.drawer = null; ov.remove(); } });
    document.body.appendChild(ov);
    const dz = ov.querySelector('#dz-orden'); if (dz) mountDropzone(dz);
  }
  function stepper(r) {
    const cur = L.STEP_OF(r.etapa); const ci = L.STEPS.indexOf(cur); const bad = L.ETAPAS[r.etapa].bad;
    return `<div class="stepper">${L.STEPS.map((s, i) => `<div class="step ${i < ci || r.etapa === 'PAGADO' ? 'done' : ''} ${i === ci && r.etapa !== 'PAGADO' ? 'cur' : ''} ${i === ci && bad ? 'bad' : ''}"><span class="dot">${i < ci || r.etapa === 'PAGADO' ? '✓' : i === ci && bad ? '!' : ''}</span>${i === ci && bad ? L.ETAPAS[r.etapa].label : L.ETAPAS[s].label}</div>`).join('')}</div>`;
  }
  function drawerRecibo(r) {
    if (!r) return null;
    const o = L.orden(r.ordenId); const id = L.identificador(r); const g = L.requiereGerente(r.monto);
    const acts = L.acciones(r);
    const dv = U.diffDays(L.today(), r.fechaVencimiento);
    const conf = r.conformidad && r.etapa !== 'BLOQUEADO'; const cargos = L.cargos(r); const exc = !!r.cargos;
    return `<div class="drawer-hd"><div style="flex:1"><div class="small muted">${id.tipo === 'Orden' ? 'Trámite identificado por N° de orden' : 'Trámite identificado por N° de recibo (desde Contabilidad)'}</div><h2>${E(id.valor)} <span class="muted" style="font-weight:400;font-size:14px">· recibo ${E(r.numero)}</span></h2></div>${badgeEtapa(r)} <button class="x" data-act="close-drawer">×</button></div>
    <div class="drawer-bd">
      <div class="card">${stepper(r)}
        ${r.etapa === 'BLOQUEADO' ? `<div class="callout crit"><b>No se puede elaborar la conformidad</b>${(r.motivos || []).map((m) => E(m.texto)).join('<br>')}<br><br>Opciones: registrar un <b style="display:inline">monto adicional (PBS)</b>, una <b style="display:inline">ampliación con documento</b> si la orden venció, o asignar el recibo a una <b style="display:inline">nueva orden</b>. Revisa la recomendación en la orden.</div>` : ''}
        ${r.etapa === 'OBSERVADO' ? `<div class="callout high"><b>Observación de Recepción</b>${E(r.observacion || '')}</div>` : ''}
        ${r.etapa === 'EN_FIRMA' ? `<div class="callout info"><b>Firmas requeridas (${g ? 'monto > 1 UIT' : 'monto ≤ 1 UIT'})</b>Ejecutivo de Logística: ${r.firmas?.ejecutivo ? '✔ ' + U.fmtDate(r.firmas.ejecutivo) : '⏳ pendiente'}${g ? `<br>Gerente de Administración: ${r.firmas?.gerente && r.firmas.gerente !== 'NA' ? '✔ ' + U.fmtDate(r.firmas.gerente) : '⏳ pendiente'}` : ''}</div>` : ''}
        ${r.porConfirmar ? `<div class="callout high"><b>Confirma la etapa actual</b>El recibo se importó de tus carpetas. Usa "Actualizar etapa" para indicar si ya se firmó, se envió o se pagó.</div>` : ''}
        ${r.cargoNota ? `<div class="callout info"><b>Pago con otra orden</b>${E(r.cargoNota)}</div>` : ''}
        <div class="row" style="margin-top:12px">${r.etapa !== 'BLOQUEADO' ? `<button class="btn ${r.porConfirmar ? 'primary' : ''}" data-act="rec-etapa" data-id="${r.id}">Actualizar etapa</button>` : ''}${acts.map((a) => `<button class="btn ${a.primary ? 'primary' : a.danger ? 'danger' : ''}" data-act="rec-act" data-id="${r.id}" data-a="${a.id}">${E(a.label)}</button>`).join('')}
          ${['EN_FIRMA', 'FIRMADA', 'OBSERVADO'].includes(r.etapa) ? `<button class="btn" data-act="rec-mail" data-id="${r.id}">✉ Preparar correo</button>` : ''}</div>
      </div>
      <div class="grid g2">
        <div class="card"><h2>Recibo</h2><dl class="kv">
          <dt>N° recibo</dt><dd class="mono">${E(r.numero)}</dd><dt>Mes facturado</dt><dd>${U.perLong(r.periodo)}</dd>
          <dt>Emisión</dt><dd>${U.fmtDate(r.fechaEmision)}</dd><dt>Vencimiento</dt><dd>${U.fmtDate(r.fechaVencimiento)} ${r.etapa !== 'PAGADO' ? badgeVenc(r) : ''}</dd>
          <dt>Monto</dt><dd>${U.money(r.monto)}</dd>${r.consumo ? `<dt>Consumo</dt><dd>${U.num(r.consumo, 0)} ${E(r.unidadConsumo || '')}</dd>` : ''}
          ${r.proxFacturacion ? `<dt>Próx. facturación</dt><dd>${U.fmtDate(r.proxFacturacion.fechaFacturacion)}</dd>` : ''}
          ${r.sigaf ? `<dt>Registro SIGAF</dt><dd>${E(r.sigaf.registro)}</dd>` : ''}${r.pago ? `<dt>Pagado</dt><dd>${U.fmtDate(r.pago.fecha)}${r.pago.operacion ? ' · op. ' + E(r.pago.operacion) : ''}</dd>` : ''}
        </dl></div>
        <div class="card"><h2>Orden de servicio</h2><dl class="kv">
          <dt>Orden</dt><dd><a href="#" data-act="open-orden" data-id="${o.id}">${E(o.numero)}</a></dd><dt>Proveedor</dt><dd>${E(o.proveedor)}</dd>
          <dt>Suministro</dt><dd>${E(L.suministroDe(r))}</dd><dt>Vigencia</dt><dd>${U.fmtDate(o.inicio)} – ${U.fmtDate(L.terminoActual(o))}</dd>
          <dt>Saldo actual</dt><dd>${U.money(L.saldo(o))}</dd>
          ${exc ? `<dt>Se paga con</dt><dd>${cargos.map((c) => { const x = L.orden(c.ordenId); return `<a href="#" data-act="open-orden" data-id="${c.ordenId}">${E(x ? x.numero : '—')}</a>: ${U.money(c.monto)}`; }).join('<br>')}</dd>` : ''}
        </dl></div>
      </div>
      <div class="card"><h2>📂 Expediente: los 3 documentos</h2><div class="docs">
        <div class="doc"><div class="dt">1. Recibo del servicio</div>${r.archivo ? `<div class="muted">📎 ${E(r.archivo.nombre)}</div><button class="btn sm" data-act="file-open" ${fileAttr(r.archivo)}>Ver PDF</button>` : '<div class="muted">Registrado sin PDF</div>'}<button class="btn sm" data-act="rec-attach" data-id="${r.id}">${r.archivo ? 'Reemplazar' : 'Adjuntar'} PDF</button></div>
        <div class="doc"><div class="dt">2. Conformidad</div>${conf ? `<div class="muted">Generada ${U.fmtDate(r.conformidad.fecha)} · ${r.firmas && r.firmas.ejecutivo ? 'firmada' : 'sin firmar'}</div>${cargos.map((c) => `<button class="btn sm primary" data-act="conf-view" data-id="${r.id}" data-orden="${c.ordenId}">Ver / imprimir${cargos.length > 1 ? ' ' + E(L.orden(c.ordenId)?.numero || '') : ''}</button>`).join('')}` : '<div class="muted">Pendiente — se genera cuando el saldo cubre y la orden está vigente</div>'}${r.conformidadFirmada ? `<button class="btn sm" data-act="file-open" ${fileAttr(r.conformidadFirmada)}>Ver firmada</button>` : conf ? `<button class="btn sm" data-act="conf-attach" data-id="${r.id}">Adjuntar firmada</button>` : ''}</div>
        <div class="doc"><div class="dt">3. Orden de servicio</div><div class="muted">${E(o.numero)} · PBS ${E(o.pbs)}</div>${o.archivo ? `<button class="btn sm" data-act="file-open" ${fileAttr(o.archivo)}>Ver PDF</button>` : `<button class="btn sm" data-act="orden-attach" data-id="${o.id}">Adjuntar PDF</button>`}</div>
      </div></div>
      <div class="card"><h2>Historial</h2><ul class="timeline">${(r.historial || []).slice().reverse().map((h) => `<li class="${L.ETAPAS[h.etapa]?.bad ? 'bad' : ''}"><b>${U.fmtDate(h.fecha)}</b> · ${E(L.ETAPAS[h.etapa]?.label || h.etapa)} <span class="muted">— ${E(h.usuario)}</span><div class="muted">${E(h.nota)}</div></li>`).join('')}</ul>
        <div class="row" style="margin-top:12px"><button class="btn sm" data-act="rec-undo" data-id="${r.id}">↶ Deshacer último paso</button><button class="btn sm ghost" style="color:var(--crit)" data-act="rec-delete" data-id="${r.id}">Eliminar recibo</button></div></div>
    </div>`;
  }

  /* ---------- Drawer de orden ---------- */
  function drawerOrden(o) {
    if (!o) return null;
    const rs = L.recibosOrden(o.id); const est = L.estadoOrden(o); const rec = L.recomendacion(o);
    const c = L.contratado(o), f = L.facturado(o);
    return `<div class="drawer-hd"><div style="flex:1"><div class="small muted">Orden de servicio · PBS ${E(o.pbs)}</div><h2>${E(o.numero)}</h2></div><span class="badge ${est.cls}">${est.label}</span><button class="x" data-act="close-drawer">×</button></div>
    <div class="drawer-bd">
      <div class="card"><div class="small muted">${E(o.proveedor)} · RUC ${E(o.ruc)}</div><div style="font-weight:600;margin:4px 0 12px">${E(o.servicio)}</div>
        <div class="grid g4">
          <div class="kpi"><div class="label">Contratado</div><div class="value" style="font-size:19px">${U.money(c)}</div>${c !== o.montoContratado ? `<div class="sub">Original ${U.money(o.montoContratado)}</div>` : ''}</div>
          <div class="kpi"><div class="label">Facturado</div><div class="value" style="font-size:19px">${U.money(f)}</div><div class="sub">Avance ${U.pct(f / c)}</div></div>
          <div class="kpi"><div class="label">Saldo</div><div class="value" style="font-size:19px">${U.money(c - f)}</div><div class="sub">cubre ~${rec.cub.toFixed(1)} mes(es)</div></div>
          <div class="kpi"><div class="label">Vigencia</div><div class="value" style="font-size:19px">${U.fmtDate(L.terminoActual(o))}</div><div class="sub">desde ${U.fmtDate(o.inicio)}</div></div>
        </div>
        <div class="row" style="margin-top:14px">
          <button class="btn primary" data-act="upload" data-orden="${o.id}">Subir recibo</button>
          <button class="btn" data-act="orden-adicional" data-id="${o.id}">+ Monto adicional (PBS)</button>
          <button class="btn" data-act="orden-ampliacion" data-id="${o.id}">Ampliación</button>
          <button class="btn" data-act="pred-orden" data-id="${o.id}">📈 Predicción</button>
          <button class="btn" data-act="orden-edit" data-id="${o.id}">Editar</button>
          ${o.portal ? `<a class="btn" href="${E(o.portal)}" target="_blank" rel="noopener">Portal ↗</a>` : ''}
          ${o.estado !== 'CERRADA' ? `<button class="btn ghost" data-act="orden-close" data-id="${o.id}">Cerrar orden</button>` : ''}
        </div>
      </div>
      ${o.estado !== 'CERRADA' ? recomendacionHtml(o, rec) : ''}
      <div class="card"><h2>Recibos de la orden <span class="muted small">${rs.length}</span></h2><div class="table-wrap"><table class="t"><thead><tr><th>#</th><th>Periodo</th><th>Recibo</th><th>Vence</th><th class="right">Monto</th><th>Etapa</th></tr></thead><tbody>
        ${rs.map((r, i) => `<tr class="click" data-act="open-recibo" data-id="${r.id}"><td>${i + 1}</td><td>${U.perLabel(r.periodo)}</td><td class="mono">${E(r.numero)}</td><td>${U.fmtDate(r.fechaVencimiento)}</td><td class="num">${U.money(L.cargoEn(r, o.id))}${L.cargoEn(r, o.id) !== r.monto ? `<div class="small muted">de ${U.money(r.monto)}</div>` : ''}</td><td>${badgeEtapa(r)}</td></tr>`).join('') || '<tr><td colspan="6" class="muted">Aún no hay recibos</td></tr>'}
      </tbody></table></div></div>
      ${(o.adicionales.length || o.ampliaciones.length) ? `<div class="card"><h2>Gestiones registradas</h2><ul class="timeline">
        ${o.adicionales.map((a) => `<li><b>${U.fmtDate(a.fecha)}</b> · Monto adicional ${U.money(+a.monto)} (PBS ${E(a.pbs)})<div class="muted">${E(a.alcance || '')} ${E(a.nota || '')}</div></li>`).join('')}
        ${o.ampliaciones.map((a) => `<li><b>${U.fmtDate(a.fecha)}</b> · Ampliación hasta ${U.fmtDate(a.nuevaFechaTermino)}${+a.monto ? ' + ' + U.money(+a.monto) : ''} (doc. ${E(a.documento)})<div class="muted">${E(a.nota || '')}</div></li>`).join('')}
      </ul></div>` : ''}
      <div class="card"><h2>Datos</h2><dl class="kv"><dt>Suministro / cuenta</dt><dd>${E(o.suministro)}</dd><dt>Tipo</dt><dd>${E(o.tipo)}</dd><dt>Sede</dt><dd>${E(o.sede || '—')}</dd><dt>Emitida</dt><dd>${U.fmtDate(o.fecha)}</dd><dt>Cantidad × unitario</dt><dd>${o.cantidad} × ${U.money(o.unitario)}</dd><dt>Forma de pago</dt><dd>${E(o.formaPago || '—')}</dd><dt>PDF</dt><dd>${o.archivo ? `<a href="#" data-act="file-open" ${fileAttr(o.archivo)}>${E(o.archivo.nombre)}</a>` : `<a href="#" data-act="orden-attach" data-id="${o.id}">Adjuntar</a>`}</dd></dl>
        <div class="row" style="margin-top:12px"><button class="btn sm ghost" style="color:var(--crit)" data-act="orden-delete" data-id="${o.id}">Eliminar orden</button></div></div>
    </div>`;
  }
  function recomendacionHtml(o, rec) {
    const opts = Object.entries(rec.opciones);
    return `<div class="card"><h2>🧠 ¿Qué conviene hacer? <span class="muted small">según la predicción (${E(rec.fc.method)})</span></h2>
      <div class="callout ${rec.nivel === 'crit' ? 'crit' : rec.nivel === 'high' ? 'high' : 'ok'}" style="margin-bottom:12px">${E(rec.resumen)}</div>
      ${opts.length ? `<div class="grid g2">${opts.map(([k, op]) => { const isRec = rec.recs.includes(k); return `<div class="doc" style="${isRec ? 'border-color:var(--pp-green-2);box-shadow:0 0 0 2px rgba(45,106,62,.15)' : ''}">
        <div class="row" style="justify-content:space-between"><div class="dt">${E(op.titulo)}</div>${isRec ? `<span class="badge b-ok">Recomendado${rec.recs.length > 1 ? ' ' + (rec.recs.indexOf(k) + 1) : ''}</span>` : ''}</div>
        <div style="font-size:18px;font-weight:700">${U.money(op.monto, 0)}</div><div class="muted">${E(op.detalle)}</div>
        <div><button class="btn sm ${isRec ? 'primary' : ''}" data-act="${k === 'AMPLIACION' ? 'orden-ampliacion' : k === 'ANUAL' ? 'pbs-anual' : 'orden-adicional'}" data-id="${o.id}" data-monto="${op.monto}" data-alcance="${E(op.titulo)}">${k === 'ANUAL' ? 'Preparar PBS anual' : k === 'AMPLIACION' ? 'Registrar ampliación' : 'Registrar PBS adicional'}</button></div></div>`; }).join('')}</div>` : ''}
    </div>`;
  }

  /* ---------- Órdenes ---------- */
  function viewOrdenes() {
    const os = [...S.state.ordenes].sort((a, b) => (a.estado === 'CERRADA') - (b.estado === 'CERRADA') || b.fecha.localeCompare(a.fecha));
    return `<div class="row" style="margin-bottom:14px"><button class="btn primary" data-act="orden-new">+ Registrar orden de servicio</button><span class="muted small">El monto contratado se solicita en SIGAF; aquí se registra la orden para controlar saldo y vigencia.</span></div>
    <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Orden</th><th>PBS</th><th>Proveedor / servicio</th><th>Suministro</th><th>Vigencia</th><th class="right">Contratado</th><th class="right">Facturado</th><th class="right">Saldo</th><th>Estado</th></tr></thead><tbody>
    ${os.map((o) => { const c = L.contratado(o), f = L.facturado(o), est = L.estadoOrden(o); return `<tr class="click" data-act="open-orden" data-id="${o.id}"><td><b>${E(o.numero)}</b></td><td>${E(o.pbs)}</td><td>${E(short(o.proveedor, 34))}<div class="small muted">${E(short(o.servicio, 60))}</div></td><td>${E(o.suministro)}</td><td class="small">${U.fmtDate(o.inicio)} – ${U.fmtDate(L.terminoActual(o))}</td><td class="num">${U.money(c)}</td><td class="num">${U.money(f)}</td><td class="num"><b>${U.money(c - f)}</b><div class="bar" style="margin-top:4px;width:90px;margin-left:auto"><span style="width:${Math.min(100, (f / c) * 100)}%"></span></div></td><td><span class="badge ${est.cls}">${est.label}</span></td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  }
  async function ordenForm(o) {
    const isNew = !o; let parsed = {}; let archivo = null;
    const base = o || { numero: '', pbs: '', proveedor: '', ruc: '', servicio: '', suministro: '', tipo: 'Energía eléctrica', unidad: 'kWh', sede: '', montoContratado: '', cantidad: 12, unitario: '', fecha: L.today(), inicio: L.today(), termino: U.addDays(U.addMonthsDate(L.today(), 12), -1), formaPago: '10 días de presentado el Comprobante de Pago', portal: '', diaFacturacion: '' };
    const build = () => {
      const v = { ...base, ...parsed }; const P = (k) => (parsed[k] != null ? { parsed: true } : {});
      return [
        { name: 'numero', label: 'N° de orden', value: v.numero, required: true, ...P('numero') }, { name: 'pbs', label: 'N° PBS', value: v.pbs, ...P('pbs') },
        { name: 'proveedor', label: 'Proveedor', value: v.proveedor, required: true, full: true, ...P('proveedor') }, { name: 'ruc', label: 'RUC', value: v.ruc, ...P('ruc') },
        { name: 'suministro', label: 'N° suministro / cuenta', value: v.suministro, required: true, hint: 'Se usa para reconocer automáticamente los recibos.' },
        { name: 'servicio', label: 'Descripción del servicio', value: v.servicio, full: true, ...P('servicio') },
        { name: 'tipo', label: 'Tipo', type: 'select', value: v.tipo, options: ['Energía eléctrica', 'Agua y desagüe', 'Telecomunicaciones', 'Gas', 'Otro'].map((x) => ({ value: x, label: x })) },
        { name: 'unidad', label: 'Unidad de consumo', value: v.unidad }, { name: 'sede', label: 'Sede', value: v.sede },
        { name: 'montoContratado', label: 'Monto contratado (S/)', type: 'number', step: '0.01', value: v.montoContratado, required: true, ...P('montoContratado') },
        { name: 'cantidad', label: 'Cantidad (meses)', type: 'number', value: v.cantidad, ...P('cantidad') }, { name: 'unitario', label: 'Valor unitario mensual (S/)', type: 'number', step: '0.01', value: v.unitario, ...P('unitario') },
        { name: 'fecha', label: 'Fecha de la orden', type: 'date', value: v.fecha, ...P('fecha') }, { name: 'inicio', label: 'Fecha de inicio', type: 'date', value: v.inicio, required: true, ...P('inicio') },
        { name: 'termino', label: 'Fecha de término', type: 'date', value: v.termino, required: true, ...P('termino') }, { name: 'diaFacturacion', label: 'Día habitual de emisión del recibo', type: 'number', value: v.diaFacturacion, hint: 'Opcional; se aprende del historial.' },
        { name: 'portal', label: 'Portal del proveedor (para descargar recibos)', value: v.portal, full: true }, { name: 'formaPago', label: 'Forma de pago', value: v.formaPago, full: true },
      ];
    };
    const show = (msg = '') => {
      const ov = openModal(`<div class="modal-hd"><h2>${isNew ? 'Registrar orden de servicio' : 'Editar ' + E(o.numero)}</h2><button class="x" data-x>×</button></div>
        <form class="modal-bd">${isNew ? `<div class="dropzone" id="dz-o" style="padding:16px"><b>📄 Subir PDF de la orden</b> para completar los campos automáticamente</div>` : ''}${msg}<div class="form">${build().map(field).join('')}</div></form>
        <div class="modal-ft"><button class="btn" data-x>Cancelar</button><button class="btn primary" data-ok>Guardar</button></div>`, { wide: true });
      ov.querySelectorAll('[data-x]').forEach((b) => (b.onclick = closeModal));
      const dz = ov.querySelector('#dz-o');
      if (dz) {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'application/pdf'; inp.hidden = true; dz.appendChild(inp);
        dz.onclick = (e) => e.target !== inp && inp.click();
        const take = async (file) => {
          archivo = file; dz.innerHTML = '⏳ Leyendo…';
          try { parsed = (await S.pdf.leerOrden(file)).campos; show(`<div class="callout ok"><b>Datos leídos de ${E(file.name)}</b>Revisa los campos en verde y completa el N° de suministro.</div>`); }
          catch (e) { show(`<div class="callout high"><b>No se pudo leer el PDF</b>${E(e.message)}. Completa a mano; el PDF se adjuntará.</div>`); }
        };
        inp.onchange = () => inp.files[0] && take(inp.files[0]);
        dz.ondragover = (e) => { e.preventDefault(); dz.classList.add('over'); };
        dz.ondrop = (e) => { e.preventDefault(); e.dataTransfer.files[0] && take(e.dataTransfer.files[0]); };
      }
      ov.querySelector('[data-ok]').onclick = async () => {
        const form = ov.querySelector('form'); const v = {};
        for (const f of build()) { const el = form.elements[f.name]; v[f.name] = f.type === 'number' ? (el.value === '' ? null : +el.value) : el.value.trim(); if (f.required && (v[f.name] === '' || v[f.name] == null)) { el.focus(); toast('Completa: ' + f.label); return; } }
        if (!v.unitario && v.cantidad) v.unitario = U.round2(v.montoContratado / v.cantidad);
        if (isNew) {
          if (S.state.ordenes.some((x) => x.numero === v.numero)) { toast('Ya existe esa orden.'); return; }
          const no = { id: U.uid('o'), estado: 'VIGENTE', adicionales: [], ampliaciones: [], archivo: null, notas: '', ...v };
          if (archivo) no.archivo = await S.store.putFile(archivo);
          S.state.ordenes.push(no); save(); closeModal(); ui.drawer = { type: 'orden', id: no.id }; toast('Orden registrada.');
          if (ordenForm.onCreated) { const cb = ordenForm.onCreated; ordenForm.onCreated = null; cb(no); }
        } else { Object.assign(o, v); L.reevaluarBloqueados(o.id); save(); closeModal(); toast('Orden actualizada.'); }
        render();
      };
    };
    show();
  }

  /* ---------- Predicciones ---------- */
  function predOrden() {
    const vig = S.state.ordenes.filter((o) => o.estado !== 'CERRADA');
    return L.orden(ui.pred.orden) || vig[0];
  }
  function viewPredicciones() {
    const o = predOrden(); if (!o) return '<div class="card">No hay órdenes.</div>';
    const h = ui.pred.h; const serie = L.serie(o.suministro);
    const fc = L.forecast(serie, h, o.unitario);
    const tot = U.sum(fc.points.map((p) => p.v)); const bloq = L.bloqueadoMonto(o); const sal = L.saldo(o) - bloq;
    const rec = L.recomendacion(o);
    const vig = S.state.ordenes.filter((x) => x.estado !== 'CERRADA');
    return `<div class="card" style="margin-bottom:16px"><div class="row">
      <div class="field" style="min-width:320px"><label>Servicio / orden</label><select data-pred="orden">${vig.map((x) => `<option value="${x.id}" ${x.id === o.id ? 'selected' : ''}>${E(x.numero)} — ${E(short(x.proveedor, 32))} (${E(x.tipo)})</option>`).join('')}</select></div>
      <div class="field"><label>¿Cuántos meses quieres proyectar?</label><select data-pred="h">${[1, 2, 3, 6, 9, 12, 18, 24].map((n) => `<option value="${n}" ${n === h ? 'selected' : ''}>${n} mes${n > 1 ? 'es' : ''}</option>`).join('')}</select></div>
      <div class="field"><label>Margen de seguridad</label><select data-pred="margen">${[0, 5, 10, 15, 20].map((n) => `<option value="${n}" ${n === cfg().margen ? 'selected' : ''}>${n}%</option>`).join('')}</select></div>
      <div style="flex:1"></div><button class="btn" data-act="export-csv">⬇ Exportar CSV</button></div></div>
    <div class="grid g4" style="margin-bottom:16px">
      <div class="card kpi"><div class="label">Total estimado (${h} m)</div><div class="value">${U.money(tot, 0)}</div><div class="sub">con margen: ${U.money(tot * (1 + cfg().margen / 100), 0)}</div></div>
      <div class="card kpi"><div class="label">Promedio mensual estimado</div><div class="value">${U.money(tot / h, 0)}</div><div class="sub">orden: ${U.money(o.unitario, 0)}/mes</div></div>
      <div class="card kpi"><div class="label">Saldo disponible</div><div class="value">${U.money(L.saldo(o), 0)}</div><div class="sub">${bloq ? `<span style="color:var(--crit)">${U.money(bloq, 0)} en recibos bloqueados → faltan ${U.money(Math.max(0, -sal), 0)}</span>` : `cubre ~${rec.cub.toFixed(1)} mes(es)`}</div></div>
      <div class="card kpi"><div class="label">Precisión histórica</div><div class="value">${fc.mape != null ? '±' + (fc.mape * 100).toFixed(1) + '%' : '—'}</div><div class="sub">${fc.n} mes(es) de historial del suministro</div></div>
    </div>
    <div class="card" style="margin-bottom:16px"><h2>Historial y predicción — ${E(o.proveedor)} <span class="muted small">suministro ${E(o.suministro)}</span></h2>
      <div class="legend" style="margin-bottom:6px"><span><i></i>Monto real facturado</span><span><i class="dash"></i>Predicción</span><span><i class="band"></i>Rango probable (80%)</span><span><i class="ref"></i>Monto mensual de la orden</span></div>
      <div class="chart" id="chart"></div>
      <div class="small muted" style="margin-top:6px">Método: ${E(fc.method)}. ${fc.n < 6 ? 'Con pocos datos la predicción se apoya en el monto mensual previsto en la orden; mejora a medida que se cargan recibos.' : ''}</div>
      <details style="margin-top:10px"><summary class="small">Ver tabla de datos</summary><div class="table-wrap"><table class="t"><thead><tr><th>Periodo</th><th class="right">Estimado</th><th class="right">Mínimo probable</th><th class="right">Máximo probable</th><th class="right">Saldo restante estimado</th></tr></thead><tbody>
        ${(() => { let s = sal; return fc.points.map((p) => { s -= p.v; return `<tr><td>${U.perLabel(p.periodo)}</td><td class="num">${U.money(p.v)}</td><td class="num">${U.money(p.lo)}</td><td class="num">${U.money(p.hi)}</td><td class="num" style="${s < 0 ? 'color:var(--crit);font-weight:700' : ''}">${U.money(s)}</td></tr>`; }).join(''); })()}
      </tbody><tfoot><tr><td>Total</td><td class="num">${U.money(tot)}</td><td class="num">${U.money(U.sum(fc.points.map((p) => p.lo)))}</td><td class="num">${U.money(U.sum(fc.points.map((p) => p.hi)))}</td><td></td></tr></tfoot></table></div></details>
    </div>
    ${recomendacionHtml(o, rec)}`;
  }
  function mountChart() {
    const o = predOrden(); const el = $('#chart'); if (!o || !el) return;
    const hist = L.serie(o.suministro).slice(-24); const fc = L.forecast(L.serie(o.suministro), ui.pred.h, o.unitario);
    const all = [...hist.map((x) => ({ periodo: x.periodo, real: x.monto })), ...fc.points.map((p) => ({ periodo: p.periodo, ...p }))];
    const W = 960, H = 300, m = { l: 64, r: 90, t: 14, b: 30 };
    const maxV = Math.max(o.unitario || 0, ...all.map((d) => d.hi || d.real || 0)) * 1.1;
    const x = (i) => m.l + (all.length === 1 ? 0 : (i * (W - m.l - m.r)) / (all.length - 1));
    const y = (v) => m.t + (H - m.t - m.b) * (1 - v / maxV);
    const ticks = 4; const step = maxV / ticks; let g = '';
    for (let k = 0; k <= ticks; k++) { const v = k * step; g += `<line class="gridline" x1="${m.l}" x2="${W - m.r}" y1="${y(v)}" y2="${y(v)}"/><text class="axis-label" x="${m.l - 8}" y="${y(v) + 4}" text-anchor="end">${U.num(v, 0)}</text>`; }
    const every = Math.ceil(all.length / 14);
    all.forEach((d, i) => { if (i % every === 0 || i === all.length - 1) g += `<text class="axis-label" x="${x(i)}" y="${H - 8}" text-anchor="middle">${U.perLabel(d.periodo)}</text>`; });
    const hi = hist.length; const path = (pts) => pts.map((p, i) => `${i ? 'L' : 'M'}${p[0].toFixed(1)},${p[1].toFixed(1)}`).join('');
    const histPts = hist.map((d, i) => [x(i), y(d.monto)]);
    const fcPts = fc.points.map((p, j) => [x(hi + j), y(p.v)]);
    const band = fc.points.map((p, j) => [x(hi + j), y(p.hi)]).concat(fc.points.map((p, j) => [x(hi + j), y(p.lo)]).reverse());
    const join = hist.length ? [[x(hi - 1), y(hist[hi - 1].monto)], ...fcPts] : fcPts;
    let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="Historial y predicción de montos">${g}`;
    if (o.unitario) svg += `<line x1="${m.l}" x2="${W - m.r}" y1="${y(o.unitario)}" y2="${y(o.unitario)}" stroke="#8a968f" stroke-dasharray="2 4" stroke-width="1.5"/><text class="axis-label" x="${W - m.r + 6}" y="${y(o.unitario) + 4}">Orden ${U.num(o.unitario, 0)}</text>`;
    if (hist.length) svg += `<line x1="${x(hi - 1) + (x(1) - x(0)) / 2}" x2="${x(hi - 1) + (x(1) - x(0)) / 2}" y1="${m.t}" y2="${H - m.b}" stroke="#cfd8d2" stroke-width="1"/><text class="axis-label" x="${x(hi - 1) + (x(1) - x(0)) / 2 + 6}" y="${m.t + 10}">Predicción →</text>`;
    svg += `<path d="${path(band)}Z" fill="rgba(37,125,224,.13)" stroke="none"/>`;
    svg += `<path d="${path(join)}" fill="none" stroke="var(--series-1)" stroke-width="2" stroke-dasharray="6 5"/>`;
    if (hist.length) svg += `<path d="${path(histPts)}" fill="none" stroke="var(--series-1)" stroke-width="2"/>` + histPts.map((p) => `<circle cx="${p[0]}" cy="${p[1]}" r="3.5" fill="var(--series-1)" stroke="#fff" stroke-width="2"/>`).join('');
    if (hist.length) svg += `<text class="axis-label" x="${histPts[hi - 1][0] - 6}" y="${histPts[hi - 1][1] - 10}" text-anchor="end" style="font-weight:600;fill:var(--text)">Real</text>`;
    const lp = fcPts[fcPts.length - 1]; if (lp) svg += `<text class="axis-label" x="${lp[0] + 6}" y="${lp[1] + 4}" style="font-weight:600;fill:var(--text)">Predicción</text>`;
    const bw = all.length > 1 ? x(1) - x(0) : W;
    svg += `<line id="xh" y1="${m.t}" y2="${H - m.b}" stroke="#5d6b64" stroke-width="1" visibility="hidden"/>`;
    svg += all.map((d, i) => `<rect data-i="${i}" x="${x(i) - bw / 2}" y="${m.t}" width="${bw}" height="${H - m.t - m.b}" fill="transparent"/>`).join('');
    svg += '</svg>';
    el.innerHTML = svg + '<div class="tip" hidden></div>';
    const tip = el.querySelector('.tip'); const xh = el.querySelector('#xh'); const svgEl = el.querySelector('svg');
    el.querySelectorAll('rect[data-i]').forEach((r) => {
      r.addEventListener('mouseenter', () => {
        const i = +r.dataset.i; const d = all[i]; const scale = svgEl.getBoundingClientRect().width / W;
        xh.setAttribute('x1', x(i)); xh.setAttribute('x2', x(i)); xh.setAttribute('visibility', 'visible');
        tip.hidden = false; tip.style.left = x(i) * scale + 'px'; tip.style.top = y(d.real ?? d.hi) * scale + 'px';
        tip.innerHTML = d.real != null ? `<b>${U.perLong(d.periodo)}</b><br>Real: ${U.money(d.real)}` : `<b>${U.perLong(d.periodo)}</b> (predicción)<br>Estimado: ${U.money(d.v)}<br><span class="muted">Rango: ${U.money(d.lo)} – ${U.money(d.hi)}</span>`;
      });
      r.addEventListener('mouseleave', () => { tip.hidden = true; xh.setAttribute('visibility', 'hidden'); });
    });
  }

  /* ---------- Conformidades ---------- */
  function viewConformidades() {
    const rs = S.state.recibos.filter((r) => r.conformidad && r.etapa !== 'BLOQUEADO').sort((a, b) => b.conformidad.fecha.localeCompare(a.conformidad.fecha) || b.periodo.localeCompare(a.periodo)).slice(0, 60);
    return `<div class="callout info" style="margin-bottom:14px"><b>Generación automática</b>Al subir un recibo, si el saldo cubre el monto y la orden está vigente, el sistema arma la conformidad con todos los recibos de la orden (pagados y pendientes), el monto contratado, el facturado, el saldo restante y el avance. Firma: ≤ 1 UIT el Ejecutivo de Logística; &gt; 1 UIT también la Gerente de Administración.</div>
    <div class="card"><div class="table-wrap"><table class="t"><thead><tr><th>Generada</th><th>Orden</th><th>Recibo</th><th>Periodo</th><th class="right">Monto</th><th>Firmas</th><th>Etapa</th><th></th></tr></thead><tbody>
    ${rs.flatMap((r) => L.cargos(r).map((c) => ({ r, c }))).map(({ r, c }) => { const o = L.orden(c.ordenId); return `<tr><td>${U.fmtDate(r.conformidad.fecha)}</td><td><b>${E(o.numero)}</b></td><td class="mono">${E(r.numero)}</td><td>${U.perLabel(r.periodo)}</td><td class="num">${U.money(c.monto)}</td><td class="small">${L.requiereGerente(r.monto) ? 'Ejecutivo + Gerente' : 'Ejecutivo'}</td><td>${badgeEtapa(r)}</td><td><button class="btn sm" data-act="conf-view" data-id="${r.id}" data-orden="${c.ordenId}">Ver / imprimir</button></td></tr>`; }).join('')}
    </tbody></table></div></div>`;
  }
  function confDoc(r, oid) {
    const d = L.conformidad(r, oid); const o = d.o;
    const chunks = []; for (let i = 0; i < d.cols.length; i += 6) chunks.push(d.cols.slice(i, i + 6));
    return `<div class="conf-doc">
      <div class="c-hd">${LOGO()}<div class="c-title"><div class="p">${E(o.proveedor)}</div><div class="s">${E(o.servicio)}</div><div class="o">${E(o.numero)}</div></div><div></div></div>
      <div class="c-body">${LOGO('wm')}
        <div class="sum-title">N° SUMINISTRO ${E(o.suministro)}</div>
        <table class="tb-res"><tr><td>Monto Contratado</td><td>${U.moneyConf(d.contratado)}</td></tr><tr><td>Monto Facturado</td><td>${U.moneyConf(d.facturado)}</td></tr><tr><td>Saldo restante</td><td>${U.moneyConf(d.saldo)}</td></tr><tr><td>Avance del Contrato</td><td>${U.pct(d.avance)}</td></tr></table>
        ${chunks.map((ch) => `<table class="tb-per"><tr class="idx"><td class="blank"></td>${ch.map((c) => `<td>${c.n}</td>`).join('')}</tr>
          <tr class="per"><td class="lab">PERIODO</td>${ch.map((c) => `<td>${U.perLabel(c.periodo)}${c.hasta ? `<div style="font-weight:400;font-size:.8em">consumo al ${U.fmtDate(c.hasta)}</div>` : ''}</td>`).join('')}</tr>
          <tr><td class="lab">Estado</td>${ch.map((c) => `<td class="${c.estado === 'PAGADO' ? 'st-pag' : 'st-pen'}">${c.estado}</td>`).join('')}</tr>
          <tr><td style="font-weight:400">Número de Recibo</td>${ch.map((c) => `<td><span class="rec-link">${E(c.numero)}</span></td>`).join('')}</tr>
          <tr class="tot"><td class="lab">TOTAL</td>${ch.map((c) => `<td>${U.moneyConf(c.monto)}</td>`).join('')}</tr></table>`).join('')}
        <table class="tb-pay h"><tr><td>RECIBO A PAGAR N°</td><td>${d.idx}</td></tr></table>
        <table class="tb-det"><tr><td>Recibo N°:</td><td>${E(r.numero)}</td></tr><tr><td>Periodo de Facturación:</td><td>${U.perLabel(r.periodo)}</td></tr><tr><td>Estado:</td><td class="pen">PENDIENTE</td></tr><tr><td>MONTO A CANCELAR:</td><td class="amt">${U.num(d.monto)}</td></tr></table>${d.monto !== r.monto ? `<div style="font-size:.85em;margin-top:6px">Pago parcial: el recibo total es de ${U.money(r.monto)} y se cubre con ${E(L.cargos(r).map((c) => `${L.orden(c.ordenId)?.numero} (${U.money(c.monto)})`).join(' y '))}.</div>` : ''}
      </div>
      <div class="c-stamp-row"><span class="c-stamp">CONFORMIDAD DEL SERVICIO</span></div>
      <div class="c-signs">${d.firmantes.map((f) => `<div class="sign"><div class="ln">${E(f.nombre)}</div><div class="c">${E(f.cargo)}</div></div>`).join('')}</div>
      <div class="c-foot">Emisión del recibo: ${U.fmtDate(r.fechaEmision)} · Vencimiento: ${U.fmtDate(r.fechaVencimiento)} · Conformidad generada el ${U.fmtDate(d.fecha)}</div>
    </div>`;
  }
  function viewConf(r, oid) {
    const ov = openModal(`<div class="modal-hd"><h2>Conformidad — ${E(L.orden(oid || L.cargos(r)[0].ordenId).numero)} · ${U.perLabel(r.periodo)}</h2><button class="btn primary" data-print>🖨 Imprimir / Guardar PDF</button><button class="x" data-x>×</button></div><div class="modal-bd" style="background:#eef1ef;overflow:auto"><div id="print-area">${confDoc(r, oid)}</div></div>`, { wide: true });
    ov.querySelector('[data-x]').onclick = closeModal;
    ov.querySelector('[data-print]').onclick = () => window.print();
  }

  /* ---------- Configuración ---------- */
  function viewConfig() {
    const c = cfg();
    const f = (name, label, type, hint, extra = {}) => field({ name, label, type, hint, value: c[name], ...extra });
    return `<div class="grid g2"><div class="card"><h2>🔔 Alertas</h2><form id="cfg-form" class="form">
      ${f('diasAvisoVencimiento', 'Avisar antes del vencimiento del recibo (días)', 'number', 'Ej.: 5 días antes.')}
      ${f('diasAvisoNuevoRecibo', 'Avisar antes de que salga el nuevo recibo (días)', 'number', 'Según la fecha indicada en el recibo o el día habitual de emisión.')}
      ${f('diasAvisoOrden', 'Avisar antes del término de la orden (días)', 'number', 'Para tramitar a tiempo la ampliación o el PBS.')}
      ${f('diasEstancado', 'Aviso si un trámite no avanza en (días)', 'number')}
      ${f('mesesCoberturaMin', 'Avisar si el saldo cubre menos de (meses)', 'number')}
      ${f('margen', 'Margen de seguridad de las predicciones (%)', 'number')}
      ${f('mesesAmpliacion', 'Meses sugeridos para ampliación', 'number')}
      ${f('uit', 'Valor de la UIT (S/)', 'number', 'Define quién firma: ≤ 1 UIT Ejecutivo; > 1 UIT también Gerente.')}
      ${f('usuario', 'Usuario', 'text')}
      ${f('fechaReferencia', 'Fecha de referencia (demo)', 'date', 'Déjala vacía para usar la fecha real. Útil para simular otros días.')}
      ${field({ name: 'fEjN', label: 'Firmante 1 — nombre', value: c.firmantes.ejecutivo.nombre })}${field({ name: 'fEjC', label: 'Firmante 1 — cargo', value: c.firmantes.ejecutivo.cargo })}
      ${field({ name: 'fGeN', label: 'Firmante 2 (> 1 UIT) — nombre', value: c.firmantes.gerente.nombre })}${field({ name: 'fGeC', label: 'Firmante 2 — cargo', value: c.firmantes.gerente.cargo })}
      <div class="full row"><button class="btn primary" type="button" data-act="config-save">Guardar configuración</button></div></form></div>
    <div class="stack">
      <div class="card"><h2>🖥 Notificaciones del escritorio</h2><p class="small muted">Con la página abierta, el sistema revisa las alertas cada 30 minutos y muestra una notificación de Windows para las críticas y altas. Para recibir avisos aunque el sistema esté cerrado, exporta las fechas a tu calendario de Outlook.</p>
        <div class="row"><button class="btn ${c.notificaciones ? '' : 'primary'}" data-act="notif-toggle">${c.notificaciones ? 'Desactivar notificaciones' : 'Activar notificaciones'}</button><button class="btn" data-act="export-ics">📅 Exportar calendario (.ics)</button></div></div>
      <div class="card"><h2>☁ Supabase (opcional)</h2><p class="small muted">Para compartir los datos entre usuarios/equipos. 1) Crea un proyecto en Supabase, 2) ejecuta <span class="mono">supabase/schema.sql</span> en el SQL Editor, 3) pega aquí la URL y la clave <i>anon</i>.</p>
        <div class="form">${field({ name: 'sbUrl', label: 'Project URL', value: c.supabase.url, full: true })}${field({ name: 'sbKey', label: 'Anon key', value: c.supabase.key, full: true })}</div>
        ${S.store.lastError ? `<div class="callout crit" style="margin-top:8px">${E(S.store.lastError)}</div>` : ''}
        <div class="row" style="margin-top:10px">${S.store.mode === 'supabase' ? '<span class="badge b-ok">Conectado</span><button class="btn" data-act="sb-disconnect">Desconectar</button><button class="btn" data-act="sb-push">Subir datos locales</button>' : '<button class="btn primary" data-act="sb-connect">Conectar</button>'}</div></div>
      <div class="card"><h2>💾 Respaldo de datos</h2><p class="small muted">Los datos se guardan solo en este navegador. Descarga un respaldo con frecuencia; con él puedes recuperar todo o pasarlo a otra computadora. Los PDF adjuntados desde el sistema no se incluyen.</p>
        <div class="row"><button class="btn primary" data-act="backup-export">Descargar respaldo</button><button class="btn" data-act="backup-import">Restaurar respaldo</button>${S.REALES ? '<button class="btn danger" data-act="reales-load">Volver a cargar los datos de la carpeta</button>' : ''}</div></div>
      <div class="card"><h2>🧪 Datos de demostración</h2><p class="small muted">Restaura las 5 órdenes simuladas (incluida la CJ-0444-2026 con los recibos de Nov-26 y Dic-26) y su historial desde 2024.</p><button class="btn danger" data-act="reset-demo">Restaurar datos simulados</button></div>
    </div></div>`;
  }

  /* ---------- notificaciones ---------- */
  function notify() {
    if (!cfg().notificaciones || !('Notification' in window) || Notification.permission !== 'granted') return;
    const key = 'sia.notified.' + L.today(); const done = new Set(JSON.parse(localStorage.getItem(key) || '[]'));
    L.alertas().filter((a) => (a.nivel === 'crit' || a.nivel === 'high') && !done.has(a.key)).slice(0, 4).forEach((a) => { new Notification(a.titulo, { body: a.detalle, tag: a.key }); done.add(a.key); });
    localStorage.setItem(key, JSON.stringify([...done]));
  }

  /* ---------- acciones ---------- */
  function mailFor(r) {
    const o = { ...L.orden(r.ordenId), numero: L.numerosOrden(r) }; const g = L.requiereGerente(r.monto);
    let subject, body;
    if (r.etapa === 'EN_FIRMA') { subject = `Firma de conformidad - Orden ${o.numero} - Recibo ${r.numero}`; body = `Estimado(s):\n\nSe remite para su firma la conformidad del servicio "${o.servicio}" (orden ${o.numero}), recibo ${r.numero} de ${U.perLong(r.periodo)} por ${U.money(r.monto)}, con vencimiento el ${U.fmtDate(r.fechaVencimiento)}.\n${g ? 'Por superar 1 UIT requiere la firma del Ejecutivo de Logística y de la Gerente de Administración.' : 'Requiere la firma del Ejecutivo de Logística.'}\n\nSe adjuntan: recibo, conformidad y orden de servicio.\n\nSaludos,\n${cfg().usuario}`; }
    else if (r.etapa === 'FIRMADA') { subject = `Orden ${o.numero} - Recibo ${r.numero} - Conformidad firmada`; body = `Estimados de Recepción:\n\nSe remiten los tres documentos para su trámite de pago:\n1. Recibo ${r.numero} (${U.perLong(r.periodo)}) - ${U.money(r.monto)} - vence ${U.fmtDate(r.fechaVencimiento)}\n2. Conformidad del servicio firmada\n3. Orden de servicio ${o.numero}\n\nSaludos,\n${cfg().usuario}`; }
    else { subject = `Subsanación de observación - Orden ${o.numero} - Recibo ${r.numero}`; body = `Estimados de Recepción:\n\nRespecto a la observación "${r.observacion || ''}", se remite la documentación corregida (recibo, conformidad firmada y orden de servicio).\n\nSaludos,\n${cfg().usuario}`; }
    location.href = `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  }
  function pickFile(accept = 'application/pdf') { return new Promise((res) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.onchange = () => res(i.files[0] || null); i.click(); }); }

  async function registrarAdicional(o, monto, alcance) {
    const v = await ask({ title: `Monto adicional — ${o.numero}`, ok: 'Registrar', intro: `<div class="callout info">Registra el monto adicional aprobado (PBS en SIGAF). Al guardar, se re-evalúan los recibos bloqueados y se genera su conformidad si ya hay saldo.</div>`, fields: [
      { name: 'pbs', label: 'N° PBS', required: true }, { name: 'monto', label: 'Monto adicional (S/)', type: 'number', step: '0.01', value: monto || '', required: true },
      { name: 'fecha', label: 'Fecha de aprobación', type: 'date', value: L.today() }, { name: 'alcance', label: 'Alcance', value: alcance || '', hint: 'Ej.: para el recibo de Dic-26 / hasta fin de la orden' }, { name: 'nota', label: 'Nota', type: 'textarea', full: true },
    ] });
    if (!v) return;
    o.adicionales.push(v); const ok = L.reevaluarBloqueados(o.id); save();
    toast(`Monto adicional registrado. Nuevo saldo: ${U.money(L.saldo(o))}.` + (ok.length ? ` ✔ ${ok.length} conformidad(es) generada(s).` : ''), 5000); render();
  }
  async function registrarAmpliacion(o, monto) {
    const v = await ask({ title: `Ampliación — ${o.numero}`, ok: 'Registrar', intro: `<div class="callout info">Vence actualmente el ${U.fmtDate(L.terminoActual(o))}. Registra el documento de ampliación y la nueva fecha de término (y monto si la ampliación lo incluye).</div>`, fields: [
      { name: 'documento', label: 'Documento de ampliación', required: true }, { name: 'nuevaFechaTermino', label: 'Nueva fecha de término', type: 'date', value: U.addMonthsDate(L.terminoActual(o), cfg().mesesAmpliacion), required: true },
      { name: 'monto', label: 'Monto adicional incluido (S/)', type: 'number', step: '0.01', value: monto || 0 }, { name: 'fecha', label: 'Fecha', type: 'date', value: L.today() }, { name: 'nota', label: 'Nota', type: 'textarea', full: true },
    ] });
    if (!v) return;
    o.ampliaciones.push(v); const ok = L.reevaluarBloqueados(o.id); save();
    toast(`Ampliación registrada hasta ${U.fmtDate(v.nuevaFechaTermino)}.` + (ok.length ? ` ✔ ${ok.length} conformidad(es) generada(s).` : ''), 5000); render();
  }
  async function asignarNuevaOrden(r) {
    const o = L.orden(r.ordenId);
    const otras = S.state.ordenes.filter((x) => x.id !== o.id && x.estado !== 'CERRADA');
    const v = await ask({ title: `Asignar recibo ${r.numero} a otra orden`, ok: 'Asignar', fields: [{ name: 'destino', label: 'Orden destino', type: 'select', full: true, value: otras.find((x) => x.suministro === o.suministro)?.id || '__new', options: [{ value: '__new', label: '➕ Registrar una nueva orden…' }, ...otras.map((x) => ({ value: x.id, label: `${x.numero} — ${short(x.proveedor, 30)} (sum. ${x.suministro})` }))] }] });
    if (!v) return;
    const assign = (dest) => { r.ordenId = dest.id; delete r.cargos; delete r.cargoNota; r.historial.push({ etapa: 'BLOQUEADO', fecha: L.today(), nota: `Recibo reasignado de ${o.numero} a ${dest.numero}`, usuario: cfg().usuario }); const ev = L.evaluar(r); if (ev.ok) L.aplicarEvaluacion(r, `Asignado a la orden ${dest.numero}. Conformidad generada.`); else r.motivos = ev.motivos; save(); ui.drawer = { type: 'recibo', id: r.id }; render(); toast(ev.ok ? '✔ Conformidad generada con la nueva orden.' : 'Asignado, pero sigue requiriendo gestión.'); };
    if (v.destino === '__new') { ordenForm.onCreated = assign; ordenForm(null); } else assign(L.orden(v.destino));
  }

  async function cubrirConOtraOrden(r) {
    const o = L.orden(r.ordenId); const s = Math.max(0, L.evaluar({ ...r, cargos: null }).saldoAntes);
    const otras = S.state.ordenes.filter((x) => x.id !== o.id && x.estado !== 'CERRADA').sort((a, b) => (b.ruc === o.ruc) - (a.ruc === o.ruc));
    if (!otras.length) return toast('No hay otra orden vigente.');
    const v = await ask({ title: `Cubrir ${r.numero} con otra orden`, ok: 'Aplicar', intro: `<div class="callout info">Úsalo solo por excepción. El recibo es de ${U.money(r.monto)} y a ${E(o.numero)} le quedan ${U.money(s)}.</div>`, fields: [
      { name: 'destino', label: 'Orden que cubre', type: 'select', full: true, value: otras[0].id, options: otras.map((x) => ({ value: x.id, label: `${x.numero} — ${short(x.proveedor, 26)} — saldo ${U.money(L.saldo(x))}` })) },
      { name: 'modo', label: 'Cómo se reparte', type: 'select', full: true, value: s > 0 ? 'RESTO' : 'TODO', options: [{ value: 'RESTO', label: `Usar primero ${o.numero} y cubrir solo la diferencia` }, { value: 'TODO', label: 'Cargar todo el recibo a la otra orden' }] },
      { name: 'nota', label: 'Motivo', type: 'textarea', full: true }] });
    if (!v) return;
    const ev = L.cubrirConOtra(r, v.destino, v.modo, v.nota);
    save(); render(); toast(ev.ok ? '✔ Cargo registrado y conformidad generada.' : ev.motivos.map((m) => m.texto).join(' '), 6000);
  }

  const handlers = {
    nav: (d) => { ui.view = d.view; ui.drawer = null; render(); window.scrollTo(0, 0); },
    'open-recibo': (d) => { ui.drawer = { type: 'recibo', id: d.id }; renderDrawer(); },
    'open-orden': (d) => { ui.drawer = { type: 'orden', id: d.id }; renderDrawer(); },
    'close-drawer': () => { ui.drawer = null; $('#drawer')?.remove(); },
    upload: (d) => uploadRecibo({ ordenId: d.orden || '' }),
    'upload-manual': () => uploadRecibo({ manual: true }),
    'conf-view': (d) => viewConf(L.recibo(d.id), d.orden),
    'rec-etapa': async (d) => {
      const r = L.recibo(d.id);
      const v = await ask({ title: `Etapa actual del recibo ${r.numero}`, ok: 'Actualizar', fields: [
        { name: 'etapa', label: '¿En qué etapa está?', type: 'select', value: L.STEP_OF(r.etapa), options: L.STEPS.filter((s) => s !== 'RECIBIDO').map((s) => ({ value: s, label: L.ETAPAS[s].label })) },
        { name: 'fecha', label: 'Fecha en que pasó a esa etapa', type: 'date', value: L.today(), required: true }, { name: 'nota', label: 'Nota (opcional)', full: true }] });
      if (!v) return; const err = L.transicion(r, 'fijarEtapa', v); if (err) return toast(err); save(); render(); toast(`${r.numero}: ${L.ETAPAS[r.etapa].label}`);
    },
    'rec-act': async (d) => {
      const r = L.recibo(d.id); const o = L.orden(r.ordenId); let data = {};
      if (d.a === 'gestionAdicional') return registrarAdicional(o, U.ceilTo(Math.max(0, r.monto - L.evaluar(r).saldoAntes), 100), `Para el recibo ${r.numero} (${U.perLabel(r.periodo)})`);
      if (d.a === 'gestionAmpliacion') return registrarAmpliacion(o);
      if (d.a === 'gestionOtra') return cubrirConOtraOrden(r);
      if (d.a === 'gestionNueva') return asignarNuevaOrden(r);
      if (d.a === 'observar') { data = await ask({ title: 'Observación de Recepción', ok: 'Registrar', fields: [{ name: 'nota', label: 'Detalle de la observación', type: 'textarea', full: true, required: true }] }); if (!data) return; }
      if (d.a === 'subsanar') { data = await ask({ title: 'Subsanar observación', ok: 'Reenviar a Recepción', intro: `<div class="callout high">${E(r.observacion || '')}</div>`, fields: [{ name: 'nota', label: '¿Qué se corrigió?', type: 'textarea', full: true }] }); if (!data) return; }
      if (d.a === 'registrarSigaf') { data = await ask({ title: 'Registro en SIGAF', ok: 'Registrar y derivar a Tesorería', fields: [{ name: 'registro', label: 'N° de registro SIGAF', required: true }] }); if (!data) return; }
      if (d.a === 'pagar') { data = await ask({ title: 'Registrar pago', ok: 'Marcar como pagado', fields: [{ name: 'fecha', label: 'Fecha de pago', type: 'date', value: L.today() }, { name: 'operacion', label: 'N° de operación (opcional)' }] }); if (!data) return; }
      const err = L.transicion(r, d.a, data); if (err) { toast(err, 5000); render(); return; }
      save(); render(); toast(`${L.identificador(r).tipo} ${L.identificador(r).valor}: ${L.ETAPAS[r.etapa].label}`);
    },
    'rec-undo': (d) => { const r = L.recibo(d.id); const err = L.transicion(r, 'deshacer'); if (err) toast(err); else { save(); render(); } },
    'rec-delete': (d) => { if (!confirm('¿Eliminar este recibo? Esta acción no se puede deshacer.')) return; S.store.remove('recibo', d.id); ui.drawer = null; render(); },
    'rec-mail': (d) => mailFor(L.recibo(d.id)),
    'rec-attach': async (d) => { const f = await pickFile(); if (!f) return; const r = L.recibo(d.id); r.archivo = await S.store.putFile(f); save(); render(); toast('PDF adjuntado.'); },
    'conf-attach': async (d) => { const f = await pickFile(); if (!f) return; const r = L.recibo(d.id); r.conformidadFirmada = await S.store.putFile(f); save(); render(); toast('Conformidad firmada adjuntada.'); },
    'orden-attach': async (d) => { const f = await pickFile(); if (!f) return; const o = L.orden(d.id); o.archivo = await S.store.putFile(f); save(); render(); toast('PDF de la orden adjuntado.'); },
    'file-open': async (d) => {
      if (d.ruta) { // PDF original en la carpeta compartida: solo se puede abrir si el sistema se abrió como archivo
        if (location.protocol !== 'file:') { toast('Abre el sistema con doble clic en index.html para ver este PDF: ' + d.ruta, 7000); return; }
        window.open('file:///' + d.ruta.split('/').map((p, i) => (i ? encodeURIComponent(p) : p)).join('/'), '_blank'); return;
      }
      const url = await S.store.getFileURL(d.key); if (url) window.open(url, '_blank'); else toast('No se encontró el archivo en este equipo.'); },
    'orden-new': () => ordenForm(null),
    'orden-edit': (d) => ordenForm(L.orden(d.id)),
    'orden-adicional': (d) => registrarAdicional(L.orden(d.id), d.monto ? +d.monto : '', d.alcance || ''),
    'orden-ampliacion': (d) => registrarAmpliacion(L.orden(d.id), d.monto ? +d.monto : 0),
    'pbs-anual': async (d) => {
      const o = L.orden(d.id); const rec = L.recomendacion(o); const pts = rec.fc.points.slice(rec.mr, rec.mr + 12);
      const csv = ['Periodo;Monto estimado;Con margen'].concat(pts.map((p) => `${U.perLabel(p.periodo)};${p.v.toFixed(2)};${(p.v * (1 + cfg().margen / 100)).toFixed(2)}`)).concat([`TOTAL;${U.sum(pts.map((p) => p.v)).toFixed(2)};${d.monto}`]).join('\n');
      U.download(`PBS_${o.suministro}_${pts[0]?.periodo || ''}_12m.csv`, '\ufeff' + csv, 'text/csv');
      toast('Se descargó el sustento mensual para el PBS anual (CSV). Al aprobarse en SIGAF, registra la nueva orden.', 6000);
    },
    'orden-close': (d) => { if (!confirm('¿Marcar la orden como cerrada? Ya no generará alertas.')) return; L.orden(d.id).estado = 'CERRADA'; save(); render(); },
    'orden-delete': (d) => { if (L.recibosOrden(d.id).length || S.state.recibos.some((r) => r.ordenId === d.id)) { toast('La orden tiene recibos; elimínalos primero o ciérrala.'); return; } if (!confirm('¿Eliminar la orden?')) return; S.store.remove('orden', d.id); ui.drawer = null; render(); },
    'pred-orden': (d) => { ui.pred.orden = d.id; ui.view = 'predicciones'; ui.drawer = null; render(); },
    'export-ics': () => { U.download('alertas-pago-servicios.ics', L.ics(), 'text/calendar'); toast('Abre el archivo .ics para agregar los recordatorios a Outlook.', 5000); },
    'export-csv': () => {
      const o = predOrden(); const fc = L.forecast(L.serie(o.suministro), ui.pred.h, o.unitario);
      const csv = ['Periodo;Estimado;Minimo;Maximo'].concat(fc.points.map((p) => `${U.perLabel(p.periodo)};${p.v.toFixed(2)};${p.lo.toFixed(2)};${p.hi.toFixed(2)}`)).join('\n');
      U.download(`prediccion_${o.numero}_${ui.pred.h}m.csv`, '\ufeff' + csv, 'text/csv');
    },
    'config-save': () => {
      const f = $('#cfg-form').elements; const c = cfg();
      ['diasAvisoVencimiento', 'diasAvisoNuevoRecibo', 'diasAvisoOrden', 'diasEstancado', 'mesesCoberturaMin', 'margen', 'mesesAmpliacion', 'uit'].forEach((k) => { c[k] = +f[k].value; });
      c.usuario = f.usuario.value.trim() || c.usuario; c.fechaReferencia = f.fechaReferencia.value;
      c.firmantes = { ejecutivo: { nombre: f.fEjN.value, cargo: f.fEjC.value }, gerente: { nombre: f.fGeN.value, cargo: f.fGeC.value } };
      save(); render(); toast('Configuración guardada.');
    },
    'notif-toggle': async () => {
      const c = cfg();
      if (!c.notificaciones) { if (!('Notification' in window)) return toast('Este navegador no soporta notificaciones.'); const p = await Notification.requestPermission(); if (p !== 'granted') return toast('Permiso de notificaciones denegado.'); c.notificaciones = true; localStorage.removeItem('sia.notified.' + L.today()); }
      else c.notificaciones = false;
      save(); render();
    },
    'sb-connect': async () => {
      const c = cfg(); const url = $('[name=sbUrl]').value.trim(), key = $('[name=sbKey]').value.trim(); if (!url || !key) return toast('Ingresa URL y clave.');
      try { await S.store.useSupabase(url, key, false); c.supabase = { url, key }; S.store.lastError = null; save(); toast('Conectado a Supabase.'); }
      catch (e) { S.store.lastError = e.message; toast(e.message, 6000); }
      render();
    },
    'sb-disconnect': () => { S.store.disconnect(); cfg().supabase = { url: '', key: '' }; save(); render(); },
    'sb-push': async () => { const c = cfg(); await S.store.useSupabase(c.supabase.url, c.supabase.key, true); toast('Datos locales subidos a Supabase.'); render(); },
    'backup-export': () => { U.download(`respaldo-pagos-${L.today()}.json`, JSON.stringify({ ordenes: S.state.ordenes, recibos: S.state.recibos }, null, 1), 'application/json'); toast('Respaldo descargado. Contiene datos de PERUPETRO: guárdalo en un lugar seguro.', 5000); },
    'backup-import': async () => {
      const f = await pickFile('.json,application/json'); if (!f) return; let d;
      try { d = JSON.parse(await f.text()); } catch (e) { return toast('El archivo no es un respaldo válido.'); }
      if (!Array.isArray(d.ordenes) || !Array.isArray(d.recibos)) return toast('El archivo no es un respaldo válido.');
      if (!confirm(`El respaldo tiene ${d.ordenes.length} órdenes y ${d.recibos.length} recibos. Se reemplazarán los datos actuales. ¿Continuar?`)) return;
      S.store.replace(d); ui.drawer = null; render(); toast('Respaldo restaurado.');
    },
    'reales-load': () => { if (!confirm('Se perderán los cambios hechos en el sistema desde la carga inicial. Descarga antes un respaldo. ¿Continuar?')) return; S.store.replace(S.REALES); ui.drawer = null; render(); toast('Datos reales cargados de nuevo.'); },
    'reset-demo': () => { if (!confirm(S.state.demo ? 'Se reemplazarán todos los datos por los simulados. ¿Continuar?' : 'ATENCIÓN: se borrarán tus datos REALES y se pondrán datos simulados. Descarga antes un respaldo. ¿Continuar?')) return; S.store.reset(); ui.drawer = null; render(); toast('Datos simulados restaurados.'); },
  };

  document.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]'); if (!el) return;
    if (el.tagName === 'A' && !el.getAttribute('target')) e.preventDefault();
    const fn = handlers[el.dataset.act]; if (!fn) return;
    e.stopPropagation(); fn(el.dataset);
  });
  document.addEventListener('input', (e) => {
    const k = e.target.dataset?.filter; if (k === 'q') { ui.filtros.q = e.target.value; const pos = e.target.selectionStart; render(); const i = $('[data-filter=q]'); i.focus(); i.setSelectionRange(pos, pos); }
  });
  document.addEventListener('change', (e) => {
    const k = e.target.dataset?.filter; if (k && k !== 'q') { ui.filtros[k] = e.target.value; render(); }
    const p = e.target.dataset?.pred; if (p) { if (p === 'margen') { cfg().margen = +e.target.value; save(); } else ui.pred[p] = p === 'h' ? +e.target.value : e.target.value; render(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') { if ($('#modal')) closeModal(); else if (ui.drawer) { ui.drawer = null; $('#drawer')?.remove(); } } });

  /* ---------- arranque ---------- */
  (async function start() {
    await S.store.init();
    render();
    setInterval(render.bind(null), 30 * 60 * 1000);
  })();
})(window.SIA);
