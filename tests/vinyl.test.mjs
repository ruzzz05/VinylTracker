import test from 'node:test';
import assert from 'node:assert/strict';
import * as V from '../js/vinyl.js';

test('cleanVinyl valida tipo y color', () => {
  assert.equal(V.cleanVinyl(null), null);
  assert.equal(V.cleanVinyl({ kind: 'flat', color: 'rojo' }), null);
  assert.deepEqual(V.cleanVinyl({ kind: 'raro', color: '#C2243D' }), { kind: 'flat', color: '#c2243d' });
  assert.deepEqual(V.cleanVinyl({ kind: 'picture' }), { kind: 'picture', color: '' });
});
test('label nombra tipo y color', () => {
  assert.equal(V.label({ kind: 'clear', color: '#2f5bff' }), 'Transparente azul');
  assert.equal(V.label({ kind: 'flat', color: '#c2243d' }), 'Rojo');
  assert.equal(V.label({ kind: 'picture', color: '' }), 'Picture disc');
  assert.equal(V.label(null), '');
});
test('css siempre devuelve un fondo y nunca inyecta la portada', () => {
  assert.equal(V.css(null), V.BLACK);
  assert.ok(V.css({ kind: 'marble', color: '#c2243d' }).includes('conic-gradient'));
  assert.equal(V.css({ kind: 'picture', color: '' }, 'javascript:alert(1)'), V.BLACK);
  assert.ok(!V.css({ kind: 'picture', color: '' }, 'https://x.com/a").png').includes('")'.repeat(2)));
});
