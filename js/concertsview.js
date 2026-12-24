// Pantalla «Conciertos»: próximas fechas de tus artistas más escuchados, por orden.
import { h, safeUrl } from './dom.js';
import * as K from './concerts.js';
import * as S from './stats.js';
import { prefs } from './storage.js';
import * as store from './storage.js';

const PERIODS = [[6, '6 meses'], [12, '1 año'], [0, 'Todo']];
const LIMIT = 50;
let loaded;                                   // { data, idx } | null (se pide una vez por sesión)

async function load() {
  if (loaded !== undefined) return loaded;
  try {
    const r = await fetch('data/concerts.json');
    if (!r.ok) throw new Error(String(r.status));
    const data = await r.json();
    loaded = { data, idx: K.indexConcerts(data) };
  } catch (e) { loaded = null; }
  return loaded;
}
export const resetConcerts = () => { loaded = undefined; bit = undefined; };

// Sin datos de Ticketmaster: se consulta Bandsintown artista a artista (en el móvil, con caché de 12 h)
const BIT_TTL = 12 * 3600000;
let bit;
async function loadBandsintown(names, onProgress) {
  if (bit && bit.key === names.join('|')) return bit.val;
  const appId = prefs.get('bit.appid', 'vinyltracker');
  let done = 0, fails = 0;
  const one = async name => {
    const key = 'bit:' + name.toLowerCase();
    try {
      const c = await store.get(key);
      if (c && Date.now() - c.at < BIT_TTL) return c.events;
      const r = await fetch(`https://rest.bandsintown.com/artists/${encodeURIComponent(name)}/events?app_id=${encodeURIComponent(appId)}&date=upcoming`);
      if (!r.ok) throw new Error(String(r.status));
      const events = K.fromBandsintown(name, await r.json());
      await store.set(key, { at: Date.now(), events });
      return events;
    } catch (e) { fails++; return []; }
    finally { onProgress(++done, names.length); }
  };
  const results = [], queue = [...names.entries()];
  await Promise.all(Array.from({ length: 4 }, async () => { for (let it; (it = queue.shift());) results[it[0]] = await one(it[1]); }));
  const data = K.bandsintownData(results);
  const val = fails === names.length ? null : { data, idx: K.indexConcerts(data) };
  bit = { key: names.join('|'), val };
  return val;
}

const dateBlock = d => {
  const t = new Date(d + 'T12:00:00');
  return h('div', { class: 'cdate' }, h('b', null, t.getDate()), h('span', null, t.toLocaleDateString('es-ES', { month: 'short' }).replace('.', '')),
    h('small', null, t.toLocaleDateString('es-ES', { weekday: 'short' }).replace('.', '')));
};

const evKey = e => e.url || (e.artist + '|' + e.date);
const readGoing = () => { try { const v = JSON.parse(prefs.get('conc.going', '[]')); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const MESC = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// Fila de agenda: fecha, quién y dónde, «Voy» y enlace a las entradas
function eventRow(e, hl, onGo) {
  const t = new Date(e.date + 'T12:00:00');
  const where = [e.venue, e.city].filter(Boolean).join(', ');
  const link = safeUrl(e.url), going = readGoing().includes(evKey(e));
  const warn = e.status === 'postponed' ? 'Aplazado' : e.status === 'offsale' ? 'Entradas agotadas' : '';
  const extra = [...(e.also || []), ...(e.others || [])].slice(0, 3);
  return h('li', null, h('div', { class: 'ag crow' + (hl ? ' hl' : '') },
    h('div', { class: 'd' }, String(t.getDate()), h('br'), MESC[t.getMonth()]),
    h('div', { class: 'i' }, h('b', null, e.artist),
      h('small', null, [e.title !== e.artist ? e.title : '', where, e.time].filter(Boolean).join(' · ') + (warn ? ' · ' + warn : '')),
      extra.length ? h('small', null, '+ ' + extra.join(', ')) : null,
      link !== '#' ? h('a', { class: 'tix', href: link, target: '_blank', rel: 'noopener' }, 'Entradas ↗') : null),
    h('button', { class: 'go' + (going ? ' on' : ''), type: 'button', 'aria-pressed': String(going),
      onclick: () => { const cur = readGoing(); prefs.set('conc.going', JSON.stringify(going ? cur.filter(k => k !== evKey(e)) : [...cur, evKey(e)])); onGo(); } }, going ? 'Voy ✓' : 'Voy')));
}

// Calendario del mes con un punto en los días con concierto; tocar un día filtra la agenda
let calY = 0, calM = 0, selDay = null;
function calendar(evs, repaint) {
  if (!calY) { const f = evs[0] ? new Date(evs[0].date + 'T12:00:00') : new Date(); calY = f.getFullYear(); calM = f.getMonth(); }
  const first = (new Date(calY, calM, 1).getDay() + 6) % 7, days = new Date(calY, calM + 1, 0).getDate();
  const has = new Set(evs.filter(e => e.date.startsWith(`${calY}-${String(calM + 1).padStart(2, '0')}-`)).map(e => e.date));
  const cells = [];
  for (let i = 0; i < first; i++) cells.push(h('span'));
  for (let d = 1; d <= days; d++) {
    const key = `${calY}-${String(calM + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    cells.push(h('button', { type: 'button', class: (has.has(key) ? 'ev ' : '') + (selDay === key ? 'sel' : ''), 'aria-label': `${d}`, onclick: () => { selDay = selDay === key ? null : key; repaint(); } }, String(d)));
  }
  const shift = n => () => { calM += n; if (calM < 0) { calM = 11; calY--; } if (calM > 11) { calM = 0; calY++; } selDay = null; repaint(); };
  const name = new Date(calY, calM, 1).toLocaleDateString('es-ES', { month: 'long', year: 'numeric' });
  return h('div', { class: 'calwrap' },
    h('div', { class: 'calhead' }, h('b', null, name[0].toUpperCase() + name.slice(1)),
      h('span', null, h('button', { class: 'iconbtn sm', type: 'button', 'aria-label': 'Mes anterior', onclick: shift(-1) }, '‹'), h('button', { class: 'iconbtn sm', type: 'button', 'aria-label': 'Mes siguiente', onclick: shift(1) }, '›'))),
    h('div', { class: 'cal' }, ...'LMXJVSD'.split('').map(x => h('div', { class: 'h' }, x)), ...cells));
}

export function concertsView({ state, onSettings }) {
  const root = h('div');
  const months = Number(prefs.get('concMonths', '12'));
  const rerender = () => root.replaceWith(concertsView({ state, onSettings }));

  root.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Artistas de' }, PERIODS.map(([m, label]) =>
    h('button', { 'aria-pressed': String(months === m), onclick: () => { prefs.set('concMonths', String(m)); rerender(); } }, label))));
  const names = K.artistNames({ stats: state.effStats, apiAlbums: state.apiAlbums, months, limit: LIMIT, topArtists: S.topArtists });
  if (!names.length) {
    root.append(h('div', { class: 'empty' }, h('p', null, 'Necesito saber qué escuchas.'),
      h('p', { class: 'muted' }, 'Conecta Spotify o importa tu historial en Ajustes.'),
      h('div', { class: 'btns', style: 'justify-content:center' }, h('button', { class: 'btn', onclick: onSettings }, 'Ir a Ajustes'))));
    return root;
  }
  const info = h('p', { class: 'muted', role: 'status' }, 'Cargando conciertos…'), calHost = h('div'), list = h('div'), none = h('details', { class: 'dt' });
  root.append(info, calHost, list, none);

  load().then(async L => {
    if (!L || !(L.data.events || []).length) {
      info.textContent = 'Buscando conciertos…';
      L = await loadBandsintown(names, (n, t) => { if (info.isConnected) info.textContent = `Buscando conciertos… ${n}/${t}`; });
    }
    if (!L) {
      info.textContent = '';
      // Sin datos automáticos: enlace directo a las páginas de conciertos de cada artista
      list.replaceChildren(h('div', { class: 'card' }, h('h3', null, 'Sin datos automáticos'),
        h('p', { class: 'muted' }, 'Abre la página de cada artista:'),
        h('ul', { class: 'agenda' }, names.slice(0, 15).map(n => h('li', null, h('div', { class: 'ag' }, h('div', { class: 'i' }, h('b', null, n)),
          h('a', { class: 'go', href: 'https://www.google.com/search?q=' + encodeURIComponent(n + ' conciertos entradas'), target: '_blank', rel: 'noopener' }, 'Google'),
          h('a', { class: 'go', href: 'https://www.bandsintown.com/artist-search?query=' + encodeURIComponent(n), target: '_blank', rel: 'noopener' }, 'Bandsintown'),
          h('a', { class: 'go', href: 'https://www.songkick.com/search?query=' + encodeURIComponent(n) + '&type=artists', target: '_blank', rel: 'noopener' }, 'Songkick'))))),
        h('button', { class: 'btn sec', onclick: () => { resetConcerts(); rerender(); } }, 'Volver a mirar')));
      return;
    }
    const countries = L.data.countries || [];
    const sel = h('select', { 'aria-label': 'País' }, countries.map(c => h('option', { value: c }, K.COUNTRY_NAMES[c] || c)), h('option', { value: '' }, 'Todos los países'));
    const saved = prefs.get('conc.country', 'ES');
    sel.value = saved === '' || countries.includes(saved) ? saved : (countries[0] || '');
    root.insertBefore(h('div', { class: 'filters' }, sel), info);
    selDay = null;
    const per = names.map(n => ({ n, ev: K.eventsFor(L.idx, n) }));
    const all = K.mergeEvents(per.map(p => p.ev));
    const today = new Date().toISOString().slice(0, 10);
    const paint = () => {
      const cc = sel.value, evs = K.filterCountry(all, cc).filter(e => e.date >= today);
      const where = cc ? ' en ' + (K.COUNTRY_NAMES[cc] || cc) : '';
      info.textContent = evs.length ? `${evs.length} concierto${evs.length === 1 ? '' : 's'}${where}.` : '';
      calHost.replaceChildren(evs.length ? calendar(evs, paint) : '');
      const shownEv = selDay ? evs.filter(e => e.date === selDay) : evs;
      if (selDay) list.replaceChildren(h('button', { class: 'chip', type: 'button', onclick: () => { selDay = null; paint(); } }, '✕ Ver todos'));
      else list.replaceChildren();
      if (selDay && !shownEv.length) list.append(h('div', { class: 'empty' }, 'Ese día no hay conciertos.'));
      list.append(...K.groupByMonth(shownEv).map(([k, items]) => h('section', null, h('h2', { class: 'month' }, K.monthLabel(k)), h('ul', { class: 'agenda' }, items.map(e => eventRow(e, selDay === e.date, paint))))));
      if (!evs.length) list.append(h('div', { class: 'empty' }, h('p', null, `Ninguno de tus artistas tiene conciertos anunciados${where}.`),
        h('p', { class: 'muted' }, cc ? 'Prueba con «Todos los países».' : 'La fuente solo cubre sus propios eventos.')));
      const without = per.filter(p => !K.filterCountry(p.ev, cc).some(e => e.date >= today)).map(p => p.n);
      none.replaceChildren(...(without.length ? [h('summary', null, `Sin fechas anunciadas (${without.length})`), h('p', { class: 'muted' }, without.join(', '))] : []));
    };
    sel.addEventListener('change', () => { prefs.set('conc.country', sel.value); paint(); });
    paint();
  });
  return root;
}
