/* Lectura de PDFs con pdf.js (CDN) y extracción de campos del recibo y de la orden de servicio.
 * Si no hay internet o el formato no se reconoce, el usuario completa los campos a mano. */
(function (S) {
  const U = S.U;
  const PDFJS = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js';
  const WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const MES = { ENERO: 1, FEBRERO: 2, MARZO: 3, ABRIL: 4, MAYO: 5, JUNIO: 6, JULIO: 7, AGOSTO: 8, SETIEMBRE: 9, SEPTIEMBRE: 9, OCTUBRE: 10, NOVIEMBRE: 11, DICIEMBRE: 12 };
  const MES3 = { ENE: 1, FEB: 2, MAR: 3, ABR: 4, MAY: 5, JUN: 6, JUL: 7, AGO: 8, SET: 9, SEP: 9, OCT: 10, NOV: 11, DIC: 12, JAN: 1, APR: 4, AUG: 8, DEC: 12 };
  const amt = (s) => parseFloat(String(s).replace(/,/g, ''));

  async function lib() {
    if (window.pdfjsLib) return window.pdfjsLib;
    await new Promise((res, rej) => { const s = document.createElement('script'); s.src = PDFJS; s.onload = res; s.onerror = () => rej(new Error('Sin conexión para cargar el lector de PDF')); document.head.appendChild(s); });
    window.pdfjsLib.GlobalWorkerOptions.workerSrc = WORKER;
    return window.pdfjsLib;
  }

  async function text(file) {
    const pdfjs = await lib();
    const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
    let out = '';
    for (let i = 1; i <= Math.min(doc.numPages, 4); i++) {
      const tc = await (await doc.getPage(i)).getTextContent();
      out += tc.items.map((it) => it.str + (it.hasEOL ? '\n' : ' ')).join('') + '\n';
    }
    return out.replace(/[ \t]+/g, ' ');
  }

  function parseRecibo(t) {
    const f = {}; const T = t.toUpperCase();
    let m;
    if ((m = T.match(/RECIBO\s*(?:N[°º]?\s*)?([A-Z]\d{2,4}-\d{5,10})/))) f.numero = m[1];
    else if ((m = T.match(/\b([A-Z]{1,2}\d{2,3}-\d{5,10})\b/))) f.numero = m[1];
    if ((m = T.match(/SUMINISTRO\s*(?:ES)?\s*:?\s*([\d.]{5,12})/))) f.suministro = m[1];
    if ((m = T.match(/RUC\s*:?\s*(\d{11})/))) f.ruc = m[1];
    if ((m = T.match(/MES\s+FACTURADO\s*:?\s*([A-ZÁÉÍÓÚ]+)[\s-]+(\d{4})/))) { const n = MES[m[1].normalize('NFD').replace(/[\u0300-\u036f]/g, '')]; if (n) f.periodo = `${m[2]}-${U.pad(n)}`; }
    // Próxima facturación: "2027-01 2026-12-31 2027-01-08 2027-01-23"
    let rest = T;
    if ((m = T.match(/(\d{4}-\d{2})\s+(\d{4}-\d{2}-\d{2})\s+(\d{4}-\d{2}-\d{2})\s+(\d{4}-\d{2}-\d{2})/))) {
      f.proxFacturacion = { mes: m[1], fechaLectura: m[2], fechaFacturacion: m[3], fechaPago: m[4] };
      rest = T.replace(m[0], ' ');
    }
    const iE = rest.search(/FECHA\s+(DE\s+)?EMISI/);
    if (iE >= 0) {
      const ds = rest.slice(iE).match(/\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4}/g) || [];
      const iso = (s) => (s.includes('/') ? s.split('/').reverse().join('-') : s);
      if (ds[0]) f.fechaEmision = iso(ds[0]);
      if (ds[1]) f.fechaVencimiento = iso(ds[1]);
    }
    if (!f.fechaVencimiento && (m = rest.match(/VENCIMIENTO\s*:?\s*(\d{4}-\d{2}-\d{2}|\d{2}\/\d{2}\/\d{4})/))) f.fechaVencimiento = m[1].includes('/') ? m[1].split('/').reverse().join('-') : m[1];
    if ((m = T.match(/MONTO\s+A\s+PAGAR\s*S\/\.?\s*\**\s*([\d,]+\.\d{2})/)) || (m = T.match(/TOTAL\s+S\/\.?\s*\**\s*([\d,]+\.\d{2})/)) || (m = T.match(/TOTAL\s+MES\s*([\d,]+\.\d{2})/))) f.monto = amt(m[1]);
    if ((m = T.match(/(\d[\d,]*\.?\d*)\s*KW\.?H/))) f.consumo = amt(m[1]);
    else if ((m = T.match(/(\d[\d,]*\.?\d*)\s*M3/))) f.consumo = amt(m[1]);
    if (!f.periodo && f.fechaEmision) f.periodo = f.fechaEmision.slice(0, 7);
    return f;
  }

  function parseOrden(t) {
    const f = {}; const T = t.replace(/\s+/g, ' '); const TU = T.toUpperCase();
    let m;
    if ((m = TU.match(/ORDEN DE SERVICIO\s*N[O°º]?\.?\s*([A-Z]{1,3}-\d{3,5}-\d{4})/)) || (m = TU.match(/\b([A-Z]{2}-\d{4}-\d{4})\b/))) f.numero = m[1];
    if ((m = TU.match(/PBS\s*:?\s*(\d{4,7})/))) f.pbs = m[1];
    if ((m = TU.match(/RUC\s*:?\s*(\d{11})/))) f.ruc = m[1];
    if ((m = T.match(/Proveedor\s*:\s*(.+?)\s+(?:Proceso|Tel[eé]fono|RUC|Direcci)/i))) f.proveedor = m[1].trim();
    if ((m = T.match(/(Servicio de [^0-9]{10,160}?)(?:\s+\d{2}\.\d{3}|\s+Unidad|$)/i))) f.servicio = m[1].trim();
    if ((m = TU.match(/UNIDAD\s+(\d+)\s+([\d,]+\.\d{2})\s+([\d,]+\.\d{2})/))) { f.cantidad = +m[1]; f.unitario = amt(m[2]); f.montoContratado = amt(m[3]); }
    if (!f.montoContratado) { const all = (T.match(/\d{1,3}(?:,\d{3})*\.\d{2}/g) || []).map(amt); if (all.length) f.montoContratado = Math.max(...all); }
    const d4 = [...TU.matchAll(/(\d{2})-([A-Z]{3})-(\d{4})/g)].map((x) => `${x[3]}-${U.pad(MES3[x[2]] || 1)}-${x[1]}`);
    if (d4[0]) f.inicio = d4[0]; if (d4[1]) f.termino = d4[1];
    if ((m = TU.match(/FECHA\s*:\s*(\d{2})-([A-Z]{3})-(\d{2})\b/))) f.fecha = `20${m[3]}-${U.pad(MES3[m[2]] || 1)}-${m[1]}`;
    return f;
  }

  S.pdf = {
    async leerRecibo(file) { const t = await text(file); return { campos: parseRecibo(t), texto: t }; },
    async leerOrden(file) { const t = await text(file); return { campos: parseOrden(t), texto: t }; },
    parseRecibo, parseOrden,
  };
})(window.SIA);
