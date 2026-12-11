/* Maquetación del informe PDF (formato 4:3, igual que el informe manual).
   Página = 1080 x 810 px  →  PDF 720 x 540 pt */
'use strict';

const Report = (() => {
  const W = 1080, H = 810;
  const NAVY = '#1d2f6f', BLUE = '#2a4fa8', GREEN = '#4caf50', ORANGE = '#f39c12', GREY = '#c4c9d4', PURPLE = '#6a4bc4';
  const MESES = ['ENERO', 'FEBRERO', 'MARZO', 'ABRIL', 'MAYO', 'JUNIO', 'JULIO', 'AGOSTO', 'SEPTIEMBRE', 'OCTUBRE', 'NOVIEMBRE', 'DICIEMBRE'];
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const pl = (n, a, b) => (n === 1 ? a : b);
  const fitFs = (t, base, lim) => { const L = String(t || '').length; return L <= lim ? base : Math.max(10.5, base * lim / L); };
  const pct1 = (x) => (x * 100).toFixed(1).replace('.', ',') + '%';

  // ---------- iconos dibujados en canvas (sin SVG para evitar problemas en Safari) ----------
  const PATHS = {
    pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
    cone: 'M10 2h4l1.3 4.5H8.7zM8.2 8.5h7.6l1.3 4.5H6.9zM6.3 15h11.4l1.4 4.5H4.9zM3 20.5h18V23H3z',
    people: 'M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z',
    chart: 'M3.5 18.49l6-6.01 4 4L22 6.92l-1.41-1.41-7.09 7.97-4-4L2 16.99z',
    clock: 'M11.99 2C6.47 2 2 6.48 2 12s4.47 10 9.99 10C17.52 22 22 17.52 22 12S17.52 2 11.99 2zM12 20c-4.42 0-8-3.58-8-8s3.58-8 8-8 8 3.58 8 8-3.58 8-8 8zm.5-13H11v6l5.25 3.15.75-1.23-4.5-2.67z',
    cal: 'M19 4h-1V2h-2v2H8V2H6v2H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 16H5V9h14v11zM7 11h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2zM7 15h2v2H7zm4 0h2v2h-2zm4 0h2v2h-2z',
    clip: 'M19 3h-4.18C14.4 1.84 13.3 1 12 1c-1.3 0-2.4.84-2.82 2H5c-1.1 0-2 .9-2 2v14c0 1.1.9 2 2 2h14c1.1 0 2-.9 2-2V5c0-1.1-.9-2-2-2zm-7 0c.55 0 1 .45 1 1s-.45 1-1 1-1-.45-1-1 .45-1 1-1zm-2 14l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z',
    digger: 'M1.5 19.5h12.5v2.5H1.5zM2.5 15h10.5v3.5H2.5zM4 11h6v3.5H4zM9.2 11.3l5.6-6.8 6.2 3.6-.9 1.4-5-2.7-4.2 5.3zM18.6 9.4l3.9 5.6h-5.6z',
    check: 'M9 16.2L4.8 12l-1.4 1.4L9 19 21 7l-1.4-1.4z',
    play: 'M8 5v14l11-7z',
    warn: 'M12 3L2 21h20L12 3zm1 15h-2v-2h2v2zm0-4h-2v-4h2v4z',
    dot: 'M12 7a5 5 0 100 10 5 5 0 000-10z'
  };
  const _ic = {};
  function icon(name, color = '#fff', size = 48) {
    const k = name + color + size;
    if (_ic[k]) return _ic[k];
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    g.scale(size / 24, size / 24);
    g.fillStyle = color;
    g.fill(new Path2D(PATHS[name]));
    return (_ic[k] = c.toDataURL('image/png'));
  }
  // círculo de progreso para las casillas de la ficha
  function ringIcon(p) {
    const k = 'ring' + p;
    if (_ic[k]) return _ic[k];
    const s = 64, c = document.createElement('canvas');
    c.width = c.height = s;
    const g = c.getContext('2d');
    g.lineWidth = 9;
    g.strokeStyle = '#d3d8e2';
    g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 7, 0, Math.PI * 2); g.stroke();
    if (p > 0) {
      g.strokeStyle = p === 100 ? NAVY : '#24356f';
      g.beginPath(); g.arc(s / 2, s / 2, s / 2 - 7, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * p / 100); g.stroke();
    }
    return (_ic[k] = c.toDataURL('image/png'));
  }
  // donut con segmentos
  function donut(vals, colors, size = 260, thick = 0.3) {
    const c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const tot = vals.reduce((a, b) => a + b, 0) || 1;
    const r = size / 2 - 4, lw = r * thick;
    g.lineWidth = lw;
    let a0 = -Math.PI / 2;
    if (!vals.some((v) => v > 0)) { g.strokeStyle = GREY; g.beginPath(); g.arc(size / 2, size / 2, r - lw / 2, 0, Math.PI * 2); g.stroke(); }
    vals.forEach((v, i) => {
      if (!v) return;
      const a1 = a0 + Math.PI * 2 * v / tot;
      g.strokeStyle = colors[i];
      g.beginPath(); g.arc(size / 2, size / 2, r - lw / 2, a0, a1); g.stroke();
      a0 = a1;
    });
    return c.toDataURL('image/png');
  }

  // ---------- utilidades de imagen ----------
  const loadImg = (src) => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('No se pudo cargar ' + String(src).slice(0, 40))); i.src = src; });
  // recorta la foto al tamaño exacto del hueco (como object-fit: cover)
  async function cover(src, w, h, k = 2) {
    if (!src) return null;
    const img = await loadImg(src);
    const c = document.createElement('canvas');
    c.width = Math.round(w * k); c.height = Math.round(h * k);
    const s = Math.max(c.width / img.naturalWidth, c.height / img.naturalHeight);
    const dw = img.naturalWidth * s, dh = img.naturalHeight * s;
    c.getContext('2d').drawImage(img, (c.width - dw) / 2, (c.height - dh) / 2, dw, dh);
    return c.toDataURL('image/jpeg', 0.85);
  }
  const dmy = (iso) => iso.split('-').reverse().join('/');
  const largo = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d} DE ${MESES[m - 1]} DE ${y}`; };
  const obsDe = (it) => it.obs || `${it.operarios} ${it.operarios === 1 ? 'operario' : 'operarios'}`;

  // ---------- portada ----------
  async function portada(st) {
    const img = await loadImg('assets/portada.jpg');
    const c = document.createElement('canvas');
    c.width = img.naturalWidth; c.height = img.naturalHeight;
    const g = c.getContext('2d');
    const k = c.width / W;
    g.drawImage(img, 0, 0);
    // fecha
    g.fillStyle = '#fff';
    g.fillRect(96 * k, 614 * k, 470 * k, 56 * k);
    g.fillStyle = '#16216a';
    let fs = 46;
    const txt = largo(st.fecha);
    do { g.font = `700 ${fs * k}px Oswald, "Arial Narrow", sans-serif`; fs -= 1; } while (g.measureText(txt).width > 450 * k && fs > 20);
    g.textBaseline = 'alphabetic';
    g.fillText(txt, 100 * k, 664 * k);
    // código inspector
    g.fillStyle = '#fff';
    g.fillRect(740 * k, 758 * k, 320 * k, 40 * k);
    g.fillStyle = '#111';
    g.font = `700 ${22 * k}px Inter, Arial, sans-serif`;
    g.textAlign = 'center';
    g.fillText(`Código inspector: ${st.inspector}`, 885 * k, 788 * k);
    return c.toDataURL('image/jpeg', 0.88);
  }

  // ---------- estilos de las páginas ----------
  const CSS = `
  .rp{position:relative;width:${W}px;height:${H}px;background:#fff;overflow:hidden;font-family:Inter,Arial,sans-serif;color:#1a2233}
  .rp *{box-sizing:border-box}
  .rp .abs{position:absolute}
  .rp .osw{font-family:Oswald,'Arial Narrow',sans-serif;font-weight:700}
  .rp .frame{position:absolute;left:8px;top:22px;width:1064px;height:756px;border:2px solid ${BLUE};border-radius:12px}
  .rp .insp{position:absolute;right:20px;bottom:6px;font-size:13px}
  .rp .hdr-title{position:absolute;left:220px;width:690px;top:44px;text-align:center;color:${NAVY};font-size:29px;line-height:1;letter-spacing:.2px;border-bottom:2px solid ${BLUE};padding-bottom:8px}
  .rp .hdr-sub{position:absolute;left:220px;width:690px;top:96px;text-align:center;color:${NAVY};font-size:18px}
  .rp .hdr-sub b{font-family:Oswald,sans-serif;font-weight:500;font-size:20px}
  .rp .hdr-sub .f{display:inline-block;min-width:150px;border-bottom:2px solid #333;font-family:'Courier New',monospace;font-weight:700;font-size:21px;letter-spacing:1px;color:#111}
  /* ficha */
  .card{position:absolute;width:512px;height:304px;border:1.6px solid ${BLUE};border-radius:8px;background:#fff}
  .card .tab{position:absolute;left:-1px;top:-1px;height:27px;padding:0 20px;background:${NAVY};color:#fff;border-radius:7px 0 8px 0;font-size:16px;line-height:27px;letter-spacing:.3px}
  .card .ph{position:absolute;right:10px;top:8px;width:186px;height:250px;background:#e8ecf4;border-radius:2px}
  .card .ph img{width:100%;height:100%;display:block}
  .card .ph .no{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:#8a93a8;font-size:13px;text-align:center}
  .row{position:absolute;left:8px;width:300px;border:1px solid #c8d2e8;border-radius:5px;background:#fff}
  .row .ic{position:absolute;left:-1px;top:-1px;bottom:-1px;width:34px;background:${NAVY};border-radius:5px 0 0 5px;display:flex;align-items:center;justify-content:center}
  .row .ic img{width:22px;height:22px}
  .row .lb{position:absolute;left:44px;font-size:9.5px;font-weight:700;color:#222;text-transform:uppercase;line-height:1.15}
  .row .val{position:absolute;left:100px;right:8px;text-align:center;font-weight:700;font-size:14.5px;border-bottom:1px solid #444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:20px}
  .row .box{position:absolute;left:150px;width:46px;height:26px;border:1.5px solid #333;border-radius:3px;text-align:center;font-weight:700;font-size:17px;line-height:23px}
  .pcts{position:absolute;left:42px;top:22px;width:250px;display:flex;justify-content:space-between}
  .pcts .c{width:46px;text-align:center}
  .pcts img{width:24px;height:24px;display:block;margin:0 auto 2px}
  .pcts .t{font-size:8.5px;font-weight:700}
  .pcts .x{width:12px;height:12px;border:1.2px solid #333;margin:3px auto 0;font-size:11px;line-height:9px;font-weight:700;text-align:center}
  .obsl{position:absolute;left:42px;top:78px;font-size:9px;font-weight:700}
  .obsv{position:absolute;left:42px;right:8px;top:88px;text-align:center;font-weight:700;font-size:13.5px;border-bottom:1px solid #444;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .foot{position:absolute;left:8px;right:10px;top:266px;height:30px;border:1px solid #c8d2e8;border-radius:15px;display:flex;align-items:center;padding:0 10px;font-size:10px;font-weight:700;gap:6px}
  .foot img{width:18px;height:18px}
  .foot .v{font-family:'Courier New',monospace;font-size:14px;border-bottom:1px solid #444;padding:0 6px;font-weight:700}
  .foot .sep{margin:0 10px;font-size:16px;color:#666}
  .foot .cod{flex:1;text-align:center;font-family:'Courier New',monospace;font-size:14px;border-bottom:1px solid #444;font-weight:700}
  /* resumen */
  .kpi{position:absolute;top:132px;height:48px;width:258px;border:1.5px solid ${BLUE};border-radius:8px;display:flex;align-items:center;gap:10px;padding:0 14px;background:#f4f7fd}
  .kpi img{width:34px;height:34px}
  .kpi .n{font-size:38px;color:${NAVY};line-height:1}
  .kpi .l{font-size:19px;color:${NAVY};line-height:1}
  .kpi .j{font-size:15px;color:${NAVY};line-height:1.15}
  table.tb{position:absolute;border-collapse:collapse;font-size:11.5px;table-layout:fixed}
  .tb th{background:${NAVY};color:#fff;font-size:7.5px;font-weight:700;height:22px;padding:0 2px;border:1px solid #fff;text-transform:uppercase}
  .tb td{border:1px solid #c8d2e8;padding:1px 4px;text-align:center;vertical-align:middle;overflow:hidden}
  .tb td.n{font-family:Oswald,sans-serif;font-weight:700;font-size:19px;color:${NAVY}}
  .tb td.u{text-align:left;font-weight:600;line-height:1.1;font-size:12px}
  .tb td.a{font-size:10.5px;line-height:1.05}
  .tb td.o{font-family:Oswald,sans-serif;font-weight:700;font-size:18px}
  .tb td.f{padding:2px}
  .tb td.f img{display:block;width:100%}
  .tb td.c{font-size:10px;font-weight:600;white-space:nowrap;padding:1px 2px}
  .pn{position:absolute;top:456px;height:232px;border:1.5px solid ${BLUE};border-radius:10px;background:#fff}
  .pn .ph2{position:absolute;left:8px;right:8px;top:-1px;height:24px;background:${NAVY};color:#fff;border-radius:0 0 8px 8px;text-align:center;font-family:Oswald,sans-serif;font-weight:500;font-size:13px;line-height:24px;letter-spacing:.3px}
  .lg{display:flex;align-items:center;gap:6px;font-size:12px;margin:3px 0}
  .lg i{display:inline-block;width:12px;height:12px;border-radius:50%}
  .bar{height:14px;border-radius:2px}
  .ob{display:flex;gap:8px;align-items:flex-start;font-size:12.5px;margin-bottom:7px;line-height:1.25}
  .ob .bub{flex:none;width:24px;height:24px;border-radius:50%;display:flex;align-items:center;justify-content:center}
  .ob .bub img{width:16px;height:16px}
  .ob ul{margin:2px 0 0;padding-left:14px;font-size:11px}
  `;

  function header(st, withSub = true) {
    return `
      <img class="abs" src="assets/escudo.png" style="left:22px;top:34px;height:96px">
      <img class="abs" src="assets/logo-epg.png" style="right:22px;top:34px;height:70px">
      ${withSub ? `<div class="hdr-title osw">INSPECCIÓN DEL SERVICIO DE MANTENIMIENTO URBANO</div>
      <div class="hdr-sub">Ayuntamiento de El Puerto de Santa María &nbsp;&nbsp;|&nbsp;&nbsp; <b>FECHA:</b> <span class="f">${dmy(st.fecha)}</span></div>` : ''}`;
  }

  async function cardHTML(it, n, x, y) {
    const foto = await cover(it.foto, 186, 250);
    const pcts = [0, 25, 50, 75, 100].map((p) => `
      <div class="c"><img src="${ringIcon(p)}"><div class="t">${p === 0 ? 'INICIO' : p + ' %'}</div><div class="x">${it.pct === p ? '×' : ''}</div></div>`).join('');
    return `
    <div class="card" style="left:${x}px;top:${y}px">
      <div class="tab osw">INSPECCIÓN ${n}</div>
      <div class="row" style="top:34px;height:32px"><div class="ic"><img src="${icon('pin')}"></div>
        <div class="lb" style="top:11px">Dirección:</div><div class="val" style="top:4px;font-size:${fitFs(it.direccion, 14.5, 25)}px">${esc(it.direccion)}</div></div>
      <div class="row" style="top:70px;height:32px"><div class="ic"><img src="${icon('cone')}"></div>
        <div class="lb" style="top:11px">Obra:</div><div class="val" style="top:4px;font-size:${fitFs(it.tipo, 14.5, 22)}px">${esc(it.tipo)}</div></div>
      <div class="row" style="top:106px;height:46px"><div class="ic"><img src="${icon('people')}"></div>
        <div class="lb" style="top:6px">Número de<br>operarios<br>presentes:</div><div class="box" style="top:9px;${it.maquinistas ? 'left:116px' : ''}">${it.operarios}</div>
        ${it.maquinistas ? `<div class="lb" style="top:15px;left:176px">Maquinistas:</div><div class="box" style="top:9px;left:246px;width:40px">${it.maquinistas}</div>` : ''}</div>
      <div class="row" style="top:156px;height:106px"><div class="ic"><img src="${icon('chart')}"></div>
        <div class="lb" style="top:6px">Porcentaje de ejecución:</div>
        <div class="pcts">${pcts}</div>
        <div class="obsl">OBSERVACIONES:</div><div class="obsv" style="font-size:${fitFs(obsDe(it), 13.5, 30)}px">${esc(obsDe(it))}</div></div>
      <div class="ph">${foto ? `<img src="${foto}">` : '<div class="no">Sin fotografía</div>'}</div>
      <div class="foot"><img src="${icon('clock', NAVY)}">HORA DE INSPECCIÓN: <span class="v">${esc(it.hora)}</span>
        <span class="sep">|</span> COD. GECOR: <span class="cod" style="font-size:${fitFs(it.codigo, 14, 16)}px">${esc(it.codigo || 'No tiene')}</span></div>
    </div>`;
  }

  async function fichaPage(st, items, startN) {
    const pos = [[22, 140], [546, 140], [22, 458], [546, 458]];
    let cards = '';
    for (let i = 0; i < items.length; i++) cards += await cardHTML(items[i], startN + i, pos[i][0], pos[i][1]);
    return `<div class="rp"><div class="frame"></div>${header(st)}${cards}<div class="insp">Código inspector:${esc(st.inspector)}</div></div>`;
  }

  // ---------- estadísticas ----------
  function stats(vis, pend) {
    const N = vis.length;
    const operTot = vis.reduce((a, i) => a + (i.compartido ? 0 : i.operarios), 0);
    const maq = vis.reduce((a, i) => a + (i.maquinistas || 0), 0);
    const horas = vis.map((i) => i.hora).filter(Boolean).sort();
    const term = vis.filter((i) => i.pct === 100);
    const sinIni = vis.filter((i) => i.pct === 0);
    const ejec = N - term.length - sinIni.length;
    const avance = N ? vis.reduce((a, i) => a + (i.pct || 0), 0) / N / 100 : 0;
    const conPers = vis.filter((i) => i.operarios > 0 || i.maquinistas > 0).length;
    const grupo = (t) => (/^cala/i.test(t) ? 'Calas' : t || 'Otros');
    const porTipoOper = {}, porTipoN = {};
    vis.forEach((i) => { const g = grupo(i.tipo); porTipoOper[g] = (porTipoOper[g] || 0) + i.operarios; porTipoN[g] = (porTipoN[g] || 0) + 1; });
    const calas = vis.filter((i) => /^cala/i.test(i.tipo)).length;
    const compartidos = [...new Set(vis.filter((i) => i.compartido).map((i) => i.direccion))];
    return { N, operTot, maq, ini: horas[0], fin: horas[horas.length - 1], term, sinIni, ejec, avance, conPers, porTipoOper, porTipoN, calas, compartidos, pend };
  }

  function bars(obj, max = 3) {
    const ent = Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, max);
    const top = Math.max(1, ...ent.map((e) => e[1]));
    const cols = [ORANGE, GREEN, '#3b7dd8', PURPLE];
    return ent.map(([k, v], i) => `
      <div style="display:flex;align-items:center;gap:6px;margin:5px 0;font-size:12px">
        <div style="width:62px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${esc(k)}</div>
        <div style="flex:1"><div class="bar" style="width:${Math.max(6, (v / top) * 100)}%;background:${cols[i]}"></div></div>
        <div class="osw" style="width:22px;text-align:right;font-size:15px">${v}</div></div>`).join('');
  }

  async function tableHTML(rows, startN, x, y, w, rowH) {
    const fw = 80, fh = rowH - 5;
    let tr = '';
    const clamp = (txt, fs, lh) => `<div style="font-size:${fs}px;line-height:${lh}px;max-height:${lh * 2}px;overflow:hidden;word-break:break-word">${esc(txt)}</div>`;
    for (let i = 0; i < rows.length; i++) {
      const it = rows[i];
      const f = await cover(it.foto, fw - 4, fh, 1.6);
      const ufs = fitFs(it.direccion, 12, 30), tipo = String(it.tipo || '').replace(/Telecomunicaciones/i, 'Telecom.');
      tr += `<tr style="height:${rowH}px"><td class="n">${startN + i}</td><td class="u">${clamp(it.direccion, ufs, Math.min(13, Math.floor((rowH - 3) / 2)))}</td><td class="a">${clamp(tipo, 10.5, 12)}</td>
        <td class="o">${it.operarios}</td><td class="o">${it.maquinistas || '—'}</td>
        <td class="f">${f ? `<img src="${f}" style="height:${fh}px">` : ''}</td><td>${esc(it.hora)}</td><td class="c" style="font-size:${fitFs(it.codigo, 10, 14)}px">${esc(it.codigo || 'No tiene')}</td></tr>`;
    }
    return `<table class="tb" style="left:${x}px;top:${y}px;width:${w}px">
      <colgroup><col style="width:28px"><col style="width:114px"><col style="width:64px"><col style="width:48px"><col style="width:52px"><col style="width:${fw}px"><col style="width:40px"><col></colgroup>
      <tr><th>Nº</th><th>Ubicación</th><th>Actuación</th><th>Operarios</th><th>Maquinistas</th><th>Fotografía</th><th>Hora</th><th>Código GECOR</th></tr>${tr}</table>`;
  }

  // ---------- reparto de la tabla entre páginas ----------
  // Las filas miden siempre ROW px, así que se sabe exactamente cuántas caben y los paneles nunca tapan nada.
  const ROW = 30, TH = 22, PANEL_TOP = 456, PIE_TOP = 700;
  const cabe = (top, bottom) => 2 * Math.floor((bottom - top - 6 - TH) / ROW); // dos columnas
  const CAP = {
    resumenConPaneles: cabe(186, PANEL_TOP),   // 16
    resumenSolo: cabe(186, PIE_TOP),           // 32
    contConPaneles: cabe(140, PANEL_TOP),      // 18
    contSolo: cabe(140, 780)                   // 40
  };
  function repartir(N) {
    if (N <= CAP.resumenConPaneles) return [N];
    let k = 2;
    while (CAP.resumenSolo + CAP.contSolo * (k - 2) + CAP.contConPaneles < N) k++;
    const ultima = Math.min(CAP.contConPaneles, Math.max(N - CAP.resumenSolo - CAP.contSolo * (k - 2), Math.ceil(N / k)));
    let resto = N - ultima;
    const out = [Math.min(CAP.resumenSolo, Math.ceil(resto / (k - 1)))];
    resto -= out[0];
    for (let i = 0; i < k - 2; i++) { const t = Math.ceil(resto / (k - 2 - i)); out.push(t); resto -= t; }
    out.push(ultima);
    return out;
  }
  async function tablas(rows, startN, top, bottom) {
    const per = Math.ceil(rows.length / 2);
    const rowH = Math.max(ROW, Math.min(34, Math.floor((bottom - top - 6 - TH) / Math.max(per, 1))));
    return (await tableHTML(rows.slice(0, per), startN, 12, top, 522, rowH)) + (await tableHTML(rows.slice(per), startN + per, 546, top, 522, rowH));
  }

  function panelesHTML(s) {
    const P = (n) => (s.N ? n / s.N : 0);


    const rrhh = `<div class="pn" style="left:12px;width:236px"><div class="ph2">BALANCE DE RECURSOS HUMANOS</div>
      <div class="abs" style="left:8px;right:8px;top:34px;display:flex;align-items:center;justify-content:center;gap:4px;color:${NAVY}">
        <img src="${icon('people', NAVY)}" style="width:28px"><div><div class="osw" style="font-size:26px;line-height:1">${s.operTot}</div><div style="font-size:10px">operarios</div></div>
        <div class="osw" style="font-size:22px;margin:0 4px">+</div>
        <img src="${icon('digger', NAVY)}" style="width:28px"><div><div class="osw" style="font-size:26px;line-height:1">${s.maq}</div><div style="font-size:10px">maquinistas</div></div></div>
      <div class="abs" style="left:0;right:0;top:84px;text-align:center;color:${NAVY};line-height:1"><span class="osw" style="font-size:24px">= ${s.operTot + s.maq}</span> <span style="font-size:14px;font-weight:700">personas</span></div>
      ${s.compartidos.length ? `<div class="abs" style="left:10px;right:10px;top:120px;height:26px;overflow:hidden;background:#e8effb;border-radius:4px;padding:2px 6px;font-size:8.5px;line-height:11px;text-align:center">Equipo de ${esc(s.compartidos.join(', '))} contado una sola vez.</div>` : ''}
      <div class="abs" style="left:10px;right:10px;top:152px;background:${NAVY};color:#fff;border-radius:4px;text-align:center;font-family:Oswald,sans-serif;font-size:11.5px;height:20px;line-height:20px">OPERARIOS POR TIPO DE ACTUACIÓN</div>
      <div class="abs" style="left:12px;right:12px;top:174px">${bars(s.porTipoOper, 2)}</div></div>`;

    const dEst = donut([s.term.length, s.ejec, s.sinIni.length], [GREEN, ORANGE, GREY]);
    const estado = `<div class="pn" style="left:254px;width:192px"><div class="ph2">ESTADO DE EJECUCIÓN</div>
      <img class="abs" src="${dEst}" style="left:46px;top:32px;width:100px;height:100px">
      <div class="abs" style="left:46px;top:62px;width:100px;text-align:center;color:${NAVY}"><div class="osw" style="font-size:24px;line-height:1">${s.N}</div><div style="font-size:9px">inspecciones</div></div>
      <div class="abs" style="left:14px;top:146px;right:10px">
        <div class="lg"><i style="background:${GREEN}"></i>Terminadas <b style="margin-left:auto">${s.term.length} (${pct1(P(s.term.length))})</b></div>
        <div class="lg"><i style="background:${ORANGE}"></i>En ejecución <b style="margin-left:auto">${s.ejec} (${pct1(P(s.ejec))})</b></div>
        <div class="lg"><i style="background:${GREY}"></i>Sin iniciar <b style="margin-left:auto">${s.sinIni.length} (${pct1(P(s.sinIni.length))})</b></div></div></div>`;

    const dAv = donut([s.avance, 1 - s.avance], ['#3b6fd8', '#cfdcf5'], 260, 0.22);
    const avance = `<div class="pn" style="left:452px;width:196px"><div class="ph2">AVANCE MEDIO</div>
      <img class="abs" src="${dAv}" style="left:58px;top:30px;width:80px;height:80px">
      <div class="abs osw" style="left:58px;top:56px;width:80px;text-align:center;font-size:19px;color:${NAVY}">${pct1(s.avance)}</div>
      <div class="abs" style="left:0;right:0;top:112px;text-align:center;font-size:10px">Media de los porcentajes de las fichas.</div>
      <div class="abs" style="left:10px;right:10px;top:132px;background:${NAVY};color:#fff;border-radius:4px;text-align:center;font-family:Oswald,sans-serif;font-size:11.5px;height:20px;line-height:20px">TIPOS DE ACTUACIÓN</div>
      <div class="abs" style="left:10px;right:10px;top:156px">${bars(s.porTipoN, 3)}</div></div>`;

    const dPr = donut([s.conPers, s.N - s.conPers], [GREEN, GREY]);
    const pres = `<div class="pn" style="left:654px;width:192px"><div class="ph2">PRESENCIA DE PERSONAL</div>
      <img class="abs" src="${dPr}" style="left:46px;top:32px;width:100px;height:100px">
      <div class="abs" style="left:46px;top:62px;width:100px;text-align:center;color:${NAVY}"><div class="osw" style="font-size:24px;line-height:1">${s.N}</div><div style="font-size:9px">inspecciones</div></div>
      <div class="abs" style="left:14px;top:146px;right:10px">
        <div class="lg"><i style="background:${GREEN}"></i>Con personal <b style="margin-left:auto">${s.conPers} (${pct1(P(s.conPers))})</b></div>
        <div class="lg"><i style="background:${GREY}"></i>Sin personal <b style="margin-left:auto">${s.N - s.conPers} (${pct1(P(s.N - s.conPers))})</b></div>
        <div style="font-size:10px;text-align:center;margin-top:6px">Presencia en el momento de la inspección.</div></div></div>`;

    const lista = s.term.slice(0, 4).map((i) => `<li>${esc(i.direccion)}</li>`).join('') + (s.term.length > 4 ? `<li>y ${s.term.length - 4} más</li>` : '');
    const obs = `<div class="pn" style="left:852px;width:216px"><div class="ph2">OBSERVACIONES</div>
      <div class="abs" style="left:10px;right:8px;top:32px">
        <div class="ob"><div class="bub" style="background:${GREEN}"><img src="${icon('check')}"></div><div><b>${s.term.length}</b> ${pl(s.term.length, 'inspección terminada', 'inspecciones terminadas')}${s.term.length ? ':' : '.'}${lista ? `<ul>${lista}</ul>` : ''}</div></div>
        <div class="ob"><div class="bub" style="background:${ORANGE}"><img src="${icon('play')}"></div><div><b>${s.sinIni.length}</b> ${pl(s.sinIni.length, 'inspección sin iniciar', 'inspecciones sin iniciar')}.</div></div>
        <div class="ob"><div class="bub" style="background:${PURPLE}"><img src="${icon('warn')}"></div><div><b>${s.ejec}</b> ${pl(s.ejec, 'inspección en ejecución', 'inspecciones en ejecución')}.</div></div>
        <div class="ob"><div class="bub" style="background:#8a93a8"><img src="${icon('dot')}"></div><div><b>${s.calas}</b> ${pl(s.calas, 'cala inspeccionada', 'calas inspeccionadas')}.</div></div>
        ${s.pend ? `<div class="ob" style="color:#b3541a"><div class="bub" style="background:#f3d9c8"><img src="${icon('warn', '#b3541a')}"></div><div><b>${s.pend}</b> ${pl(s.pend, 'obra del listado no visitada', 'obras del listado no visitadas')}.</div></div>` : ''}
      </div></div>`;

    return rrhh + estado + avance + pres + obs;
  }
  const PIE = `<img class="abs" src="assets/pie.jpg" style="left:0;top:${PIE_TOP}px;width:${W}px;height:70px">`;

  // primera página del resumen: cabecera + KPIs + tabla (+ paneles si es la única)
  async function resumenPage(st, s, rows, conPaneles) {
    const kpis = `
      <div class="kpi" style="left:12px"><img src="${icon('clip', NAVY)}"><span class="n osw">${s.N}</span><span class="l osw">INSPECCIONES</span></div>
      <div class="kpi" style="left:280px"><img src="${icon('people', NAVY)}"><span class="n osw">${s.operTot}</span><span class="l osw">OPERARIOS</span></div>
      <div class="kpi" style="left:548px"><img src="${icon('digger', NAVY)}"><span class="n osw">${s.maq}</span><span class="l osw">MAQUINISTAS</span></div>
      <div class="kpi" style="left:816px"><img src="${icon('clock', NAVY)}"><div class="j osw">JORNADA:<br>Inicio ${s.ini || '--:--'}h · Fin ${s.fin || '--:--'}h</div></div>`;
    return `<div class="rp">
      <img class="abs" src="assets/escudo.png" style="left:16px;top:30px;height:88px">
      <img class="abs" src="assets/logo-epg.png" style="right:18px;top:34px;height:72px">
      <div class="abs osw" style="left:190px;width:700px;top:38px;text-align:center;color:${NAVY};font-size:25px;line-height:1;white-space:nowrap">INFORME DE INSPECCIÓN DEL SERVICIO DE MANTENIMIENTO URBANO</div>
      <div class="abs" style="left:225px;width:630px;top:78px;height:32px;background:#e3ecfb;border-radius:6px;display:flex;align-items:center;justify-content:center;gap:8px;color:${NAVY};font-size:15px">
        <img src="${icon('cal', NAVY)}" style="width:20px"><b class="osw" style="font-weight:500">FECHA:</b> ${dmy(st.fecha)}
        <img src="${icon('pin', NAVY)}" style="width:20px;margin-left:18px"><b class="osw" style="font-weight:500">ÁMBITO:</b> Término municipal de El Puerto de Santa María</div>
      ${kpis}${await tablas(rows, 1, 186, conPaneles ? PANEL_TOP : PIE_TOP)}${conPaneles ? panelesHTML(s) : ''}
      ${PIE}
      <div class="insp">Código inspector:${esc(st.inspector)}</div></div>`;
  }

  // páginas de continuación; la última lleva los paneles abajo
  async function tablaPage(st, s, rows, startN, conPaneles) {
    return `<div class="rp">${header(st, false)}
      <div class="abs osw" style="left:190px;width:700px;top:50px;text-align:center;color:${NAVY};font-size:26px">DETALLE DE INSPECCIONES (continuación)</div>
      ${await tablas(rows, startN, 140, conPaneles ? PANEL_TOP : 780)}
      ${conPaneles ? panelesHTML(s) + PIE : ''}
      <div class="insp">Código inspector:${esc(st.inspector)}</div></div>`;
  }

  // ---------- seguimiento semanal ----------
  const DSEM = ['dom', 'lun', 'mar', 'mié', 'jue', 'vie', 'sáb'];
  const corto = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${DSEM[new Date(y, m - 1, d).getDay()]} ${d}/${m}`; };
  const rangoSemana = (a, b) => {
    const [, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
    if (a === b) return `${d1} de ${MESES[m1 - 1].toLowerCase()} de ${y2}`;
    return m1 === m2 ? `del ${d1} al ${d2} de ${MESES[m2 - 1].toLowerCase()} de ${y2}` : `del ${d1} de ${MESES[m1 - 1].toLowerCase()} al ${d2} de ${MESES[m2 - 1].toLowerCase()} de ${y2}`;
  };
  const SEM_ROWS = 20;

  const fechaCorta = (iso) => { const [y, m, d] = iso.split('-').map(Number); return `${d}/${m}/${String(y).slice(2)}`; };
  function semTabla(rows, startN, x, w, color, titulo, total, terminada) {
    const rowH = 23;
    const clamp = (txt, fs, lh) => `<div style="font-size:${fs}px;line-height:${lh}px;max-height:${lh * 2}px;overflow:hidden;word-break:break-word">${esc(txt)}</div>`;
    const cols = terminada ? [26, 0, 66, 92, 56, 54, 46] : [26, 0, 66, 92, 56, 46, 60];
    cols[1] = w - cols.reduce((a, b) => a + b, 0);
    const tr = rows.map((r, i) => `<tr style="height:${rowH}px"><td class="n" style="font-size:14px">${startN + i}</td>
      <td class="u">${clamp(r.direccion, Math.min(10.5, fitFs(r.direccion, 11, 34)), 11)}</td><td class="a">${clamp(String(r.tipo || '').replace(/Telecomunicaciones/i, 'Telecom.'), 9.5, 10)}</td>
      <td class="c" style="font-size:${fitFs(r.codigo, 10, 14)}px">${esc(r.codigo || 'No tiene')}</td>
      <td class="c">${fechaCorta(r.alta || r.desde)}</td>
      ${terminada
        ? `<td class="c" style="color:${GREEN};font-weight:800">${corto(r.fin)}</td><td class="o" style="font-size:15px">${r.dias}</td>`
        : `<td class="o" style="font-size:13px;color:${r.pct === null ? '#9aa3b8' : NAVY}">${r.pct === null ? '—' : r.pct === 0 ? 'Inicio' : r.pct + '%'}</td><td class="c">${r.ultima ? corto(r.ultima) : '<span style="color:#b3541a">Sin visitar</span>'}</td>`}</tr>`).join('');
    const vacio = !rows.length ? `<tr style="height:40px"><td colspan="7" style="color:#8a93a8;font-style:italic">Ninguna ${terminada ? 'obra terminada' : 'obra pendiente'} esta semana.</td></tr>` : '';
    return `<div class="abs osw" style="left:${x}px;top:196px;width:${w}px;height:28px;background:${color};color:#fff;border-radius:6px 6px 0 0;font-size:15px;line-height:28px;padding-left:12px;font-weight:500;letter-spacing:.3px">${titulo} <span style="float:right;margin-right:12px;font-weight:700">${total}</span></div>
      <table class="tb" style="left:${x}px;top:224px;width:${w}px">
      <colgroup>${cols.map((c) => `<col style="width:${c}px">`).join('')}</colgroup>
      <tr><th>Nº</th><th>Ubicación</th><th>Actuación</th><th>Código GECOR</th><th>Inclusión en la app</th>${terminada ? '<th>Terminada</th><th>Días en terminar</th>' : '<th>Último %</th><th>Última visita</th>'}</tr>${tr}${vacio}</table>`;
  }

  function semanaPage(st, sem, pag, nPags) {
    const T = sem.terminadas, P = sem.pendientes, tot = T.length + P.length;
    const tR = T.slice(pag * SEM_ROWS, pag * SEM_ROWS + SEM_ROWS), pR = P.slice(pag * SEM_ROWS, pag * SEM_ROWS + SEM_ROWS);
    const kpi = (x, ic, n, l, col) => `<div class="kpi" style="left:${x}px;top:134px;height:48px"><img src="${icon(ic, col)}"><span class="n osw" style="color:${col}">${n}</span><span class="l osw" style="color:${col};font-size:16px">${l}</span></div>`;
    return `<div class="rp">
      <img class="abs" src="assets/escudo.png" style="left:16px;top:30px;height:88px">
      <img class="abs" src="assets/logo-epg.png" style="right:18px;top:34px;height:72px">
      <div class="abs osw" style="left:190px;width:700px;top:38px;text-align:center;color:${NAVY};font-size:25px;line-height:1;white-space:nowrap">SEGUIMIENTO SEMANAL DE INCIDENCIAS${nPags > 1 ? ` (${pag + 1}/${nPags})` : ''}</div>
      <div class="abs" style="left:225px;width:630px;top:78px;height:32px;background:#e3ecfb;border-radius:6px;display:flex;align-items:center;justify-content:center;gap:8px;color:${NAVY};font-size:15px">
        <img src="${icon('cal', NAVY)}" style="width:20px"><b class="osw" style="font-weight:500">SEMANA:</b> ${rangoSemana(sem.lunes, sem.hasta)}</div>
      ${kpi(12, 'clip', tot, 'OBRAS EN LA SEMANA', NAVY)}
      ${kpi(280, 'check', T.length, pl(T.length, 'TERMINADA', 'TERMINADAS'), GREEN)}
      ${kpi(548, 'warn', P.length, 'PENDIENTES', ORANGE)}
      <div class="kpi" style="left:816px;top:134px;height:48px"><img src="${icon('chart', NAVY)}"><span class="n osw" style="font-size:30px">${tot ? Math.round(T.length / tot * 100) : 0}%</span><span class="l osw" style="font-size:16px">COMPLETADO</span></div>
      ${semTabla(tR, pag * SEM_ROWS + 1, 12, 522, GREEN, 'TERMINADAS', T.length, true)}
      ${semTabla(pR, pag * SEM_ROWS + 1, 546, 522, ORANGE, 'PENDIENTES DE TERMINAR', P.length, false)}
      <div class="abs" style="left:12px;right:150px;top:742px;font-size:9.5px;line-height:12px;color:#555">Obras de la semana (lunes a ${corto(sem.hasta)}); la lista se reinicia cada lunes. «Inclusión en la app»: primera vez que la obra entró en la app (histórico, no cambia de una semana a otra). «Días en terminar»: días naturales desde la inclusión hasta que se marcó al 100 %, contando ambos días.</div>
      <div class="insp">Código inspector:${esc(st.inspector)}</div></div>`;
  }

  // ---------- render a PDF ----------
  async function snap(stage, html) {
    stage.innerHTML = html;
    const el = stage.lastElementChild;
    await Promise.all([...el.querySelectorAll('img')].map((i) => (i.complete ? 0 : new Promise((r) => { i.onload = i.onerror = r; }))));
    const c = await html2canvas(el, { scale: 2, backgroundColor: '#ffffff', useCORS: true, logging: false, width: W, height: H, windowWidth: 1200 });
    const url = c.toDataURL('image/jpeg', 0.85);
    c.width = c.height = 0;
    return url;
  }

  async function build(st, vis, pend, sem, progress) {
    await document.fonts.ready;
    try { await Promise.all([document.fonts.load('700 30px Oswald'), document.fonts.load('500 30px Oswald'), document.fonts.load('700 14px Inter')]); } catch {}
    const stage = document.getElementById('reportStage');
    stage.innerHTML = `<style>${CSS}</style><div></div>`;
    const styleEl = stage.firstElementChild;
    const holder = stage.lastElementChild;

    const { jsPDF } = window.jspdf;
    const pdf = new jsPDF({ orientation: 'landscape', unit: 'pt', format: [720, 540], compress: true });
    let first = true;
    const add = (img) => { if (!first) pdf.addPage([720, 540], 'landscape'); first = false; pdf.addImage(img, 'JPEG', 0, 0, 720, 540, undefined, 'FAST'); };

    progress('Portada…');
    const p0 = await portada(st); add(p0); progress('Portada', p0);

    const pages = Math.ceil(vis.length / 4);
    for (let p = 0; p < pages; p++) {
      progress(`Fichas ${p + 1}/${pages}…`);
      const img = await snap(holder, await fichaPage(st, vis.slice(p * 4, p * 4 + 4), p * 4 + 1));
      add(img); progress(`Fichas ${p + 1}/${pages}`, img);
    }

    progress('Resumen…');
    const s = stats(vis, pend);
    const trozos = repartir(vis.length);
    let ini = 0;
    for (let p = 0; p < trozos.length; p++) {
      const rows = vis.slice(ini, ini + trozos[p]);
      const ultima = p === trozos.length - 1;
      const html = p === 0 ? await resumenPage(st, s, rows, ultima) : await tablaPage(st, s, rows, ini + 1, ultima);
      const im = await snap(holder, html);
      add(im); progress(p === 0 ? 'Resumen' : 'Detalle', im);
      ini += trozos[p];
    }
    if (sem) {
      const nP = Math.max(1, Math.ceil(sem.terminadas.length / SEM_ROWS), Math.ceil(sem.pendientes.length / SEM_ROWS));
      for (let p = 0; p < nP; p++) {
        progress('Seguimiento semanal…');
        const im = await snap(holder, semanaPage(st, sem, p, nP));
        add(im); progress('Seguimiento semanal', im);
      }
    }
    stage.innerHTML = '';
    void styleEl;
    return pdf.output('blob');
  }

  return { build, parseTest: null };
})();
