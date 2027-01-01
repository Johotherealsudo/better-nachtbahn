// Lays the known words of a song on what was heard. The words have the times of the recording they were written for; a remix, a faster or a slower version has others.
// What was heard is full of mistakes, so single words never count: many of them have to agree on one place and one speed.
const plain = s =>
  String(s || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^\p{L}\p{N}]+/gu, '');
const LATE = 0.4, // the model tells a word this much after it began, measured on songs with known times
  STAY = 0.5,
  JUMP = 3.4, // so much has to speak for another place
  NEAR = 0.7; // seconds that words of one place may lie apart
// equal, or one letter off in a longer word
function alike(a, b) {
  if (a == b) return true;
  if (a.length < 5 || b.length < 5 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0,
    j = a.length - 1,
    k = b.length - 1;
  while (i < a.length && a[i] == b[i]) i++;
  while (j >= i && k >= i && a[j] == b[k]) j--, k--;
  return j - i < 1 && k - i < 1;
}
const middle = l => [...l].sort((x, y) => x - y)[l.length >> 1];
// known: [{w, t}], rate: seconds of this song for one second of the known recording, sure: the place is known too (a whole song, only faster or slower)
function follow(known, { rate = 1, sure = false, own = false } = {}) {
  const K = known.map(x => ({ w: plain(x.w), t: x.t })).filter(x => x.w),
    often = new Map();
  for (const x of K) often.set(x.w, (often.get(x.w) || 0) + 1);
  const worth = w => Math.min(1, w.length / 4) / Math.sqrt(Math.min(4, often.get(w)));
  // pieces of the song: from "at" on the known time t is heard at rate * t + b. b null: nothing known here
  const segs = [{ at: 0, rate, b: sure ? 0 : null }];
  let hits = [],
    misses = 0,
    firm = sure; // the speed is known
  const now = () => segs.at(-1);
  // speed and place that fit some hits best, and how far these are from it in the middle
  function line(l) {
    const mk = l.reduce((a, h) => a + h.k, 0) / l.length,
      mt = l.reduce((a, h) => a + h.t, 0) / l.length,
      r = l.reduce((a, h) => a + (h.k - mk) * (h.t - mt), 0) / l.reduce((a, h) => a + (h.k - mk) ** 2, 1e-9),
      b = middle(l.map(h => h.t - r * h.k));
    return { r, b, off: middle(l.map(h => Math.abs(h.t - r * h.k - b))), span: Math.max(...l.map(h => h.k)) - Math.min(...l.map(h => h.k)) };
  }
  function place(heard) {
    const pairs = [];
    heard.forEach((h, i) => K.forEach((k, j) => alike(h.w, k.w) && pairs.push({ i, j, t: h.t - LATE, k: k.t, v: worth(k.w) })));
    const was = now();
    // all pairs that agree on one place
    const near = (r, b0) => {
      const seenI = new Set(),
        seenJ = new Set(),
        got = [];
      let sum = 0;
      for (const q of pairs) {
        if (Math.abs(q.t - r * q.k - b0) > NEAR || seenI.has(q.i) || seenJ.has(q.j)) continue;
        seenI.add(q.i);
        seenJ.add(q.j);
        sum += q.v;
        got.push(q);
      }
      return { sum, got, r };
    };
    // how close together they are: with the wrong speed they drift apart
    const tight = m => {
      const b = middle(m.got.map(q => q.t - m.r * q.k));
      return m.got.reduce((a, q) => a + Math.abs(q.t - m.r * q.k - b), 0) / m.got.length;
    };
    let best = null;
    const rates = firm ? (hits.length ? [1] : [1, 1.02, 0.98, 1.04, 0.96]) : [1, 1.05, 0.95, 1.1, 0.9, 1.15, 0.86, 1.22, 0.82, 1.3, 0.77];
    for (const q of rates)
      for (const p of pairs) {
        const r = (firm ? was.rate : rate) * q,
          m = near(r, p.t - r * p.k),
          jump = was.b == null ? 0 : Math.abs(p.t - was.rate * p.k - was.b),
          score = m.sum * (1 - 0.5 * tight(m)) - Math.min(0.8, jump * 0.3);
        if (!best || score > best.score) best = { ...m, score };
      }
    // a chorus is sung more than once: the song stays where it was, as long as that explains a good part of what was heard
    if (best && was.b != null) {
      const stay = near(was.rate, was.b);
      if (stay.got.length >= 3 && stay.sum >= best.sum * (firm ? STAY : 0.85)) return stay;
      if (firm && best.sum < JUMP) return stay.got.length >= 2 ? stay : null;
    }
    return best && best.got.length >= 4 && best.sum >= 1.8 ? best : null;
  }
  return {
    segs,
    // the words heard between two moments of the song
    hear(from, to, words) {
      const heard = words.map(([w, t]) => ({ w: plain(w), t })).filter(x => x.w && x.t >= from && x.t <= to);
      const m = place(heard),
        s = now();
      if (!m) {
        // words should have been heard and none was: music without words, or another part of the song
        const due = s.b == null ? 0 : K.filter(k => s.rate * k.t + s.b > from + 1 && s.rate * k.t + s.b < to - 1).length;
        misses = due >= 5 ? misses + 1 : 0;
        if (misses >= 2) {
          segs.push({ at: to, rate: s.rate, b: null });
          misses = 0;
          hits = [];
        }
        return false;
      }
      misses = 0;
      const got = m.got.map(p => ({ t: p.t, k: p.k })),
        b = middle(got.map(p => p.t - m.r * p.k)),
        mid = middle(got.map(p => p.k)),
        jump = s.b == null ? 99 : Math.abs((m.r - s.rate) * mid + b - s.b);
      // the same run through the song, only the speed was not known well
      const both = !firm && hits.length ? line([...hits, ...got]) : null,
        runs = both && both.off < 0.3 && both.span > 5 && both.r > rate * 0.7 && both.r < rate * 1.45;
      if (jump > 1.2 && !runs) {
        hits = [];
        const at = Math.max(s.at, Math.min(...got.map(p => p.t)) - 0.3);
        // nothing was ever heard at the place believed so far: it was wrong from the start
        if ((s.b == null && s.at >= at) || (segs.length == 1 && !s.hits && s.b != null)) Object.assign(s, { rate: m.r, b });
        else segs.push({ at, rate: m.r, b });
      }
      hits.push(...got);
      const n = now(),
        l = line(hits);
      n.hits = hits;
      // the speed comes from words that lie far apart, the place from the latest ones
      if (!own && hits.length >= 14 && l.span > 18 && l.off < 0.4 && Math.abs(l.r / rate - 1) < 0.45) {
        n.rate = l.r;
        firm = true;
        // pieces before it are played just as fast
        for (const o of segs) if (o != n && o.b != null && o.guess) Object.assign(o, { b: o.guess - l.r * o.mid, rate: l.r, guess: 0 });
      } else if (runs && hits.length >= 8) n.rate = both.r;
      n.b = middle(hits.slice(-40).map(h => h.t - n.rate * h.k));
      if (!firm) Object.assign(n, { mid, guess: n.rate * mid + n.b });
      return true;
    },
    // the pieces for the next time the song is played: each place from all the words of its piece, not only the latest
    whole: () =>
      segs.map(({ at, rate, b, hits: h }) => {
        const l = b != null && h?.length >= 14 ? line(h) : null;
        if (l && l.span > 18 && Math.abs(l.r / rate - 1) < 0.03) return { at, rate: l.r, b: l.b };
        return { at, rate, b: b != null && h?.length ? middle(h.map(x => x.t - rate * x.k)) : b };
      }),
    // where in this song a known moment is heard, over all pieces
    times: () => lay(segs),
  };
}
// pieces -> a function that gives every place of a known time
const lay = segs => t => segs.flatMap((s, i) => (s.b == null ? [] : [s.rate * t + s.b]).filter(x => x >= s.at - 0.01 && x < (segs[i + 1]?.at ?? 1e9)));
// the words of a text with times: [{w, t}]. Lines without a time for every word share theirs out
function words(text) {
  const out = [],
    sec = (m, s) => +m * 60 + +s,
    lines = String(text || '')
      .split('\n')
      .map(l => /^\[(\d+):([\d.]+)\](.*)$/.exec(l))
      .filter(Boolean)
      .map(m => ({ t: sec(m[1], m[2]), s: m[3] }));
  lines.forEach((l, n) => {
    const marks = [...l.s.matchAll(/<(\d+):([\d.]+)>([^<]*)/g)].filter(m => m[3].trim());
    if (marks.length) return marks.forEach(m => m[3].trim().split(/\s+/).forEach(w => out.push({ w, t: sec(m[1], m[2]), line: n })));
    const w = l.s.trim().split(/\s+/).filter(Boolean),
      long = Math.min(w.length * 0.4, ((lines[n + 1]?.t ?? l.t + 6) - l.t) * 0.9);
    w.forEach((x, i) => out.push({ w: x, t: l.t + (long * i) / w.length, line: n }));
  });
  return out;
}
const mark = t => `${String(Math.floor(t / 60)).padStart(2, '0')}:${(t % 60).toFixed(3).padStart(6, '0')}`;
// the text with the times of this song, in every piece where a line is heard
function retime(text, segs) {
  const out = [];
  for (const l of String(text || '').split('\n')) {
    const m = /^\[(\d+):([\d.]+)\]/.exec(l);
    if (!m) continue;
    const t0 = +m[1] * 60 + +m[2];
    segs.forEach((s, i) => {
      if (s.b == null) return;
      const at = t => Math.max(0, s.rate * t + s.b),
        t = s.rate * t0 + s.b;
      if (t < s.at - 1.5 || t < -0.5 || t >= (segs[i + 1]?.at ?? 1e9) - 0.2) return;
      out.push({ t, l: l.replace(/([<[])(\d+):([\d.]+)([>\]])/g, (_, a, x, y, b) => a + mark(at(+x * 60 + +y)) + b) });
    });
  }
  return out
    .sort((a, b) => a.t - b.t)
    .map(x => x.l)
    .join('\n');
}
// A text the player pasted from a page with lyrics: what belongs to the page and not to the song is left out
const clean = text =>
  String(text || '')
    .slice(0, 20000)
    .replace(/\r/g, '')
    .split('\n')
    .map(l => l.replace(/[<>]/g, '').replace(/^\s*\[\d+:[\d.]+\]/, '').trim())
    .filter(l => l && !/^[[(].*[\])]$/.test(l) && !/^(\d*\s*embed|you might also like|see .* live|get tickets.*|\d+ contributors?.*|translations?|read more|.{1,80} lyrics)$/i.test(l))
    .join('\n');
// a text without any times and everything that was heard of the song, [{from, to, words: [[word, second]]}] -> the text with a time for each line, or ''
function learn(text, all) {
  const lines = String(text || '')
      .split('\n')
      .map(l => l.trim())
      .filter(l => l && !/^\[.*\]$/.test(l)),
    K = lines.flatMap((l, n) => l.split(/\s+/).map((w, i) => ({ w: plain(w), n, i })).filter(k => k.w));
  // of two windows that overlap each word is taken once, from the one where it lies further inside
  const H = all
    .flatMap((a, i) => {
      const lo = i ? (all[i - 1].to + a.from) / 2 : -1,
        hi = all[i + 1] ? (a.to + all[i + 1].from) / 2 : 1e9;
      return a.words.filter(([, t]) => t >= lo && t < hi).map(([w, t]) => ({ w: plain(w), t: t - LATE }));
    })
    .filter(h => h.w);
  if (K.length < 8 || K.length * H.length > 4e6) return '';
  // the longest run through both in the same order, long words count double
  const worth = w => (w.length > 3 ? 1 : 0.5);
  const W = H.length + 1,
    D = new Float32Array((K.length + 1) * W);
  for (let i = K.length - 1; i >= 0; i--)
    for (let j = H.length - 1; j >= 0; j--)
      D[i * W + j] = Math.max(D[(i + 1) * W + j], D[i * W + j + 1], alike(H[j].w, K[i].w) ? D[(i + 1) * W + j + 1] + worth(K[i].w) : 0);
  const got = lines.map(() => []);
  for (let i = 0, j = 0; i < K.length && j < H.length; )
    if (alike(H[j].w, K[i].w) && D[i * W + j] == D[(i + 1) * W + j + 1] + worth(K[i].w)) got[K[i].n].push({ i: K[i++].i, t: H[j++].t });
    else if (D[i * W + j] == D[(i + 1) * W + j]) i++;
    else j++;
  // a line counts with two words that fit together: nobody takes longer than this from one to the other
  const near = (a, b) => b.t > a.t && b.t - a.t < 1.5 + 1.2 * (b.i - a.i),
    fit = got.map(t => {
      let best = [],
        run = [];
      for (const x of t) {
        run = run.length && near(run.at(-1), x) ? [...run, x] : [x];
        if (run.length > best.length) best = run;
      }
      return best.length > 1 ? best : null;
    }),
    sure = fit.filter(Boolean).length;
  if (sure < lines.length * 0.55) return '';
  // every word gets its time: the heard ones theirs, those between them an even share, those at the ends the pace of the line
  const spans = lines.map((l, n) => {
    const f = fit[n];
    if (!f) return null;
    const count = l.split(/\s+/).length,
      pace = Math.min(0.5, Math.max(0.12, (f.at(-1).t - f[0].t) / (f.at(-1).i - f[0].i)));
    return Array.from({ length: count + 1 }, (_, i) => {
      if (i <= f[0].i) return f[0].t - (f[0].i - i) * pace;
      if (i >= f.at(-1).i) return f.at(-1).t + (i - f.at(-1).i) * pace;
      const b = f.findIndex(x => x.i >= i),
        p = f[b - 1],
        q = f[b];
      return p.t + ((q.t - p.t) * (i - p.i)) / (q.i - p.i);
    });
  });
  // lines nobody heard share the room between their neighbours
  for (let n = 0; n < lines.length; n++) {
    if (spans[n]) continue;
    let b = n;
    while (b < lines.length && !spans[b]) b++;
    const from = spans[n - 1]?.at(-1),
      to = spans[b]?.[0],
      all = lines.slice(n, b).map(l => l.split(/\s+/).length),
      sum = all.reduce((x, y) => x + y, 0);
    if (from != null && to != null && to - from < 30 && to - from > sum * 0.1) {
      const step = Math.min(0.6, (to - from) / sum);
      let t = from;
      for (let k = n; k < b; k++) spans[k] = Array.from({ length: all[k - n] + 1 }, (_, i) => t + i * step), (t = spans[k].at(-1));
    }
    n = b - 1;
  }
  let last = 0;
  return lines
    .map((l, n) => {
      if (!spans[n]) return '';
      const t = spans[n].map(x => (last = Math.max(last, x)));
      return `[${mark(t[0])}]${l.split(/\s+/).map((w, i) => `<${mark(t[i])}>${w.replace(/[<>[\]]/g, '')} `).join('')}<${mark(t.at(-1))}>`;
    })
    .filter(Boolean)
    .join('\n');
}
// The same while the song still plays for the first time: the lines heard so far get their times, and from their rhythm the next ones are told ahead.
// A wrong guess lasts until the model has heard further. heard: up to which second of the song it has listened
function ahead(text, all, heard, dur = 1e9) {
  const fresh = [], // the first line of a part
    lines = [];
  let gap = false;
  for (const l of String(text || '').split('\n').map(l => l.trim()))
    if (!l || /^\[.*\]$/.test(l)) gap = true;
    else fresh.push(gap && lines.length > 0), lines.push(l), (gap = false);
  const
    K = lines.flatMap((l, n) => l.split(/\s+/).map((w, i) => ({ w: plain(w), n, i })).filter(k => k.w)),
    H = once(all);
  if (K.length < 8 || H.length < 3 || K.length * H.length > 4e6) return '';
  // words that are passed over cost something, so that a chorus is not taken for its next time; where it ends in the text is free
  const worth = w => (w.length > 3 ? 1 : 0.5),
    SKIP = 0.12,
    MISS = 0.05,
    WAIT = 6,
    W = H.length + 1,
    D = new Float32Array((K.length + 1) * W);
  let end = 0;
  for (let i = 0; i <= K.length; i++)
    for (let j = 0; j < W; j++) {
      if (!i && !j) continue;
      D[i * W + j] = Math.max(i ? D[(i - 1) * W + j] - (j || all[0].from < 8 ? SKIP : 0) : -1e9, j ? D[i * W + j - 1] - MISS : -1e9, i && j && alike(H[j - 1].w, K[i - 1].w) ? D[(i - 1) * W + j - 1] + worth(K[i - 1].w) : -1e9);
      if (j == W - 1 && D[i * W + j] > D[end * W + j]) end = i;
    }
  const got = lines.map(() => []);
  for (let i = end, j = W - 1; i && j; ) {
    const v = D[i * W + j];
    if (alike(H[j - 1].w, K[i - 1].w) && v == Math.fround(D[(i - 1) * W + j - 1] + worth(K[i - 1].w))) got[K[--i].n].unshift({ i: K[i].i, t: H[--j].t });
    else if (v == Math.fround(D[(i - 1) * W + j] - SKIP)) i--;
    else j--;
  }
  const size = lines.map(l => l.split(/\s+/).length),
    fit = got.map(together),
    at = fit.map(f => f && f[0].t - f[0].i * pace(f)),
    sung = [];
  at.forEach((t, n) => t != null && (!sung.length || t > at[sung.at(-1)] + 0.3) && sung.push(n));
  if (sung.length < 2) return '';
  // how long a line takes until the next one begins
  const takes = [];
  for (let k = 1; k < sung.length; k++) {
    const [a, b] = [sung[k - 1], sung[k]],
      each = (at[b] - at[a]) / (b - a);
    if (each > 0.6 && each < 9) for (let n = a; n < b; n++) takes.push({ n, each, sure: b == a + 1 });
  }
  if (!takes.length) return '';
  // lines heard one after the other tell it best, across a hole there may be a pause
  const close = takes.filter(x => x.sure && !fresh[x.n + 1]),
    inside = close.length > 1 ? close : takes.filter(x => !fresh[x.n + 1]),
    usual = middle((inside.length ? inside : takes).slice(-8).map(x => x.each)),
    between = takes.filter(x => x.sure && fresh[x.n + 1]).map(x => x.each),
    pause = between.length ? middle(between) : usual,
    same = new Map(takes.filter(x => x.sure).map(x => [plain(lines[x.n]) + '|' + plain(lines[x.n + 1]), x.each])),
    step = n => same.get(plain(lines[n]) + '|' + plain(lines[n + 1] || '')) || (fresh[n + 1] ? pause : usual);
  const last = sung.at(-1),
    t = lines.map(() => null);
  for (const n of sung) t[n] = at[n];
  // lines between two that were heard share the room
  for (let k = 1; k < sung.length; k++) for (let n = sung[k - 1] + 1; n < sung[k]; n++) t[n] = t[sung[k - 1]] + ((t[sung[k]] - t[sung[k - 1]]) * (n - sung[k - 1])) / (sung[k] - sung[k - 1]);
  for (let n = last + 1; n < lines.length; n++) {
    t[n] = t[n - 1] + step(n - 1);
    // it listened that far and the line was not there yet: a little later then, and after a longer wait nobody knows when
    if (t[n] < heard - WAIT) {
      t[n] = null;
      break;
    }
    if (t[n] < heard - 1.5) t[n] = heard - 1.5;
  }
  return lines
    .map((l, n) => {
      if (t[n] == null || t[n] > dur) return '';
      const room = (t[n + 1] ?? t[n] + usual) - t[n],
        f = t[n] === at[n] ? fit[n] : null,
        each = Math.min(f ? pace(f) : 0.4, (room * 0.95) / size[n]);
      return `[${mark(Math.max(0, t[n]))}]${l.split(/\s+/).map((w, i) => `<${mark(Math.max(0, t[n] + i * each))}>${w.replace(/[<>[\]]/g, '')} `).join('')}<${mark(Math.max(0, t[n] + size[n] * each))}>`;
    })
    .filter(Boolean)
    .join('\n');
}
// of two windows that overlap each word is taken once, from the one where it lies further inside
const once = all =>
  all
    .flatMap((a, i) => {
      const lo = i ? (all[i - 1].to + a.from) / 2 : -1,
        hi = all[i + 1] ? (a.to + all[i + 1].from) / 2 : 1e9;
      return a.words.filter(([, t]) => t >= lo && t < hi).map(([w, t]) => ({ w: plain(w), t: t - LATE }));
    })
    .filter(h => h.w);
// a line counts with two words that fit together: nobody takes longer than this from one to the other
function together(t) {
  let best = [],
    run = [];
  for (const x of t) {
    const a = run.at(-1);
    run = a && x.t > a.t && x.t - a.t < 1.5 + 1.2 * (x.i - a.i) ? [...run, x] : [x];
    if (run.length > best.length) best = run;
  }
  return best.length > 1 ? best : null;
}
const pace = f => Math.min(0.5, Math.max(0.12, (f.at(-1).t - f[0].t) / (f.at(-1).i - f[0].i)));
// what some models say about music without words
const MADE_UP = /^(thank(s| you)( so much)?( for watching)?|you|bye|untertitel.*|subtitles? by.*|sous-titres.*|subtítulos.*|amara\.org.*|copyright.*|(please )?subscribe.*)[.! ]*$/i;
// the words of a song that are nowhere to be found, as the model heard them: lines with a time for every word, or '' when there is hardly anything sung
function write(all, least = 20) {
  const H = all.flatMap((a, i) => {
    const lo = i ? (all[i - 1].to + a.from) / 2 : -1,
      hi = all[i + 1] ? (a.to + all[i + 1].from) / 2 : 1e9;
    return a.words.filter(([w, t]) => t >= lo && t < hi && plain(w) && !/^[[(*♪]/.test(w)).map(([w, t]) => ({ w: w.replace(/[[\]<>♪]/g, ''), t: Math.max(0, t - LATE) }));
  });
  // a model that lost its way says the same few words again and again
  const out = [];
  for (const h of H) {
    out.push(h);
    for (let n = 1; n < 7; n++) {
      const end = out.slice(-n).map(x => plain(x.w)).join(' ');
      let k = 1;
      while (out.length >= n * (k + 1) && out.slice(-n * (k + 1), -n * k).map(x => plain(x.w)).join(' ') == end) k++;
      if (k > (n < 3 ? 6 : 4)) {
        out.length -= n;
        break;
      }
    }
  }
  const lines = [];
  let l = [];
  const next = () => {
    if (l.length && !MADE_UP.test(l.map(x => x.w).join(' '))) lines.push(l);
    l = [];
  };
  for (const h of out) {
    const last = l.at(-1);
    if (last && (h.t - last.t > 1.6 || l.length >= 9 || (l.length >= 3 && /[.!?]$/.test(last.w)) || (l.length >= 5 && /,$/.test(last.w)) || (l.length >= 5 && h.t - last.t > 0.8))) next();
    l.push(last && h.t < last.t ? { w: h.w, t: last.t } : h);
  }
  next();
  if (lines.reduce((n, x) => n + x.length, 0) < least) return '';
  return lines.map(x => `[${mark(x[0].t)}]` + x.map(w => `<${mark(w.t)}>${w.w.replace(/[.,]$/, '')}`).join(' ')).join('\n');
}
module.exports = { clean, write, learn, ahead, words, retime, follow, lay, plain, alike, LATE };
