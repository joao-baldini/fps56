import test from 'node:test';
import assert from 'node:assert/strict';
import { ACTIONS, actionOf, btnOf, keysOf, resetBinds, setBind } from '../src/client/binds.ts';
import { DEFAULTS, merge } from '../src/client/settings.ts';
import { radarAt, radarView } from '../src/client/ui/radar.ts';
import { Btn } from '../src/shared/constants.ts';

test('teclas: padrão sem conflito, segunda tecla e uma tecla por ação', () => {
  const all = ACTIONS.flatMap((a) => a.keys).filter(Boolean); assert.equal(new Set(all).size, all.length);
  assert.equal(actionOf('KeyC'), 'crouch'); assert.equal(actionOf('ControlLeft'), 'crouch'); assert.equal(btnOf(actionOf('KeyW')), Btn.FWD);
  assert.equal(setBind('jump', 1, 'WheelDown'), 'Próxima arma'); assert.deepEqual(keysOf('jump'), ['Space', 'WheelDown']); assert.deepEqual(keysOf('next'), ['', '']); assert.equal(actionOf('WheelDown'), 'jump');
  assert.equal(setBind('jump', 0, 'WheelDown'), '', 'trocar de lugar dentro da mesma ação não tira de ninguém'); assert.deepEqual(keysOf('jump'), ['WheelDown', '']); assert.equal(actionOf('Space'), undefined);
  setBind('jump', 0, ''); assert.deepEqual(keysOf('jump'), ['', '']); assert.deepEqual(DEFAULTS.binds, {}, 'o padrão não é tocado');
  resetBinds(); assert.equal(actionOf('Space'), 'jump'); assert.equal(actionOf('WheelDown'), 'next');
});

test('teclas: o que está salvo e veio torto é descartado', () => {
  assert.deepEqual(merge({ binds: null }).binds, {}); assert.deepEqual(merge({ binds: { jump: ['KeyJ', ''], use: 'KeyE', fwd: ['KeyW'], back: [1, 2] } }).binds, { jump: ['KeyJ', ''] });
});

test('minimapa: centro, giro, borda e mapa completo', () => {
  const b: [number, number, number, number] = [-50, -40, 50, 40], S = { mmRotate: true, mmCenter: true, mmZoom: 100 }, near = (a: number[], c: number[]) => a.forEach((v, i) => assert.ok(Math.abs(v - c[i]) < 1e-6, `${a} e ${c}`));
  let v = radarView(b, 190, 45, 10, 1, S); near(radarAt(v, 190, 45, 10), [95, 95]);
  // quem está à frente aparece acima, seja qual for o lado para onde se olha
  const f = radarAt(v, 190, 45 - Math.sin(1) * 5, 10 - Math.cos(1) * 5); near([f[0]], [95]); assert.ok(f[1] < 95);
  v = radarView(b, 190, 45, 10, 1, { ...S, mmRotate: false, mmCenter: false }); assert.ok(radarAt(v, 190, 45, 10)[0] > 95, 'perto da borda o boneco sai do centro'); assert.ok(Math.abs(radarAt(v, 190, 50, 0)[0] - 190) < 1e-6, 'o quadro para na borda do mapa');
  assert.equal(radarView(b, 190, 0, 0, 0, { ...S, mmZoom: 200 }).s, 2 * radarView(b, 190, 0, 0, 0, S).s);
  v = radarView(b, 400, 45, 10, 1, S, true); for (const [x, z] of [[-50, -40], [50, 40], [50, -40]]) for (const q of radarAt(v, 400, x, z)) assert.ok(q >= 0 && q <= 400);
});
