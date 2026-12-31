// The page "Friends" beside the modded game. The connection goes from PC to PC (WebRTC) and lives only here, never in the game's window.
(() => {
  const { Room, clean } = window.NBRoom,
    api = window.beside,
    $ = id => document.getElementById(id),
    now = () => performance.now(),
    ICE = { iceServers: [{ urls: ['stun:stun.cloudflare.com:3478', 'stun:stun.l.google.com:19302'] }] };
  let room = null,
    code = '',
    trying = null,
    ways = new Map(), // the host's guests by their connection id
    state = '';

  function draw(text = state) {
    state = text;
    const on = !!room?.in;
    $('out').hidden = on;
    $('in').hidden = !on;
    $('invite').hidden = !room?.host;
    $('code').textContent = code && code.slice(0, 4) + '-' + code.slice(4);
    $('go').disabled = $('host').disabled = !!trying;
    $('state').textContent = state;
    $('who').replaceChildren(
      ...(on ? [{ name: room.name + ' (you)' }, ...room.riders] : []).map(r => {
        const li = document.createElement('li');
        li.textContent = r.name;
        return li;
      }),
    );
  }
  const name = () => {
    const n = clean($('name').value);
    localStorage.setItem('name', n);
    return n;
  };
  const gathered = pc =>
    new Promise(r => {
      if (pc.iceGatheringState == 'complete') return r();
      // without an address seen from outside only PCs in the same house can meet: then it gets more time
      setTimeout(() => (/ typ srflx/.test(pc.localDescription?.sdp) ? r() : setTimeout(r, 4000)), 2500);
      pc.addEventListener('icegatheringstatechange', () => pc.iceGatheringState == 'complete' && r());
    });
  // why there was no way to the host, as exactly as it can be known
  const noWay = p =>
    p.found
      ? 'Found your friend, but your two networks do not let the PCs connect directly. It can work if one of you uses another network.'
      : p.met
        ? 'Nobody answered to this code. Is it the newest code, is your friend still hosting, and do you both have the newest version of the mod?'
        : 'The meeting servers cannot be reached. A virus scanner, a firewall or your network may block them.';
  // one connection: 'sure' for what must arrive, 'quick' for places
  function way(mine, open) {
    const pc = new RTCPeerConnection(ICE),
      p = { pc, rtt: 60, heard: now(), n: 0, sec: 0 };
    const put = (ch, x) => {
      try {
        if (ch?.readyState == 'open' && ch.bufferedAmount < 262144) ch.send(JSON.stringify(x));
      } catch {}
    };
    p.say = x => put(p.sure, x);
    p.fast = x => put(p.quick, x);
    p.close = () => {
      if (p.over) return;
      p.over = true;
      pc.close();
      mine.lost(p);
    };
    const take = ch => {
      if (ch.label != 'sure' && ch.label != 'quick') return;
      const quick = ch.label == 'quick';
      p[ch.label] = ch;
      ch.onmessage = e => {
        const t = Math.floor(now() / 1000);
        if (t != p.sec) [p.sec, p.n] = [t, 0];
        if (++p.n > 600) return p.close();
        if (p.n > 200 || p.over || typeof e.data != 'string' || e.data.length > 4000) return;
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        p.heard = now();
        if (m?.t == 'ping') return p.say({ t: 'pong', x: m.x });
        if (m?.t == 'pong') {
          if (m.x >= 0 && m.x <= now()) p.rtt = p.rtt * 0.7 + Math.min(1000, now() - m.x) * 0.3;
          return;
        }
        mine.hear(p, m, quick);
      };
      if (!quick) {
        ch.onopen = () => open?.(p);
        ch.onclose = p.close;
      }
    };
    p.take = take;
    pc.ondatachannel = e => take(e.channel);
    pc.onconnectionstatechange = () => ['failed', 'closed'].includes(pc.connectionState) && p.close();
    return p;
  }
  function leave(text = '') {
    const r = room,
      old = [...ways.values(), trying, r?.link].filter(Boolean);
    r?.bye();
    if (r) r.tell = () => {};
    room = trying = null;
    ways = new Map();
    code = '';
    setTimeout(() => old.forEach(p => p.close()), 150); // a moment for the goodbye to go out
    api.mp({ op: 'stop' });
    api.news(null);
    draw(text);
  }
  async function host() {
    leave('Opening…');
    const mine = (room = new Room(name(), true, () => room === mine && draw('')));
    const c = await api.mp({ op: 'host' });
    if (room !== mine) return;
    if (!c) return leave('Hosting did not start. Please try again.');
    code = c;
    draw('');
  }
  async function offered({ cid, sdp }) {
    const mine = room;
    if (!mine?.host) return;
    const was = ways.get(cid);
    if (was) return was.answer && api.mp({ op: 'answer', cid, sdp: was.answer });
    if (ways.size > 8) return;
    const p = way(mine),
      shut = p.close;
    p.close = () => {
      if (ways.get(cid) === p) ways.delete(cid);
      shut();
    };
    ways.set(cid, p);
    setTimeout(() => {
      if (p.id || ways.get(cid) !== p) return;
      p.close();
      draw('A friend with your code was here, but your two networks do not let the PCs connect directly.');
    }, 25000);
    try {
      await p.pc.setRemoteDescription({ type: 'offer', sdp });
      await p.pc.setLocalDescription(await p.pc.createAnswer());
      await gathered(p.pc);
      p.answer = p.pc.localDescription.sdp;
      if (room === mine) api.mp({ op: 'answer', cid, sdp: p.answer });
    } catch {
      p.close();
    }
  }
  async function join() {
    const c = $('join').value.toUpperCase().replace(/[\s-]/g, '');
    if (c.length != 8) return draw('An invite code has 8 letters and digits.');
    leave('Looking for your friend…');
    let was = false;
    const mine = (room = new Room(name(), false, (what, why) => {
      if (room !== mine) return;
      if (what == 'end') return leave(why || (was ? 'The connection to the host has ended.' : noWay(p)));
      if (what == 'in') {
        was = true;
        trying = null;
        api.mp({ op: 'stop' });
      }
      draw('');
    }));
    const p = (trying = way(mine, p => {
        draw('Found. Connecting…');
        mine.hello(p);
      })),
      cid = crypto.randomUUID();
    draw();
    p.take(p.pc.createDataChannel('sure'));
    p.take(p.pc.createDataChannel('quick', { ordered: false, maxRetransmits: 0 }));
    setTimeout(() => trying === p && leave(noWay(p)), 35000);
    try {
      await p.pc.setLocalDescription(await p.pc.createOffer());
      await gathered(p.pc);
      if (trying === p && !(await api.mp({ op: 'join', code: c, cid, sdp: p.pc.localDescription.sdp })) && trying === p) leave('This is not a valid invite code.');
    } catch {
      if (trying === p) leave(noWay(p));
    }
  }
  api.on((k, d) => {
    if (k == 'offer') offered(d);
    else if (k == 'met' && trying) trying.met = true;
    else if (k == 'answer' && trying?.pc.signalingState == 'have-local-offer') {
      trying.found = true;
      draw('Found your friend. Connecting…');
      trying.pc.setRemoteDescription({ type: 'answer', sdp: d.sdp }).catch(() => {});
    }
    else if (k == 'me' && room) room.me = d;
    else if (k == 'tab') for (const t of ['music', 'friends']) $(t).classList.toggle('on', t == d);
  });
  setInterval(() => {
    if (!room?.in) return;
    room.send();
    api.news(room.news());
  }, 50);
  setInterval(() => {
    for (const p of [...ways.values(), room?.link].filter(Boolean)) {
      p.say({ t: 'ping', x: now() });
      if (now() - p.heard > 12000 && (p.id || !room?.host)) p.close();
    }
  }, 1000);
  $('name').value = localStorage.getItem('name') || '';
  $('host').onclick = host;
  $('go').onclick = join;
  // braces on purpose: a handler that gives back false swallows the key
  $('join').onkeydown = e => {
    if (e.key == 'Enter') join();
  };
  $('leave').onclick = () => leave();
  $('copy').onclick = async () => draw((await api.mp({ op: 'copy' })) ? 'Copied. Send it only to friends.' : '');
  $('back').onclick = () => api.back();
  for (const t of ['music', 'friends']) $(t).onclick = () => api.tab(t);
  draw();
})();
