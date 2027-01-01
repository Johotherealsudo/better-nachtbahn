// Multiplayer: some networks only let PCs talk when one of them has an open door. While this PC hosts, the router is asked (UPnP) to open one for a friend who
// comes in, and to shut it when the ride ends. It is UDP, leads only to this PC, and the router shuts it by itself after two hours when the game was killed.
const dgram = require('dgram'),
  os = require('os');
const LEASE = 7200,
  WHAT = 'urn:schemas-upnp-org:device:InternetGatewayDevice:1',
  home = a => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(a);
// the addresses of this PC in the house, without the cards of virtual machines
const own = (cards = os.networkInterfaces()) =>
  Object.entries(cards)
    .filter(([n]) => !/wsl|hyper-v|vethernet|virtualbox|vmware|docker|loopback/i.test(n))
    .flatMap(([, l]) => l)
    .filter(x => x.family == 'IPv4' && !x.internal && home(x.address))
    .map(x => x.address);
// where the router tells what it can do: only an address in the house that is the one that answered
const place = (text, from) => {
  try {
    const u = new URL(/^location:\s*(\S+)/im.exec(String(text))[1]);
    return u.protocol == 'http:' && u.hostname == from && home(from) ? u.href : null;
  } catch {
    return null;
  }
};
const service = (xml, at) => {
  const m = /<serviceType>\s*(urn:schemas-upnp-org:service:WAN(?:IP|PPP)Connection:\d)\s*<\/serviceType>[\s\S]*?<controlURL>\s*([^<\s]+)\s*<\/controlURL>/.exec(String(xml).slice(0, 200000));
  if (!m) return null;
  const u = new URL(m[2].replace(/&amp;/g, '&'), at);
  return u.hostname == new URL(at).hostname ? { type: m[1], url: u.href } : null;
};
function ask(ip, ms) {
  return new Promise(done => {
    const s = dgram.createSocket('udp4'),
      found = new Set(),
      end = () => {
        try {
          s.close();
        } catch {}
        done([...found]);
      };
    s.on('error', end);
    s.on('message', (m, from) => {
      const u = place(m, from.address);
      if (u && found.size < 6) found.add(u);
    });
    s.bind(0, ip, () => {
      const q = Buffer.from(`M-SEARCH * HTTP/1.1\r\nHOST: 239.255.255.250:1900\r\nMAN: "ssdp:discover"\r\nMX: 1\r\nST: ${WHAT}\r\n\r\n`);
      for (const t of [0, 250]) setTimeout(() => s.send(q, 1900, '239.255.255.250', () => {}), t);
      setTimeout(end, ms);
    });
  });
}
async function call(r, name, args) {
  const body = Object.entries(args).map(([k, v]) => `<${k}>${v}</${k}>`).join('');
  const a = await fetch(r.url, {
    method: 'POST',
    redirect: 'error',
    signal: AbortSignal.timeout(4000),
    headers: { 'content-type': 'text/xml; charset="utf-8"', soapaction: `"${r.type}#${name}"` },
    body: `<?xml version="1.0"?><s:Envelope xmlns:s="http://schemas.xmlsoap.org/soap/envelope/" s:encodingStyle="http://schemas.xmlsoap.org/soap/encoding/"><s:Body><u:${name} xmlns:u="${r.type}">${body}</u:${name}></s:Body></s:Envelope>`,
  });
  return a.ok;
}
// candidates of a description: the UDP ports of this PC and its address as seen from outside
function read(sdp) {
  const c = [...String(sdp).matchAll(/^a=candidate:\S+ 1 udp \d+ (\S+) (\d+) typ (\w+)/gim)];
  return { ports: [...new Set(c.filter(x => x[3] == 'host' && !x[1].includes(':')).map(x => +x[2]))].slice(0, 3), ip: c.find(x => x[3] == 'srflx' && /^[\d.]+$/.test(x[1]))?.[1] || '' };
}
const widen = (sdp, ip, ports) => {
  const l = ports.map((p, i) => `a=candidate:90${i} 1 udp ${1677000000 - i} ${ip} ${p} typ srflx raddr 0.0.0.0 rport 0\r\n`).join(''),
    at = String(sdp).search(/^a=candidate:/m);
  return at < 0 || !l ? sdp : sdp.slice(0, at) + l + sdp.slice(at);
};
module.exports = () => {
  let routers = null,
    open = [],
    turn = 0;
  // once per ride: which routers would do it
  const look = () =>
    (routers ||= (async () => {
      const l = [];
      await Promise.all(
        own().map(async ip => {
          for (const at of await ask(ip, 2200)) {
            const x = await fetch(at, { redirect: 'error', signal: AbortSignal.timeout(3000) })
              .then(r => r.text())
              .then(t => service(t, at))
              .catch(() => null);
            if (x && !l.some(r => r.url == x.url)) l.push({ ...x, ip });
          }
        }),
      );
      return l;
    })().catch(() => []));
  const shut = o => call(o.r, 'DeletePortMapping', { NewRemoteHost: '', NewExternalPort: o.port, NewProtocol: 'UDP' }).catch(() => false);
  return {
    look,
    // opens the ports of this description and gives it back with the new way in it. Nothing happens when the router does not want to
    async open(sdp) {
      const mine = turn,
        { ports, ip } = read(sdp);
      if (!ip || !ports.length) return sdp;
      const good = [];
      for (const r of await look()) {
        for (const port of ports) {
          if (good.includes(port) || mine != turn) continue;
          if (open.some(o => o.port == port)) {
            good.push(port); // the same answer is sent again
            continue;
          }
          const ok = await call(r, 'AddPortMapping', { NewRemoteHost: '', NewExternalPort: port, NewProtocol: 'UDP', NewInternalPort: port, NewInternalClient: r.ip, NewEnabled: 1, NewPortMappingDescription: 'NACHTBAHN', NewLeaseDuration: LEASE }).catch(() => false);
          if (!ok) continue;
          const o = { r, port };
          if (mine != turn) await shut(o); // the ride ended meanwhile
          else good.push(port), open.push(o);
        }
      }
      return widen(sdp, ip, good);
    },
    async close() {
      turn++;
      routers = null;
      const l = open;
      open = [];
      return (await Promise.all(l.map(shut))).filter(Boolean).length;
    },
    count: () => open.length,
  };
};
Object.assign(module.exports, { own, place, service, read, widen });
