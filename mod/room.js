// A ride with friends in the modded game: who is in it and what is passed on. No page and no network in here, so it can be tested alone.
// Everybody has traffic of their own; what travels is a name and six numbers. The normal game has a richer ride of its own in mp.js.
(root => {
  const VERSION = 'modded 1',
    MAX = 4,
    num = (x, a, b) => typeof x == 'number' && x >= a && x <= b;
  const clean = x =>
    String(x ?? '')
      .replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069]/g, '')
      .trim()
      .slice(0, 16) || 'Rider';
  // way, side, speed, speed to the side, lean, flags (1 rides, 2 brakes), and in a wheelie its angle
  const place = x =>
    Array.isArray(x) && (x.length == 6 || (x.length == 7 && num(x[6], 0, 1.6))) && num(x[0], -100, 1e8) && num(x[1], -60, 60) && num(x[2], 0, 400) && num(x[3], -60, 60) && num(x[4], -2, 2) && num(x[5], 0, 3)
      ? x.map(n => Math.round(n * 1000) / 1000)
      : null;
  // versions before 4.10.1 take exactly six numbers, so the angle travels beside them
  const six = x => x.slice(0, 6),
    whole = (x, w) => (Array.isArray(x) && x.length == 6 && num(w, 0, 1.6) && w ? place([...x, w]) : place(x));
  // what goes into the game: at most three friends, made anew from checked values
  const list = l =>
    (Array.isArray(l) ? l : [])
      .slice(0, MAX - 1)
      .filter(r => Array.isArray(r) && [1, 2, 3, 4].includes(r[0]))
      .map(r => [r[0], clean(r[1]), place(r[2]), num(r[3], 0, 60000) ? Math.round(r[3]) : 60000]);
  // tell(what, text) reports 'in', 'left', 'joined', 'end' to the page. A peer is anything with say(x), fast(x), close() and rtt.
  class Room {
    constructor(name, host, tell = () => {}, now = () => performance.now()) {
      Object.assign(this, { name: clean(name), host, tell, now, id: host ? 1 : 0, me: null, riders: [], peers: new Set(), link: null });
    }
    get in() {
      return this.id > 0;
    }
    // a guest says hello as soon as the way is open
    hello(p) {
      this.link = p;
      p.say({ t: 'hello', v: VERSION, name: this.name });
    }
    roster() {
      for (const p of this.peers) p.say({ t: 'who', l: [[1, this.name], ...this.riders.map(r => [r.id, r.name])] });
    }
    hear(p, m, quick) {
      if (!m || typeof m != 'object') return;
      if (this.host) return this.fromGuest(p, m, quick);
      if (p !== this.link) return;
      if (quick) {
        if (this.in && Array.isArray(m.r))
          for (const x of m.r.slice(0, MAX - 1)) {
            const r = Array.isArray(x) && this.riders.find(r => r.id === x[0]),
              at = r && whole(x[1], x[3]);
            if (at && num(x[2], 0, 60000)) Object.assign(r, { x: at, at: this.now() - x[2] - p.rtt / 2 });
          }
      } else if (m.t == 'in' && !this.in && [2, 3, 4].includes(m.id)) {
        this.id = m.id;
        this.tell('in');
      } else if (m.t == 'no') this.tell('end', String(m.why).slice(0, 160));
      else if (m.t == 'end') this.tell('end', 'The host has ended the ride.');
      else if (m.t == 'who' && this.in && Array.isArray(m.l)) {
        const old = this.riders,
          seen = new Set([this.id]);
        this.riders = m.l
          .slice(0, MAX)
          .filter(x => Array.isArray(x) && [1, 2, 3, 4].includes(x[0]) && !seen.has(x[0]) && seen.add(x[0]))
          .map(x => old.find(r => r.id == x[0]) || { id: x[0], name: clean(x[1]), x: null, at: 0 });
        this.tell('who');
      }
    }
    fromGuest(p, m, quick) {
      if (!p.id) {
        if (quick || m.t != 'hello') return;
        const no = why => {
          p.say({ t: 'no', why });
          setTimeout(() => p.close(), 500);
        };
        if (m.v !== VERSION) return no('Your friend rides in the modded game. Press Start modded in the menu, then F8, and join there.');
        const id = [2, 3, 4].find(i => !this.riders.some(r => r.id == i));
        if (!id) return no('This ride is full. It has room for 4 players.');
        p.id = id;
        this.peers.add(p);
        this.riders.push({ id, name: clean(m.name), x: null, at: 0 });
        p.say({ t: 'in', id });
        this.roster();
        return this.tell('joined');
      }
      if (quick) {
        const at = whole(m.m, m.w),
          r = at && this.riders.find(r => r.id == p.id);
        if (r) Object.assign(r, { x: at, at: this.now() - p.rtt / 2 });
      } else if (m.t == 'bye') p.close();
    }
    lost(p) {
      if (!this.host) return p === this.link && this.tell('end', this.in ? 'The connection to the host has ended.' : '');
      if (!this.peers.delete(p)) return;
      this.riders = this.riders.filter(r => r.id != p.id);
      this.roster();
      this.tell('left');
    }
    // 20 times a second: my place to the others, and as the host everybody's place to everybody else
    send() {
      if (!this.in) return;
      const t = this.now();
      if (!this.host) return this.me && this.link.fast({ m: six(this.me), w: this.me[6] });
      for (const p of this.peers)
        p.fast({
          r: [
            ...(this.me ? [[1, six(this.me), 0, this.me[6]]] : []),
            ...this.riders.filter(r => r.id != p.id && r.x && t - r.at < 5000).map(r => [r.id, six(r.x), Math.max(0, Math.round(t - r.at)), r.x[6]]),
          ],
        });
    }
    // for the game
    news() {
      const t = this.now();
      return this.riders.map(r => [r.id, r.name, r.x, r.x ? Math.max(0, Math.round(t - r.at)) : 60000]);
    }
    bye() {
      if (this.host) for (const p of this.peers) p.say({ t: 'end' });
      else this.link?.say({ t: 'bye' });
    }
  }
  const all = { Room, place, list, clean, VERSION };
  if (typeof module == 'object') module.exports = all;
  else root.NBRoom = all;
})(globalThis);
