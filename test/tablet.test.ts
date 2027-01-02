// The tablet: the phone's model pulled apart without bending corners, and the game's drawing code for a taller screen.
import { expect, test } from 'bun:test';
(globalThis as any).window = { ...(globalThis as any).window, NB: (globalThis as any).window?.NB || {} };
await import('../mod/tablet.js');
const T = (globalThis as any).window.NB.slab;
test('the phone stays exactly as the game has it', () => {
  const p = [0.08, 0.0398, 0], was = [...p];
  T.stretch(T.size(false), p, [0, 1], [0, 0]);
  expect(p).toEqual(was);
  expect(T.size(false).lcd).toEqual([0.0745, 0.0336]);
});
test('the edges move out, corners keep their shape, the holder goes behind', () => {
  const s = T.size(true), pos = [0.08, 0.03, 0, 0.07, 0.0385, 0, 0, 0, 0, 0.05, 0.045, 0.005], uv = [0, 0, 0.0771, 0.0356, 0, 0, 0, 0];
  T.stretch(s, pos, [0, 1, 4, 1, 0, 1, 2, 1], uv);
  expect(pos[0] - pos[3]).toBeCloseTo(0.01, 6);
  expect(pos[4] - pos[1]).toBeCloseTo(0.0085, 6);
  expect(pos.slice(6, 9)).toEqual([0, 0, 0]);
  expect(pos.slice(9)).toEqual([0.05, 0.045, -0.0125]);
  expect(uv[2]).toBeCloseTo(0.0771 + s.a - 0.08, 6);
});
test('the drawing code gets the new shape and can get the old one back', () => {
  const code = 'x*.830/2.2173+.1;vec2(.04,.040*2.2173);1.-p.y/231.0;vec2(1024.,462.)', to = T.words('2.2173', 462, '1.5007', 682)(code);
  expect(to).toBe('x*.830/1.5007+.1;vec2(.04,.040*1.5007);1.-p.y/341.0;vec2(1024.,682.)');
  expect(T.words('1.5007', 682, '2.2173', 462)(to)).toBe(code);
});
