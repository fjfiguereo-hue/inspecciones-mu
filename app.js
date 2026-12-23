/* Inspecciones de Mantenimiento Urbano — app de campo
   Todo se guarda en el propio móvil (IndexedDB). Sin servidor. */
'use strict';

// ---------------- almacenamiento ----------------
const DB = {
  _db: null,
  open() {
    if (this._db) return Promise.resolve(this._db);
    return new Promise((res, rej) => {
      const r = indexedDB.open('inspecciones-mu', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('kv');
      r.onsuccess = () => { this._db = r.result; res(this._db); };
      r.onerror = () => rej(r.error);
    });
  },
  async get(k) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const q = db.transaction('kv').objectStore('kv').get(k);
      q.onsuccess = () => res(q.result); q.onerror = () => rej(q.error);
    });
  },
  async set(k, v) {
    const db = await this.open();
    return new Promise((res, rej) => {
      const t = db.transaction('kv', 'readwrite');
      t.objectStore('kv').put(v, k);
      t.oncomplete = () => res(); t.onerror = () => rej(t.error);
    });
  }
};

const hoyISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
const ahora = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};
const uid = () => Math.random().toString(36).slice(2, 10);
const $ = (s) => document.querySelector(s);
const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

let state = { fecha: hoyISO(), inspector: 'IVM-3', items: [], semana: {} };
async function save() { registrarDia(); await DB.set('state', state); }

// ---------------- seguimiento semanal (se reinicia cada lunes) ----------------
// Guarda una "foto" sin imágenes del listado de cada día; el informe junta los días de la semana.
const isoDe = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
function lunesDe(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const f = new Date(y, m - 1, d);
  f.setDate(f.getDate() - ((f.getDay() + 6) % 7));
  return isoDe(f);
}
function registrarDia() {
  const dias = (state.semana && typeof state.semana === 'object') ? state.semana : {};
  const lun = lunesDe(state.fecha);
  for (const k of Object.keys(dias)) if (k < lun) delete dias[k]; // semana anterior: fuera
  // se fusiona con lo ya guardado ese día, para no perderlo si se pulsa «Empezar día nuevo»
  const hoy = new Map((dias[state.fecha] || []).map((o) => [o.id || claveObra(o), o]));
  for (const i of state.items) {
    hoy.set(i.id, { id: i.id, codigo: i.codigo, direccion: i.direccion, tipo: i.tipo, pct: i.visitada ? i.pct : null, hora: i.hora });
  }
  dias[state.fecha] = [...hoy.values()];
  state.semana = dias;
  registrarHistorico(state.fecha, state.items.map((i) => ({ codigo: i.codigo, direccion: i.direccion, tipo: i.tipo, pct: i.visitada ? i.pct : null })));
}

// ---------------- histórico permanente (no se reinicia nunca) ----------------
// Por obra: fecha de primera inclusión en la app ("alta") y fecha en que llegó al 100 % ("fin").
function registrarHistorico(fecha, obras) {
  const h = state.historico || (state.historico = {});
  for (const o of obras) {
    if (!o.codigo && !o.direccion) continue; // ficha vacía recién creada
    const k = claveHistorico(h, o);
    const r = h[k] || (h[k] = { alta: fecha });
    if (fecha < r.alta) r.alta = fecha;
    absorber(r, o);
    if (o.pct === 100) { if (!r.fin || fecha < r.fin) r.fin = fecha; }
    else if (o.pct !== null && o.pct !== undefined && r.fin === fecha) delete r.fin; // corregido el mismo día
  }
  // limpieza: obras terminadas hace más de un año
  const limite = isoDe(new Date(Date.now() - 400 * 86400000));
  for (const k of Object.keys(h)) if (h[k].fin && h[k].fin < limite) delete h[k];
}
// primera vez con esta versión: se arranca el histórico con los días que ya hay en el móvil
function sembrarHistorico() {
  if (state.historico) return;
  state.historico = {};
  for (const dia of Object.keys(state.semana || {}).sort()) registrarHistorico(dia, state.semana[dia]);
}
const diasEntre = (a, b) => {
  const [y1, m1, d1] = a.split('-').map(Number), [y2, m2, d2] = b.split('-').map(Number);
  return Math.round((Date.UTC(y2, m2 - 1, d2) - Date.UTC(y1, m1 - 1, d1)) / 86400000);
};
function olvidarEnSemana(id) {
  const d = state.semana && state.semana[state.fecha];
  if (d) state.semana[state.fecha] = d.filter((o) => o.id !== id);
}

// ---------------- calas: un solo concepto («Cala») y un aviso por cada cala ----------------
// La empresa (Endesa, telecomunicaciones, vado…) va entre paréntesis tras la dirección y distingue
// dos calas de la misma dirección. Misma dirección + misma empresa = la misma cala, no se repite.
const esCala = (o) => /\bcalas?\b/i.test(o.tipo || '');
const esAcerado = (o) => /^\s*(acerados?)?\s*$/i.test(o.tipo || '');
// «Cala Endesa» (versiones anteriores o escrito a mano) → tipo «Cala» y «(Endesa)» en la dirección
function normCala(o) {
  if (!esCala(o)) {
    o.tipo = (o.tipo || '').trim() || 'Acerado';
    // versiones anteriores: una cala mal leída quedaba como acerado con «(Cala …)» en la dirección
    const c = esAcerado(o) ? quitarCala(o.direccion || '') : null;
    if (c && c.dir) { o.tipo = 'Cala'; o.direccion = c.dir + c.emp.map((e) => ` (${e})`).join(''); }
    return o;
  }
  const emp = o.tipo.replace(/\bcalas?\b/i, ' ').replace(/[()]/g, ' ').replace(/\s+/g, ' ').trim();
  o.tipo = 'Cala';
  if (emp && !empresaClave(o.direccion).split('+').includes(empresaClave(`(${emp})`))) o.direccion = `${o.direccion || ''} (${titulo(emp)})`.trim();
  return o;
}
// lo que va entre paréntesis en la dirección, normalizado para comparar
const empresaClave = (d) => ((d || '').match(/\([^)]*\)/g) || [])
  .map((x) => x.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
    .replace(/^telecom(unicacion(es)?)?$/, 'telecom').replace(/^aguas?$/, 'agua')).filter(Boolean).sort().join('+');
// dirección simplificada para comparar: sin acentos, sin «calle», sin paréntesis ni signos
function dirClave(d) {
  return (d || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/\([^)]*\)?/g, ' ')
    .replace(/^\s*(calle|c\/|c\.)\s*/, '')
    .replace(/^\s*(avenida|avda|av)\b\.?/, 'avda ')
    .replace(/^\s*(plaza|plza|pza|pl)\b\.?/, 'pza ')
    .replace(/\b(numero|num|no)\b\.?\s*(?=\d)|n[º°]\s*/g, ' ')
    .replace(/[^a-z0-9]+/g, ' ').trim();
}
const claveObra = (o) => (o.codigo ? o.codigo.toUpperCase()
  : esCala(o) ? `cala|${dirClave(o.direccion)}|${empresaClave(o.direccion)}`
  : `${(o.direccion || '').toLowerCase()}|${(o.tipo || '').toLowerCase()}`);
function mismaObra(a, b) {
  const ca = (a.codigo || '').toUpperCase(), cb = (b.codigo || '').toUpperCase();
  if (ca && cb) return ca === cb; // dos códigos GECOR distintos son dos avisos distintos
  if (esCala(a) && esCala(b)) { const d = dirClave(a.direccion); return !!d && d === dirClave(b.direccion) && empresaClave(a.direccion) === empresaClave(b.direccion); }
  // un acerado sin código en la dirección de una cala no es otra obra: es la propia cala
  const [cala, otra] = esCala(a) ? [a, b] : [b, a];
  if (esCala(cala) && esAcerado(otra) && !otra.codigo) { const d = dirClave(cala.direccion); return !!d && d === dirClave(otra.direccion); }
  return claveObra(a) === claveObra(b);
}
// pasa a r los datos de o; si r es una cala, un acerado nunca le cambia el tipo ni la dirección
function absorber(r, o) {
  if (o.codigo) r.codigo = o.codigo;
  if (esCala(r) && !esCala(o)) return;
  if (o.direccion) r.direccion = o.direccion;
  if (o.tipo) r.tipo = o.tipo;
}
function claveHistorico(h, o) {
  const k = claveObra(o);
  if (h[k]) return k;
  return Object.keys(h).find((x) => mismaObra(h[x], o)) || k;
}
// Datos guardados con versiones anteriores: unifica las calas sin perder ninguna visita hecha
function unificarCalas() {
  if (state.calasUnificadas) return false;
  state.items.forEach(normCala);
  const quedan = [];
  for (const i of state.items) {
    const n = quedan.findIndex((q) => (esCala(q) || esCala(i)) && mismaObra(q, i));
    if (n < 0 || (quedan[n].visitada && i.visitada)) { quedan.push(i); continue; } // dos visitas hechas: no se borra ninguna
    const [buena, sobra] = (i.visitada || (i.foto && !quedan[n].visitada && !quedan[n].foto)) ? [i, quedan[n]] : [quedan[n], i];
    if (!buena.codigo) buena.codigo = sobra.codigo;
    if (esCala(sobra) && !esCala(buena)) { buena.tipo = 'Cala'; buena.direccion = sobra.direccion; }
    quedan[n] = buena;
    olvidarEnSemana(sobra.id);
  }
  state.items = quedan;
  for (const d of Object.keys(state.semana || {})) state.semana[d].forEach(normCala);
  const h = {};
  for (const r of Object.values(state.historico || {})) {
    normCala(r);
    const k = claveHistorico(h, r), y = h[k];
    if (!y) { h[k] = r; continue; }
    if (r.alta < y.alta) y.alta = r.alta;
    absorber(y, { ...r, codigo: y.codigo || r.codigo });
    if (y.fin && r.fin) { if (r.fin > y.fin) y.fin = r.fin; } else delete y.fin;
  }
  state.historico = h;
  state.calasUnificadas = true;
  return true;
}
function resumenSemana() {
  registrarDia();
  const lun = lunesDe(state.fecha);
  const dias = Object.keys(state.semana).filter((k) => k >= lun && k <= state.fecha).sort();
  const obras = [];
  for (const dia of dias) {
    for (const o of state.semana[dia]) {
      if (!o.codigo && !o.direccion) continue; // ficha vacía
      let r = obras.find((x) => mismaObra(x, o));
      if (!r) { r = { codigo: o.codigo, direccion: o.direccion, tipo: o.tipo, desde: dia, ultima: null, pct: null, fin: null }; obras.push(r); }
      absorber(r, o);
      if (o.pct !== null && o.pct !== undefined) {
        r.ultima = dia; r.pct = o.pct;
        if (o.pct === 100 && !r.fin) r.fin = dia;
      }
    }
  }
  const h = state.historico || {};
  const todas = obras.map((r) => {
    const k = claveHistorico(h, r);
    const alta = (h[k] && h[k].alta && h[k].alta < r.desde) ? h[k].alta : r.desde;
    return { ...r, alta, dias: r.fin ? diasEntre(alta, r.fin) + 1 : null };
  });
  return {
    lunes: lun, hasta: state.fecha,
    terminadas: todas.filter((r) => r.fin).sort((a, b) => a.fin.localeCompare(b.fin)),
    pendientes: todas.filter((r) => !r.fin).sort((a, b) => a.alta.localeCompare(b.alta) || (b.pct ?? -1) - (a.pct ?? -1))
  };
}

// ---------------- lectura del listado de WhatsApp ----------------
const MINUS = new Set(['de', 'del', 'la', 'las', 'los', 'el', 'y', 'e', 'en', 'a']);
function titulo(s) {
  return s.toLowerCase().split(/(\s+|-|\()/).map((w, i) => {
    if (!w.trim() || w === '-' || w === '(') return w;
    if (i > 0 && MINUS.has(w)) return w;
    return w.charAt(0).toUpperCase() + w.slice(1);
  }).join('');
}
function normDir(s) {
  s = titulo(s.trim().replace(/[,\s]+$/, ''));
  s = s.replace(/^Calle\s+/i, 'C/ ')
    .replace(/^(Avenida|Avda\.?|Av\.?)\s+/i, 'Avda. ')
    .replace(/^Plaza\s+/i, 'Pza. ')
    .replace(/^Paseo\s+/i, 'Pº ')
    .replace(/^Barriada\s+/i, 'Bda. ')
    .replace(/\s*,\s*/g, ', ');
  return s;
}
// Si la línea es una cala (la palabra puede ir en cualquier sitio) devuelve { dir, emp }; si no, null
const EMPRESA = '(?:endesa|telecomunicaci[oó]n(?:es)?|telecom|telef[oó]nica|movistar|orange|vodafone|aguas?|apemsa|gas natural|gas|nedgia|electricidad|luz|fibra|saneamiento|vado)';
function quitarCala(l) {
  // «Calle Cala …» es el nombre de una calle, no una cala
  if (!/\bcalas?\b/i.test(l.replace(/^(calle|c\/|avenida|avda\.?|plaza|paseo)\s*(de\s+)?(las?\s+)?calas?\b/i, ''))) return null;
  const emp = [];
  // «(CALA ENDESA)» → «(ENDESA)»; «(CALA)» → nada
  l = l.replace(/\(\s*calas?\b[\s:.-]*(?:de\s+)?([^)]*)\)/ig, (_, r) => (r.trim() ? `(${r.trim()})` : ' '));
  // «CALA ENDESA CALLE…», «CALA VADO…», «CALAS DE AGUAS EN…»
  l = l.replace(/\bcalas?\b[\s:.-]*/i, '\u0001');
  const re = new RegExp(`\u0001(?:(?:de|del|para|y)\\s+)?(${EMPRESA})\\b[\\s:,/.-]*`, 'i');
  for (let m; (m = l.match(re)); ) { emp.push(m[1]); l = l.replace(re, '\u0001'); }
  l = l.replace(/\u0001(?:en\s+)?/i, ' ');
  // la empresa entre paréntesis se pone al final
  l = l.replace(new RegExp(`\\(\\s*(${EMPRESA})\\s*\\)`, 'ig'), (_, e) => { emp.push(e); return ' '; });
  return { dir: l.replace(/\s+/g, ' ').replace(/^[\s,:.-]+|[\s,:.-]+$/g, ''), emp: [...new Set(emp.map((e) => titulo(e)))] };
}
function parseListado(txt) {
  const out = [];
  let codSuelto = '', cab = null; // código o «CALA …» en una línea sola: valen para la línea siguiente
  for (const raw of txt.split(/\r?\n/)) {
    let l = raw.replace(/\t/g, ' ').replace(/^[\s*•·\-–—]+/, '').replace(/\s+/g, ' ').trim();
    if (!l || /^[_\-=–—.\s]+$/.test(l)) continue;
    let codigo = '', tipo = 'Acerado';
    const m = l.match(/^([A-ZÑ]{2,6})\s*-?\s*(\d{4})\s*\/\s*(\d+)\s*(.*)$/i);
    if (m) { codigo = `${m[1].toUpperCase()}-${m[2]}/${m[3]}`; l = m[4]; }
    if (/^acerados?\s*:?$/i.test(l)) { cab = null; codSuelto = codigo; continue; } // título de apartado
    let cala = quitarCala(l);
    if (cala && !cala.dir) {
      const previa = out[out.length - 1];
      if (/^\(/.test(l) && previa) { // «(CALA ENDESA)» debajo de su dirección
        previa.tipo = 'Cala'; previa.direccion += cala.emp.map((e) => ` (${e})`).join('');
      } else { cab = { emp: cala.emp, varias: /\bcalas\b/i.test(l) }; codSuelto = codigo || codSuelto; }
      continue;
    }
    if (!l) { codSuelto = codigo; continue; }
    if (cab && cab.varias && codigo && !cala) cab = null; // termina el apartado de calas
    if (cab) { cala = { dir: cala ? cala.dir : l, emp: cala && cala.emp.length ? cala.emp : cab.emp }; if (!cab.varias) cab = null; }
    codigo = codigo || codSuelto; codSuelto = '';
    if (cala) { tipo = 'Cala'; l = cala.dir; }
    const emp = cala ? cala.emp.map((e) => ` (${e})`).join('') : '';
    out.push({ codigo, direccion: normDir(l) + emp, tipo });
  }
  return out;
}
// Separa lo que hay que añadir de lo que ya está (en la lista o repetido en el propio mensaje)
function separarNuevos(lista) {
  const nuevos = [], repes = new Map(), cambios = new Map(); // cambios: obra ya en la lista que pasa a ser cala o recibe código
  // primero las calas: así un acerado repetido se reconoce aunque venga antes en el mensaje
  const calas = lista.filter(esCala), resto = lista.filter((p) => !esCala(p));
  const vista = state.items.map((x) => ({ codigo: x.codigo, direccion: x.direccion, tipo: x.tipo, _de: x }));
  for (const p of [...calas, ...resto]) {
    const todas = [...vista, ...nuevos];
    const ya = todas.find((x) => clave(x) === clave(p)) || todas.find((x) => (esCala(x) || esCala(p)) && mismaObra(x, p));
    if (!ya) { nuevos.push({ ...p, _n: lista.indexOf(p) }); continue; }
    const antes = clave(ya);
    if (esCala(p) && !esCala(ya)) { ya.tipo = 'Cala'; ya.direccion = p.direccion; }
    if (!ya.codigo && p.codigo) ya.codigo = p.codigo;
    if (ya._de && clave(ya) !== antes) cambios.set(ya._de, { codigo: ya.codigo, direccion: ya.direccion, tipo: ya.tipo });
    repes.set(p, ya);
  }
  nuevos.sort((a, b) => a._n - b._n);
  return { nuevos, repes, cambios };
}
const clave = (o) => `${(o.codigo || '').toUpperCase()}|${o.direccion.toLowerCase()}|${o.tipo.toLowerCase()}`;

function nuevoItem(o = {}) {
  return {
    id: uid(), codigo: o.codigo || '', direccion: o.direccion || '', tipo: o.tipo || 'Acerado',
    operarios: 0, maquinistas: 0, pct: null, obs: '', hora: '', foto: null,
    visitada: false, compartido: false
  };
}

// ---------------- lista principal ----------------
function fechaLarga(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' });
}
function render() {
  $('#lblFecha').textContent = fechaLarga(state.fecha);
  $('#btnInspector').textContent = state.inspector;
  const n = state.items.length, v = state.items.filter((i) => i.visitada).length;
  $('#progBar').style.width = n ? `${(v / n) * 100}%` : '0';
  $('#lblProg').textContent = n ? `${v} de ${n} obras visitadas` : '';
  $('#empty').classList.toggle('hidden', n > 0);
  const L = $('#lista');
  L.innerHTML = '';
  state.items.forEach((it, idx) => {
    const b = document.createElement('button');
    b.className = 'item' + (it.visitada ? ' done' : '');
    const cala = /^cala/i.test(it.tipo);
    b.innerHTML = `
      <div class="num">${it.visitada ? '✓' : idx + 1}</div>
      <div class="thumb" ${it.foto ? `style="background-image:url(${it.foto})"` : ''}>${it.foto ? '' : '📷'}</div>
      <div class="info">
        <div class="dir">${esc(it.direccion) || '<i>Sin dirección</i>'}</div>
        <div class="meta"><span class="tag ${cala ? 'cala' : ''}">${esc(it.tipo)}</span><span>${esc(it.codigo || 'Sin código')}</span></div>
        ${it.visitada
          ? `<div class="state ok">${it.operarios} op.${it.maquinistas ? ` · ${it.maquinistas} maq.` : ''} · ${it.pct === 0 ? 'Inicio' : it.pct + '%'} · ${it.hora}</div>`
          : '<div class="state pend">Pendiente</div>'}
      </div>`;
    b.onclick = () => abrirFicha(it.id);
    L.appendChild(b);
  });
}

function toast(msg, ms = 2200) {
  const t = $('#toast');
  t.textContent = msg; t.classList.remove('hidden');
  clearTimeout(toast._t); toast._t = setTimeout(() => t.classList.add('hidden'), ms);
}

// ---------------- ficha ----------------
const TIPOS = ['Acerado', 'Calzada', 'Cala'];
let cur = null; // copia en edición
let curFoto = null;

function abrirFicha(id) {
  const it = state.items.find((x) => x.id === id);
  if (!it) return;
  cur = { ...it };
  curFoto = it.foto;
  const idx = state.items.indexOf(it) + 1;
  $('#fTitle').textContent = `Inspección ${idx}`;
  $('#fDir').value = cur.direccion;
  $('#fTipo').value = cur.tipo;
  $('#fCod').value = cur.codigo;
  $('#fOper').textContent = cur.operarios;
  $('#fMaq').textContent = cur.maquinistas;
  $('#fObs').value = cur.obs;
  $('#fHora').value = cur.hora || ahora();
  $('#fComp').checked = !!cur.compartido;
  setPct(cur.pct);
  pintarChips();
  pintarFoto();
  fotoPendiente = null;
  pintarBotonCarrete(null);
  $('#ficha').classList.remove('hidden');
  $('#ficha .sheet-body').scrollTop = 0;
  history.pushState({ ficha: id }, '');
}
function cerrarFicha(fromPop) {
  $('#ficha').classList.add('hidden');
  cur = null;
  if (!fromPop && history.state && history.state.ficha) history.back();
}
function pintarChips() {
  const box = $('#fTipoChips');
  const val = $('#fTipo').value.trim().toLowerCase();
  box.innerHTML = TIPOS.map((t) => `<button type="button" class="chip ${t.toLowerCase() === val ? 'on' : ''}">${t}</button>`).join('');
  box.querySelectorAll('.chip').forEach((c) => c.onclick = () => { $('#fTipo').value = c.textContent; pintarChips(); });
}
function setPct(v) {
  cur.pct = v;
  document.querySelectorAll('#fPct button').forEach((b) => b.classList.toggle('on', v !== null && Number(b.dataset.v) === v));
}
function pintarFoto() {
  const box = $('#fPhotoBox');
  box.classList.toggle('has', !!curFoto);
  $('#fPhotoImg').src = curFoto || '';
  $('#fRetake').classList.toggle('hidden', !curFoto);
}

// Reduce la foto a 1400 px máx. para no llenar el móvil
async function comprimir(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = url; });
    const max = 1400, k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
    const c = document.createElement('canvas');
    c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL('image/jpeg', 0.78);
  } finally { URL.revokeObjectURL(url); }
}
// ---------- copia de la foto en el carrete del móvil ----------
// Una web no puede escribir en Fotos sin que la persona lo confirme:
//  · iPhone/iPad: botón «Guardar en Fotos» → menú Compartir → «Guardar imagen».
//    (iOS solo abre Compartir si se llama justo al pulsar un botón, por eso no se intenta solo.)
//  · Android y otros: se descarga la foto original (queda en Descargas, visible en la Galería).
const esIOS = /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
let fotoPendiente = null;
function nombreFoto() {
  const base = (cur && ($('#fCod').value || cur.codigo) || 'obra').trim().replace(/[^\w-]+/g, '-') || 'obra';
  return `${base}_${state.fecha}_${ahora().replace(':', '')}.jpg`;
}
function pintarBotonCarrete(estado) {
  const b = $('#fSaveRoll');
  b.classList.toggle('hidden', !estado);
  b.disabled = estado === 'ok';
  b.className = 'btn block ' + (estado === 'ok' ? 'ghost' : 'primary') + (estado ? '' : ' hidden');
  b.textContent = estado === 'ok' ? '✓ Foto guardada en el carrete' : '📥 Guardar foto en el carrete';
}
function guardarFotoIOS() {
  if (!fotoPendiente) return;
  // share() tiene que llamarse en este mismo toque, sin esperas antes
  navigator.share({ files: [fotoPendiente] }).then(() => {
    fotoPendiente = null;
    pintarBotonCarrete('ok');
  }).catch((err) => {
    if (err && err.name === 'AbortError') return; // ha cerrado el menú: el botón sigue ahí
    toast(`No se pudo abrir Compartir (${err && err.name || err}). Usa la app Cámara y «elegir de la galería».`, 6000);
  });
}
async function guardarEnCarrete(original) {
  // copia en memoria: en iPhone el archivo de la cámara puede dejar de ser legible después
  const buf = await original.arrayBuffer();
  const tipo = /^image\/(jpeg|png|heic|heif)$/.test(original.type) ? original.type : 'image/jpeg';
  const file = new File([buf], nombreFoto().replace(/\.jpg$/, tipo === 'image/png' ? '.png' : tipo.includes('hei') ? '.heic' : '.jpg'), { type: tipo });
  if (esIOS) {
    if (navigator.canShare && navigator.canShare({ files: [file] })) {
      fotoPendiente = file;
      pintarBotonCarrete('pend');
      toast('Pulsa «Guardar foto en el carrete» y luego «Guardar imagen»', 4000);
    } else {
      toast('Este iPhone no permite guardar desde la web. Usa la app Cámara y «elegir de la galería».', 6000);
    }
    return;
  }
  const a = document.createElement('a');
  a.href = URL.createObjectURL(file);
  a.download = file.name;
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
  toast('Copia de la foto guardada en el móvil');
}

async function onFoto(e) {
  const input = e.target;
  const f = input.files && input.files[0];
  if (!f) { input.value = ''; return; }
  // la de la galería ya está en el carrete; solo se copian las hechas con la cámara de la app
  if (input.id === 'fPhoto' && state.carrete !== false) {
    try { await guardarEnCarrete(f); } catch (err) { console.warn(err); toast('No se pudo preparar la copia de la foto'); }
  }
  try {
    curFoto = await comprimir(f);
    pintarFoto();
    if (!cur.visitada && !cur.hora) $('#fHora').value = ahora();
  } catch { toast('No se pudo leer la foto'); }
  input.value = '';
}

async function guardarFicha() {
  if (!cur) return;
  const it = state.items.find((x) => x.id === cur.id);
  if (!it) return;
  if (cur.pct === null) { toast('Marca el porcentaje de ejecución'); return; }
  if (!curFoto && !confirm('No has hecho ninguna foto. ¿Guardar igualmente?')) return;
  if (fotoPendiente && !confirm('La foto aún no está guardada en el carrete. ¿Guardar la visita sin copia?')) return;
  const datos = normCala({ direccion: $('#fDir').value.trim(), tipo: $('#fTipo').value, codigo: $('#fCod').value.trim().toUpperCase() });
  // si la misma cala (dirección y empresa) ya está en la lista, se queda un solo aviso
  let otras = esCala(datos) ? state.items.filter((x) => x.id !== it.id && mismaObra(x, datos)) : [];
  if (esAcerado(datos)) { // acerado sin código donde hay una cala pendiente: es esa cala
    const c = state.items.find((x) => x.id !== it.id && esCala(x) && !x.visitada && mismaObra(x, datos));
    if (c) { otras = [c]; datos.tipo = 'Cala'; datos.direccion = c.direccion; }
  }
  if (otras.some((x) => x.visitada) && !confirm('Ya hay otra visita guardada de esta misma cala. Si aceptas, se queda solo esta y se borra la otra.')) return;
  for (const x of otras) { if (!datos.codigo) datos.codigo = x.codigo; olvidarEnSemana(x.id); }
  state.items = state.items.filter((x) => !otras.includes(x));
  Object.assign(it, {
    ...datos,
    operarios: Number($('#fOper').textContent) || 0,
    maquinistas: Number($('#fMaq').textContent) || 0,
    pct: cur.pct,
    obs: $('#fObs').value.trim(),
    hora: $('#fHora').value || ahora(),
    compartido: $('#fComp').checked,
    foto: curFoto,
    visitada: true
  });
  try { await save(); } catch (err) { alert('Error guardando: ' + err.message); return; }
  render();
  cerrarFicha();
  toast('Visita guardada ✓');
}

async function borrarFicha() {
  if (!cur) return;
  if (!confirm('¿Eliminar esta obra del listado?')) return;
  state.items = state.items.filter((x) => x.id !== cur.id);
  olvidarEnSemana(cur.id);
  await save();
  render();
  cerrarFicha();
}

// ---------------- pegar listado ----------------
function abrir(id) { $(id).classList.remove('hidden'); }
function cerrar(el) { el.closest('.modal').classList.add('hidden'); }
let parsed = [];
function previewListado() {
  parsed = parseListado($('#txtListado').value);
  const { nuevos, repes, cambios } = separarNuevos(parsed);
  $('#pegarPreview').innerHTML = parsed.length
    ? `<div class="muted">${nuevos.length} obra(s) nuevas${parsed.length - nuevos.length ? `, ${repes.size} ${repes.size === 1 ? 'repetida' : 'repetidas'}` : ''}:</div>` +
      parsed.map((p) => `<div class="pv"><b>${esc(p.direccion)}</b><span class="tag ${/^cala/i.test(p.tipo) ? 'cala' : ''}">${esc(p.tipo)}</span><span>${esc(p.codigo || 'sin código')}</span>${repes.has(p) ? '<span class="dup">(repetida, no se añade)</span>' : ''}</div>`).join('')
    : '';
  $('#btnCargar').disabled = !nuevos.length && !cambios.size;
  $('#btnCargar').textContent = nuevos.length ? `Añadir ${nuevos.length}` : cambios.size ? 'Actualizar' : 'Añadir';
}
async function cargarListado() {
  const { nuevos, cambios } = separarNuevos(parsed);
  for (const [item, datos] of cambios) Object.assign(item, datos);
  state.items.push(...nuevos.map(nuevoItem));
  await save();
  render();
  $('#dlgPegar').classList.add('hidden');
  $('#txtListado').value = '';
  previewListado();
  toast(nuevos.length ? `${nuevos.length} obras añadidas` : 'Listado actualizado');
}

// ---------------- informe ----------------
let ultimoPDF = null;
function nombrePDF() {
  const [y, m, d] = state.fecha.split('-').map(Number);
  const MES = ['ENE', 'FEB', 'MAR', 'ABR', 'MAY', 'JUN', 'JUL', 'AGO', 'SEP', 'OCT', 'NOV', 'DIC'];
  return `${d} ${MES[m - 1]} MU.pdf`;
}
async function generarInforme() {
  const vis = state.items.filter((i) => i.visitada);
  if (!vis.length) { toast('Aún no hay ninguna obra visitada'); return; }
  const pend = state.items.length - vis.length;
  if (pend && !confirm(`Hay ${pend} obra(s) sin visitar que no saldrán en el informe. ¿Continuar?`)) return;
  if (!window.html2canvas || !window.jspdf) { alert('Faltan las librerías del PDF. Abre la app una vez con conexión a internet.'); return; }
  abrir('#dlgInforme');
  $('#infTitle').textContent = 'Generando informe…';
  $('#infPages').innerHTML = '';
  $('#infActions').hidden = true;
  $('#infMail').classList.add('hidden');
  $('#infMail').textContent = '';
  $('#btnReenviar').classList.add('hidden');
  try {
    ultimoPDF = await Report.build(state, vis, pend, resumenSemana(), (msg, img) => {
      $('#infProg').textContent = msg;
      if (img) { const i = new Image(); i.src = img; $('#infPages').appendChild(i); }
    });
    $('#infTitle').textContent = nombrePDF();
    $('#infProg').textContent = `${vis.length} inspecciones · ${(ultimoPDF.size / 1048576).toFixed(1)} MB`;
    $('#infActions').hidden = false;
    enviarCorreo();
    $('#btnCompartir').hidden = !(navigator.canShare && navigator.canShare({ files: [new File([ultimoPDF], nombrePDF(), { type: 'application/pdf' })] }));
  } catch (err) {
    console.error(err);
    $('#infTitle').textContent = 'Error al generar';
    $('#infProg').textContent = err.message || String(err);
    $('#infActions').hidden = false;
  }
}
// ---------------- envío por correo (servicio Google Apps Script) ----------------
const blobB64 = (blob) => new Promise((res, rej) => {
  const r = new FileReader();
  r.onload = () => res(String(r.result).split(',')[1]);
  r.onerror = () => rej(r.error);
  r.readAsDataURL(blob);
});
async function enviarCorreo() {
  const c = state.correo || {};
  const el = $('#infMail');
  $('#btnReenviar').classList.add('hidden');
  if (!c.url || !ultimoPDF) { el.classList.add('hidden'); return; }
  el.className = 'muted';
  el.textContent = '✉️ Enviando copia por correo…';
  try {
    if (!navigator.onLine) throw new Error('sin conexión a internet');
    const vis = state.items.filter((i) => i.visitada);
    const r = await fetch(c.url, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' }, // evita la petición previa CORS
      body: JSON.stringify({
        clave: c.clave || '', nombre: nombrePDF(), fecha: state.fecha, inspector: state.inspector,
        resumen: `Inspecciones: ${vis.length} · Terminadas: ${vis.filter((i) => i.pct === 100).length}`,
        pdf: await blobB64(ultimoPDF)
      })
    });
    let j;
    try { j = await r.json(); } catch { throw new Error(`respuesta no válida del servicio (${r.status})`); }
    if (!j.ok) throw new Error(j.error || 'error del servicio');
    el.className = 'ok';
    el.textContent = `✉️ Copia enviada a ${j.para} ✓`;
  } catch (e) {
    el.className = 'err';
    el.textContent = `✉️ No se pudo enviar el correo: ${e.message || e}`;
    $('#btnReenviar').classList.remove('hidden');
  }
}

function descargar() {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(ultimoPDF);
  a.download = nombrePDF();
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 4000);
}
async function compartir() {
  const f = new File([ultimoPDF], nombrePDF(), { type: 'application/pdf' });
  try { await navigator.share({ files: [f], title: nombrePDF() }); }
  catch (e) { if (e.name !== 'AbortError') descargar(); }
}

// ---------------- arranque ----------------
async function init() {
  // HTML de una versión anterior (caché del navegador): recargar una vez para traer el nuevo
  if (!document.getElementById('mCarrete') || !document.getElementById('fSaveRoll')) {
    if (!sessionStorage.getItem('recargado')) { sessionStorage.setItem('recargado', '1'); location.reload(); return; }
  } else sessionStorage.removeItem('recargado');
  try {
    const s = await DB.get('state');
    if (s) state = s;
    if (!state.semana || typeof state.semana !== 'object') state.semana = {};
    sembrarHistorico();
    if (unificarCalas()) await save();
  } catch (e) { console.warn(e); }
  render();

  $('#btnPegar').onclick = $('#btnPegarEmpty').onclick = () => { abrir('#dlgPegar'); setTimeout(() => $('#txtListado').focus(), 50); };
  $('#txtListado').oninput = previewListado;
  $('#btnClip').onclick = async () => {
    try { $('#txtListado').value = await navigator.clipboard.readText(); previewListado(); }
    catch { toast('Mantén pulsado el cuadro de texto y elige «Pegar»'); }
  };
  $('#btnCargar').onclick = cargarListado;
  document.querySelectorAll('[data-close]').forEach((b) => b.onclick = () => cerrar(b));
  document.querySelectorAll('.modal').forEach((m) => m.addEventListener('click', (e) => { if (e.target === m) m.classList.add('hidden'); }));

  $('#btnAdd').onclick = async () => {
    const it = nuevoItem();
    state.items.push(it); await save(); render(); abrirFicha(it.id);
  };
  $('#btnInforme').onclick = generarInforme;
  $('#btnDescargar').onclick = descargar;
  $('#btnCompartir').onclick = compartir;

  const openMenu = () => {
    $('#mFecha').value = state.fecha; $('#mInsp').value = state.inspector;
    $('#mMailUrl').value = (state.correo && state.correo.url) || ''; $('#mMailKey').value = (state.correo && state.correo.clave) || '';
    $('#mCarrete').checked = state.carrete !== false;
    abrir('#dlgMenu');
  };
  $('#mCarrete').onchange = async (e) => { state.carrete = e.target.checked; await save(); };
  const guardarCorreo = async () => {
    state.correo = { url: $('#mMailUrl').value.trim(), clave: $('#mMailKey').value.trim() };
    await save();
  };
  $('#mMailUrl').onchange = guardarCorreo; $('#mMailKey').onchange = guardarCorreo;
  $('#btnReenviar').onclick = enviarCorreo;
  $('#btnMenu').onclick = openMenu; $('#btnInspector').onclick = openMenu;
  $('#mFecha').onchange = async (e) => { if (e.target.value) { state.fecha = e.target.value; await save(); render(); } };
  $('#mInsp').onchange = async (e) => { state.inspector = e.target.value.trim().toUpperCase() || state.inspector; await save(); render(); };
  $('#btnNuevoDia').onclick = async () => {
    if (!confirm('Se borrarán todas las obras y fotos de este listado (el seguimiento semanal se conserva). ¿Seguro?')) return;
    state = { fecha: hoyISO(), inspector: state.inspector, items: [], semana: state.semana || {}, historico: state.historico || {}, calasUnificadas: true, correo: state.correo, carrete: state.carrete };
    await save(); render(); $('#dlgMenu').classList.add('hidden');
  };

  // ficha
  $('#fBack').onclick = () => cerrarFicha();
  $('#fSave').onclick = guardarFicha;
  $('#fDelete').onclick = borrarFicha;
  $('#fPhoto').onchange = onFoto;
  $('#fPhotoGal').onchange = onFoto;
  $('#fSaveRoll').onclick = guardarFotoIOS;
  $('#fTipo').oninput = pintarChips;
  document.querySelectorAll('#fPct button').forEach((b) => b.onclick = () => setPct(Number(b.dataset.v)));
  document.querySelectorAll('.stepper').forEach((s) => {
    const out = s.querySelector('output');
    s.querySelectorAll('button').forEach((b) => b.onclick = () => {
      out.textContent = Math.max(0, (Number(out.textContent) || 0) + Number(b.dataset.d));
    });
  });
  window.addEventListener('popstate', () => { if (!$('#ficha').classList.contains('hidden')) cerrarFicha(true); });

  // pedir al navegador que no borre los datos
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
  if ('serviceWorker' in navigator && location.protocol.startsWith('http')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
init();
