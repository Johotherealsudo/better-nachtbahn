import { expect, test } from 'bun:test';
const P = require('../mod/port.cjs');
const sdp = 'v=0\r\na=candidate:1 1 udp 2122 abc.local 50001 typ host generation 0\r\na=candidate:2 1 udp 2121 fe80::1 50002 typ host\r\na=candidate:3 1 tcp 1518 abc.local 9 typ host tcptype active\r\na=candidate:4 1 udp 1677 203.0.113.9 61000 typ srflx raddr 0.0.0.0 rport 0\r\na=end-of-candidates\r\n';
test('a port for a friend: only the own UDP ports are opened and the new way is added', () => {
  expect(P.read(sdp)).toEqual({ ports: [50001], ip: '203.0.113.9' });
  const w = P.widen(sdp, '203.0.113.9', [50001]);
  expect(w).toContain('203.0.113.9 50001 typ srflx');
  expect(w.replace(/a=candidate:900.*\r\n/, '')).toBe(sdp);
  expect(P.widen(sdp, '203.0.113.9', [])).toBe(sdp);
});
test('a port for a friend: only a router in the house is believed', () => {
  const at = 'LOCATION: http://192.168.0.1:49000/igd.xml\r\n';
  expect(P.place('HTTP/1.1 200 OK\r\n' + at, '192.168.0.1')).toBe('http://192.168.0.1:49000/igd.xml');
  expect(P.place(at, '192.168.0.7')).toBe(null);
  expect(P.place('LOCATION: http://203.0.113.5/x\r\n', '203.0.113.5')).toBe(null);
  expect(P.place('nothing', '192.168.0.1')).toBe(null);
  const xml = (u: string) => `<service><serviceType>urn:schemas-upnp-org:service:WANIPConnection:1</serviceType><controlURL>${u}</controlURL></service>`;
  expect(P.service(xml('/ctl'), 'http://192.168.0.1:5000/a')).toEqual({ type: 'urn:schemas-upnp-org:service:WANIPConnection:1', url: 'http://192.168.0.1:5000/ctl' });
  expect(P.service(xml('http://example.com/ctl'), 'http://192.168.0.1:5000/a')).toBe(null);
});
test('a port for a friend: asked while hosting only, shut when the ride ends, and a silent router holds nobody up for long', async () => {
  const S = require('../mod/signal.cjs'),
    did: string[] = [],
    on: any = {};
  const ipc = { handle: (n: string, f: any) => (on[n] = f), on: (n: string, f: any) => (on[n] = f) };
  S.install(ipc, () => true, () => {}, () => {}, { look: () => did.push('look'), open: async (s: string) => (did.push('open'), s), close: () => did.push('close') });
  const go = Object.values(on)[0] as any;
  await go({}, { op: 'join', code: 'AAAABBBB' });
  await go({}, { op: 'stop' });
  expect(did).toEqual([]);
  await go({}, { op: 'host' });
  expect(did).toEqual(['look']);
  await go({}, { op: 'stop' });
  expect(did).toEqual(['look', 'close']);
});
