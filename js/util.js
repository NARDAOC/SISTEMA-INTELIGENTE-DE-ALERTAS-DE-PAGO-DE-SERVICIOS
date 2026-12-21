/* Utilidades generales: fechas, periodos, montos, escape HTML. */
window.SIA = window.SIA || {};
(function (S) {
  const pad = (n) => String(n).padStart(2, '0');
  const MESES = ['Ene', 'Feb', 'Mar', 'Abr', 'May', 'Jun', 'Jul', 'Ago', 'Set', 'Oct', 'Nov', 'Dic'];
  const MESES_LARGO = ['Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio', 'Julio', 'Agosto', 'Setiembre', 'Octubre', 'Noviembre', 'Diciembre'];

  const U = {
    MESES, MESES_LARGO, pad,
    parseD(s) { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); },
    fmtISO(d) { return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; },
    addDays(s, n) { const d = U.parseD(s); d.setDate(d.getDate() + n); return U.fmtISO(d); },
    addMonthsDate(s, k) { const d = U.parseD(s); d.setMonth(d.getMonth() + k); return U.fmtISO(d); },
    diffDays(a, b) { return Math.round((U.parseD(b) - U.parseD(a)) / 864e5); },
    fmtDate(s) { if (!s) return '—'; const [y, m, d] = s.split('-'); return `${d}/${m}/${y}`; },
    fmtDateLong(s) { if (!s) return '—'; const d = U.parseD(s); return `${d.getDate()} ${MESES[d.getMonth()].toLowerCase()} ${d.getFullYear()}`; },
    // Periodo = 'YYYY-MM' (mes facturado del recibo)
    periodoOf(dateStr) { return dateStr.slice(0, 7); },
    addMonths(p, k) { let [y, m] = p.split('-').map(Number); m += k; y += Math.floor((m - 1) / 12); m = ((m - 1) % 12 + 12) % 12 + 1; return `${y}-${pad(m)}`; },
    monthsBetween(a, b) { const [y1, m1] = a.split('-').map(Number); const [y2, m2] = b.split('-').map(Number); return (y2 - y1) * 12 + (m2 - m1); },
    perLabel(p) { const [y, m] = p.split('-'); return `${MESES[+m - 1]}-${y.slice(2)}`; },
    perLong(p) { const [y, m] = p.split('-'); return `${MESES_LARGO[+m - 1]} ${y}`; },
    dateInPeriod(p, day) { const [y, m] = p.split('-').map(Number); const last = new Date(y, m, 0).getDate(); return `${p}-${pad(Math.min(day, last))}`; },
    money(n, dec = 2) {
      if (n == null || isNaN(n)) return '—';
      return 'S/ ' + Number(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
    },
    moneyConf(n) { return 'S/.' + Number(n).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }); },
    num(n, dec = 2) { return Number(n).toLocaleString('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec }); },
    pct(n) { return (n * 100).toFixed(2) + '%'; },
    ceilTo(n, step) { return Math.ceil(n / step) * step; },
    round2(n) { return Math.round(n * 100) / 100; },
    esc(s) { return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
    uid(prefix = 'id') { return prefix + '-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 7); },
    median(a) { if (!a.length) return NaN; const s = [...a].sort((x, y) => x - y); const h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; },
    mean(a) { return a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN; },
    std(a) { if (a.length < 2) return 0; const m = U.mean(a); return Math.sqrt(a.reduce((s, x) => s + (x - m) ** 2, 0) / (a.length - 1)); },
    sum(a) { return a.reduce((x, y) => x + y, 0); },
    linreg(ys) {
      const n = ys.length; if (n < 2) return { a: ys[0] || 0, b: 0 };
      const xm = (n - 1) / 2, ym = U.mean(ys); let num = 0, den = 0;
      ys.forEach((y, i) => { num += (i - xm) * (y - ym); den += (i - xm) ** 2; });
      const b = den ? num / den : 0; return { a: ym - b * xm, b };
    },
    rng(seed) { // mulberry32: datos demo reproducibles
      return function () { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    },
    download(name, content, type = 'text/plain') {
      const blob = content instanceof Blob ? content : new Blob([content], { type });
      const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name;
      document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 500);
    },
  };
  S.U = U;
})(window.SIA);
