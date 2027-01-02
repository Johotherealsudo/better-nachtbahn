import { expect, test } from 'bun:test';
const { target, allowed, input } = require('../mod/browse.cjs');
test('an address is opened, words are looked for', () => {
  expect(target('wikipedia.org')).toBe('https://wikipedia.org/');
  expect(target('www.youtube.com/watch?v=abc&t=3')).toBe('https://www.youtube.com/watch?v=abc&t=3');
  expect(target('http://example.com/a')).toBe('http://example.com/a');
  expect(target('big buck bunny')).toBe('https://www.youtube.com/results?search_query=big%20buck%20bunny');
  expect(target('bunny', 'web')).toBe('https://duckduckgo.com/?q=bunny');
  expect(target('  ')).toBe('');
});
test('nothing but web pages', () => {
  for (const u of ['file:///c:/x', 'app://game/index.html', 'javascript:alert(1)', 'data:text/html,x', 'chrome://version', 'x']) expect(allowed(u)).toBe(false);
  for (const t of ['file:///c:/x', 'javascript://a.de/%0Aalert(1)', 'app://game/index.html']) expect(target(t)).toStartWith('https://www.youtube.com/results');
});
test('only known input goes on, held inside the glass', () => {
  expect(input({ type: 'mouseDown', x: 5000, y: -3, n: 9 })).toEqual([{ type: 'mouseDown', x: 1023, y: 0, button: 'left', clickCount: 3 }]);
  expect(input({ type: 'key', key: '@' }).map((x: any) => x.type)).toEqual(['keyDown', 'char', 'keyUp']);
  expect(input({ type: 'key', key: 'Enter' })[1].keyCode).toBe('\r');
  for (const m of [null, { type: 'key', key: 'F12' }, { type: 'key' }, { type: 'other' }]) expect(input(m)).toEqual([]);
});
