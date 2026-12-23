// Pantalla «Recordar»: artistas y canciones que escuchaste mucho y hace tiempo que no suenan,
// con lista de artistas excluidos, playlists de Spotify como fuente extra y botón para crear una playlist con ellos.
import { h, safeImg } from './dom.js';
import { cachedImg } from './imgcache.js';
import * as R from './rediscover.js';
import * as spotify from './spotify.js';
import * as store from './storage.js';
import { prefs } from './storage.js';
import { artistAvatar, artistImage } from './artists.js';
import { trackCover } from './covers.js';

const MONTHS = [[3, '3 meses'], [6, '6 meses'], [12, '1 año'], [24, '2 años']];
let plists = {};                         // id -> { name, at, tracks: [{ a, n, al, u, t }] }  (importadas de Spotify, guardadas en el móvil)
export const preload = async () => { plists = (await store.get('plists', {})) || {}; };
const savePlists = () => store.set('plists', plists);

const readExcluded = () => { try { const v = JSON.parse(prefs.get('rd.excluded', '[]')); return Array.isArray(v) ? v : []; } catch (e) { return []; } };
const writeExcluded = list => prefs.set('rd.excluded', JSON.stringify([...new Set(list)].slice(0, 500)));

const ago = n => (n < 12 ? `hace ${n} ${n === 1 ? 'mes' : 'meses'}` : `hace ${Math.floor(n / 12)} ${Math.floor(n / 12) === 1 ? 'año' : 'años'}` + (n % 12 ? ` y ${n % 12} ${n % 12 === 1 ? 'mes' : 'meses'}` : ''));
const monthLabel = k => { const [y, m] = k.split('-').map(Number); return new Date(y, m - 1, 1).toLocaleDateString('es-ES', { month: 'short', year: 'numeric' }).replace('.', ''); };

const selectedTracks = () => Object.values(plists).flatMap(p => p.tracks);

const keyOf = r => r.artist + '|' + r.name;
let picked = new Set();                   // lo que se ha elegido para la playlist (entra solo lo que añades); se limpia al cambiar de vista
let cur = 0;                              // disco del carrusel que se está viendo
const hueOf = n => [...n].reduce((a, c) => (a * 31 + c.charCodeAt(0)) % 360, 7);
const gradOf = n => `linear-gradient(135deg,hsl(${hueOf(n)},58%,46%),hsl(${(hueOf(n) + 40) % 360},62%,30%))`;
const since = n => (n < 12 ? `${n} ${n === 1 ? 'mes' : 'meses'}` : `${Math.floor(n / 12)} ${Math.floor(n / 12) === 1 ? 'año' : 'años'}`) + ' sin sonar';

// Centro del disco: la foto real del artista (mientras llega, su inicial)
function discLabel(artist) {
  const lab = h('div', { class: 'lab', style: `background:${gradOf(artist)}` }, (artist || '?')[0].toUpperCase());
  artistImage(artist).then(url => {
    if (!url || safeImg(url) === '#') return;
    const img = cachedImg(url, { cls: 'labimg', lazy: false });
    img.addEventListener('load', () => { lab.replaceChildren(img); lab.style.background = 'none'; });
  }).catch(() => {});
  return lab;
}

export function rediscoverView(ctx) {
  const st = ctx.state;
  const root = h('div');
  const months = Number(prefs.get('rd.months', '6')), kind = prefs.get('rd.kind', 'artists');
  const excluded = readExcluded();
  const redo = () => ctx.render();
  const change = (k, v) => { prefs.set(k, v); picked = new Set(); cur = 0; redo(); };

  root.append(h('div', { class: 'seg', role: 'group', 'aria-label': 'Sin escuchar desde hace' }, MONTHS.map(([m, l]) =>
    h('button', { 'aria-pressed': String(months === m), onclick: () => change('rd.months', String(m)) }, l))));
  const plist = selectedTracks();
  const list = R.forgotten(st.effStats, { kind, silent: months, excluded, plist, now: new Date(), minWeight: kind === 'tracks' ? 5 : 12 });

  if (!st.effStats && !plist.length) {
    root.append(h('div', { class: 'empty' }, h('p', null, 'Esto necesita tu historial de Spotify o una playlist.'),
      h('p', { class: 'muted' }, 'Importa tu historial en Ajustes o elige una playlist.')), sourceLink(ctx, redo));
    return root;
  }
  cur = Math.min(cur, Math.max(0, list.length - 1));
  const chosen = () => list.filter(r => picked.has(keyOf(r)));
  const songsOf = r => (kind === 'tracks' ? [r.name] : R.playlistTracks(st.effStats, [r], { kind, plist, maxTracks: 3 }).map(t => t.name));
  const countSongs = () => chosen().reduce((n, r) => n + songsOf(r).length, 0);

  root.append(h('div', { class: 'kind' },
    h('button', { 'aria-pressed': String(kind === 'artists'), onclick: () => change('rd.kind', 'artists') }, 'Artistas'),
    h('button', { 'aria-pressed': String(kind === 'tracks'), onclick: () => change('rd.kind', 'tracks') }, 'Canciones'),
    h('span', { class: 'muted', id: 'rd-total' }, `${list.length} olvidados`)));

  const fab = h('div', { class: 'fab' }, h('button', { class: 'btn', id: 'rd-create', type: 'button',
    onclick: () => createPlaylistFlow(ctx, st.effStats, chosen(), kind, plist) }, 'Crear playlist · ', h('span', { id: 'rd-count' }, '0'), ' temas'));
  const syncFab = () => { const n = countSongs(); fab.querySelector('#rd-count').textContent = String(n); fab.hidden = !n; };

  if (!list.length) { root.append(h('div', { class: 'empty' }, 'Nada por aquí. Prueba con menos meses.')); }
  else {
    const slides = list.map((r, i) => h('div', { class: 'slide' + (i === cur ? ' cur' : ''), 'data-i': String(i) },
      h('div', { class: 'vdisc' }, discLabel(r.artist || r.name))));
    const car = h('div', { class: 'car', id: 'rd-car' }, ...slides);
    const info = h('div', { class: 'rdinfo', id: 'rd-info' });
    const dots = h('div', { class: 'dots' });
    const paintInfo = () => {
      const r = list[cur]; if (!r) return;
      const on = picked.has(keyOf(r)), songs = songsOf(r);
      dots.replaceChildren(...list.slice(0, 12).map((_, i) => h('i', { class: i === cur ? 'on' : '' })));
      slides.forEach((el, i) => el.classList.toggle('cur', i === cur));
      info.replaceChildren(
        h('div', { class: 'nm' }, r.name),
        h('div', { class: 'muted' }, [kind === 'tracks' ? r.artist : '', since(r.ago), r.plays ? `${r.plays} escuchas` : ''].filter(Boolean).join(' · ')),
        h('div', { class: 'tops' }, songs.slice(0, 3).map(t => h('span', { class: 'chip' }, t))),
        h('div', { class: 'acts' },
          h('button', { class: 'btn', id: 'rd-add', type: 'button', 'aria-pressed': String(on), onclick: () => { const k = keyOf(r); if (picked.has(k)) picked.delete(k); else picked.add(k); paintInfo(); syncFab(); } },
            on ? '✓ Añadido' : `▶ Añadir ${songs.length} ${songs.length === 1 ? 'tema' : 'temas'}`),
          h('button', { class: 'btn sec no', id: 'rd-no', type: 'button', 'aria-label': `No me interesa ${r.artist}`,
            onclick: () => { writeExcluded([...excluded, r.artist]); ctx.toast(`Ocultado: ${r.artist}`); redo(); } }, 'No')));
    };
    let t;
    car.addEventListener('scroll', () => { clearTimeout(t); t = setTimeout(() => { const i = Math.round(car.scrollLeft / (car.clientWidth || 1)); if (i !== cur && list[i]) { cur = i; paintInfo(); } }, 80); });
    root.append(car, dots, info);
    paintInfo();
    requestAnimationFrame(() => { car.scrollLeft = cur * car.clientWidth; });
  }
  root.append(fab); syncFab();
  if (excluded.length) {
    root.append(h('details', { class: 'dt' }, h('summary', null, `Artistas ocultos (${excluded.length})`),
      h('div', { class: 'chips' }, excluded.map(n => h('button', { class: 'chip', type: 'button', title: 'Volver a incluir', onclick: () => { writeExcluded(excluded.filter(x => x !== n)); redo(); } }, n + ' ×')))));
  }
  root.append(sourceLink(ctx, redo));
  return root;
}

// ---------- playlists como fuente ----------
function sourceLink(ctx, redo) {
  const ids = Object.keys(plists);
  if (!spotify.isConnected()) return h('p', { class: 'muted foot' }, 'Conecta Spotify en Ajustes para crear playlists.');
  return h('div', { class: 'foot' }, h('button', { class: 'linkbtn', type: 'button', onclick: () => pickPlaylists(ctx, redo) },
    ids.length ? `Usando ${ids.length} playlist${ids.length === 1 ? '' : 's'} · cambiar` : 'Usar también mis playlists'));
}

async function pickPlaylists(ctx, redo) {
  const body = h('div', null, h('p', { class: 'muted', role: 'status' }, 'Cargando tus playlists…'));
  ctx.showPanel(h('h2', null, 'Elegir playlists'), body);
  let all;
  try { all = await spotify.myPlaylists(); }
  catch (e) { body.replaceChildren(errorBlock(ctx, e)); return; }
  if (!all.length) { body.replaceChildren(h('p', { class: 'muted' }, 'No tienes playlists.')); return; }
  const boxes = all.map(p => ({ p, el: h('input', { type: 'checkbox', checked: !!plists[p.id], style: 'width:auto;margin:0 10px 0 0' }) }));
  const status = h('p', { class: 'muted', role: 'status' });
  const go = h('button', { class: 'btn' }, 'Importar las marcadas');
  go.addEventListener('click', async () => {
    go.disabled = true;
    const next = {};
    try {
      for (const { p, el } of boxes) {
        if (!el.checked) continue;
        if (plists[p.id]) { next[p.id] = plists[p.id]; continue; }
        status.textContent = `Importando «${p.name}»…`;
        const items = await spotify.playlistItems(p.id, (n, t) => { status.textContent = `Importando «${p.name}»… ${n}/${t}`; });
        next[p.id] = { name: p.name, at: Date.now(), tracks: R.parsePlaylistItems(items) };
      }
      plists = next; await savePlists();
      ctx.closeSheet(); ctx.toast('Playlists importadas'); redo();
    } catch (e) { status.textContent = ''; body.append(errorBlock(ctx, e)); go.disabled = false; }
  });
  body.replaceChildren(
    h('p', { class: 'muted' }, 'Marca las que quieras usar como fuente.'),
    ...boxes.map(({ p, el }) => h('label', { style: 'display:flex;align-items:center;margin:8px 0;color:var(--text);font-size:1rem' }, el, h('span', null, `${p.name} `, h('small', { class: 'muted' }, `${p.total} canciones`)))),
    status, h('div', { class: 'btns' }, go, h('button', { class: 'btn sec', onclick: ctx.closeSheet }, 'Cancelar')));
}

const errorBlock = (ctx, e) => h('div', null, h('p', { class: 'muted bad' }, e.message),
  e.code === 'scope' ? h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: () => { ctx.closeSheet(); ctx.go('ajustes'); } }, 'Ir a Ajustes')) : null);

// ---------- crear una playlist con lo marcado ----------
// Paso 1: nombre y tamaño. Paso 2: busca en Spotify (4 a la vez), crea la playlist y añade. Al final, enlace para abrirla.
function createPlaylistFlow(ctx, S, list, kind, plist) {
  if (!spotify.isConnected()) return ctx.toast('Conecta Spotify en Ajustes', true);
  let size = Number(prefs.get('rd.size', '30'));
  const dflt = `Redescubre · ${new Date().toLocaleDateString('es-ES', { day: 'numeric', month: 'short' })}`;
  const name = h('input', { type: 'text', value: dflt, 'aria-label': 'Nombre', maxlength: '80', autocomplete: 'off' });
  const info = h('p', { class: 'muted' });
  const sizes = [[15, '15'], [30, '30'], [50, '50'], [100, '100']];
  const seg = h('div', { class: 'seg', role: 'group', 'aria-label': 'Canciones' });
  const refresh = () => {
    seg.replaceChildren(...sizes.map(([n, l]) => h('button', { 'aria-pressed': String(size === n), onclick: () => { size = n; prefs.set('rd.size', String(n)); refresh(); } }, l)));
    const n = R.playlistTracks(S, list, { kind, plist, maxTracks: size }).length;
    info.textContent = `${n} canciones de ${list.length} ${kind === 'artists' ? 'artistas' : 'canciones'}`;
  };
  refresh();
  ctx.showPanel(h('h2', null, 'Crear playlist'), h('label', null, 'Nombre'), name, h('label', null, 'Máximo de canciones'), seg, info,
    h('div', { class: 'btns' }, h('button', { class: 'btn wide', type: 'button', onclick: () => runCreate(ctx, S, list, kind, plist, name.value.trim() || dflt, size) }, 'Crear en Spotify')));
}

async function runCreate(ctx, S, list, kind, plist, plName, size) {
  const tracks = R.playlistTracks(S, list, { kind, plist, maxTracks: size });
  if (!tracks.length) return ctx.toast('No hay canciones para la playlist', true);
  const status = h('p', { class: 'muted', role: 'status' }, 'Creando la playlist…');
  const bar = h('div', { class: 'bar' }, h('i', { id: 'pl-bar' }));
  const body = h('div', null, status, bar);
  ctx.showPanel(h('h2', null, 'Crear playlist'), body);
  const setBar = f => { const el = body.querySelector('#pl-bar'); if (el) el.style.width = Math.round(f * 100) + '%'; };
  let pl = null;
  try {
    // La playlist se crea ANTES de buscar: si Spotify no deja crearla, se sabe al momento
    let blocked = null;
    try { pl = await spotify.createPlaylist(plName, 'Lo que escuchabas mucho y hace tiempo que no suena. Creada con VinylTracker.'); }
    catch (e) { if (e.status === 403) blocked = e; else throw e; }
    const found = new Array(tracks.length).fill(null);
    let done = 0, lastErr = null, stop = false;
    status.textContent = `Buscando en Spotify… 0/${tracks.length}`;
    const worker = async next => {
      for (let i = next(); i < tracks.length && !stop; i = next()) {
        const t = tracks[i];
        let u = t.uri || null;
        if (!u) {
          try { u = await spotify.findTrackUri(t.artist, t.name); }
          catch (e) { lastErr = e; if (/rechaz/.test(e.message)) stop = true; }
        }
        if (u) found[i] = { u, t };
        status.textContent = `Buscando en Spotify… ${++done}/${tracks.length}`; setBar(done / tracks.length * .9);
      }
    };
    let idx = 0; const next = () => idx++;
    await Promise.all([worker(next), worker(next), worker(next), worker(next)]);
    const seen = new Set(), ok = found.filter(f => f && !seen.has(f.u) && seen.add(f.u));
    if (!ok.length) throw new Error(lastErr ? 'Spotify no deja buscar: ' + lastErr.message : 'No encontré ninguna de las canciones en Spotify.');
    if (blocked) { showTrackList(ctx, body, ok, tracks.length); return; }
    status.textContent = 'Añadiendo las canciones…';
    await spotify.addToPlaylist(pl.id, ok.map(f => f.u)); setBar(1);
    const url = (pl.external_urls || {}).spotify || `https://open.spotify.com/playlist/${pl.id}`;
    const missing = tracks.length - ok.length;
    body.replaceChildren(h('p', { class: 'own' }, `✓ «${plName}» · ${ok.length} canciones` + (missing ? ` (${missing} no están en Spotify)` : '')),
      h('div', { class: 'btns' }, h('a', { class: 'btn wide', href: url, target: '_blank', rel: 'noopener' }, 'Abrir en Spotify'),
        h('button', { class: 'btn sec wide', onclick: ctx.closeSheet }, 'Cerrar')));
  } catch (e) {
    if (pl && pl.id) spotify.dropPlaylist(pl.id);           // no se deja una playlist vacía
    body.replaceChildren(errorBlock(ctx, e), h('div', { class: 'btns' }, h('button', { class: 'btn sec', onclick: ctx.closeSheet }, 'Cerrar')));
  }
}

// Spotify no deja crear playlists a esta app (403): se enseña la lista encontrada para pasarla a mano
function showTrackList(ctx, body, found, total) {
  const link = f => 'https://open.spotify.com/track/' + String(f.u).split(':').pop();
  const copy = async () => {
    try { await navigator.clipboard.writeText(found.map(link).join('\n')); ctx.toast('Enlaces copiados'); } catch (e) { ctx.toast('No se pudo copiar', true); }
  };
  body.replaceChildren(
    h('p', { class: 'muted' }, 'Spotify no deja crear playlists desde la app (error 403). Estas son las canciones' + (found.length < total ? ` (${total - found.length} no se encontraron)` : '') + ':'),
    h('ul', { class: 'list' }, found.map((f, i) => h('li', null, h('a', { class: 'row static frow', href: link(f), target: '_blank', rel: 'noopener' },
      h('div', { class: 'n' }, i + 1), h('div', { class: 't' }, h('b', null, f.t.name), h('span', null, f.t.artist)), h('div', { class: 'm' }, '↗'))))),
    h('div', { class: 'btns' }, h('button', { class: 'btn', onclick: copy }, 'Copiar enlaces'), h('button', { class: 'btn sec', onclick: ctx.closeSheet }, 'Cerrar')));
}
