// Aspecto del vinilo: color y tipo de edición (plano, transparente, splatter, marmolado, picture disc).
// Se guarda como { kind, color } en las ediciones de cada disco.
export const COLORS = [['Negro', '#14141a'], ['Blanco', '#f1f1ee'], ['Rojo', '#c2243d'], ['Naranja', '#e2802d'], ['Amarillo', '#e0b43a'], ['Verde', '#2db37a'],
  ['Azul', '#2f5bff'], ['Morado', '#7a4bd6'], ['Rosa', '#e86aa6'], ['Dorado', '#c9a24a'], ['Plata', '#b5b8c0']];
export const KINDS = [['flat', 'Plano'], ['clear', 'Transparente'], ['splatter', 'Splatter'], ['marble', 'Marmolado'], ['picture', 'Picture disc']];

const HEX = /^#[0-9a-f]{6}$/i;
export const cleanVinyl = v => {
  if (!v || typeof v !== 'object') return null;
  const kind = KINDS.some(k => k[0] === v.kind) ? v.kind : 'flat';
  const color = HEX.test(v.color || '') ? v.color.toLowerCase() : '';
  if (kind !== 'picture' && !color) return null;
  return { kind, color };
};

export const colorName = hex => (COLORS.find(c => c[1].toLowerCase() === String(hex).toLowerCase()) || [''])[0];
export const kindName = k => (KINDS.find(x => x[0] === k) || [''])[1];
// «Transparente rojo», «Picture disc», «Rojo»… (vacío si no hay dato)
export function label(v) {
  v = cleanVinyl(v); if (!v) return '';
  if (v.kind === 'picture') return 'Picture disc';
  const c = colorName(v.color);
  return v.kind === 'flat' ? c : [kindName(v.kind), c.toLowerCase()].filter(Boolean).join(' ');
}

const LABEL = 'radial-gradient(circle,#ddd 0 8%,transparent 9%)';
const GROOVES = 'repeating-radial-gradient(circle,#0000 0 2px,#0000001f 3px 3.6px)';
export const BLACK = `${LABEL},${GROOVES},radial-gradient(circle,#14141a 0 100%)`;

// CSS `background` del disco
export function css(v, image = '') {
  v = cleanVinyl(v);
  if (!v) return BLACK;
  const c = v.color;
  switch (v.kind) {
    case 'picture': return image && /^https?:\/\//.test(image) ? `${LABEL},url("${image.replace(/["\\()\s]/g, encodeURIComponent)}") center/cover` : BLACK;
    case 'clear': return `${LABEL},${GROOVES},radial-gradient(circle,${c}59 0 100%),#fff`;
    case 'splatter': return `${LABEL},radial-gradient(circle at 28% 30%,#fff 0 4%,transparent 5%),radial-gradient(circle at 70% 24%,#fff 0 3%,transparent 4%),radial-gradient(circle at 62% 72%,#fff 0 5%,transparent 6%),radial-gradient(circle at 22% 68%,#fff 0 3%,transparent 4%),radial-gradient(circle at 82% 56%,#14141a 0 3%,transparent 4%),${GROOVES},${c}`;
    case 'marble': return `${LABEL},${GROOVES},conic-gradient(from 20deg,${c},#ffffffaa,${c},#0000004d,${c},#ffffff80,${c})`;
    default: return `${LABEL},${GROOVES},${c}`;
  }
}
