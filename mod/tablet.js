// Better Nachtbahn, the tablet: the game's phone pulled to the size of a tablet. Map, song, web page, light and reflections follow, because the game
// counts all of them from the same few measures. It changes at once, also in the middle of a ride.
(() => {
  const NB = window.NB,
    PHONE = { a: 0.08, b: 0.0385, lcd: [0.0745, 0.0336] }, // half sizes in metres, as the game has them
    TABLET = { a: 0.092, b: 0.0633, lcd: [0.0865, 0.0576] },
    LIFT = [-0.042, 0.046]; // towards the rider and up, over the ignition key and clear of the dash
  const T = (NB.slab = {
    PHONE,
    TABLET,
    // where it sits, from the phone's place o and its axes y and z
    place: (on, o, y, z) => o.map((v, i) => (on ? v + y[i] * LIFT[0] + z[i] * LIFT[1] : v)),
    size: on => ({ ...(on ? TABLET : PHONE), lcd: [...(on ? TABLET : PHONE).lcd], far: on ? 0.22 : 0.16 }),
    // moves the edges of the model outward and leaves corners and buttons as they are. `at` holds the kind of every point: 0 body, 4 glass, the rest holder
    stretch(size, pos, at, uv) {
      const dx = size.a - PHONE.a,
        dy = size.b - PHONE.b;
      if (!dx && !dy) return;
      const out = (v, near, d) => v + Math.max(-1, Math.min(1, v / near)) * d;
      for (let i = 0; i < at.length / 2; i++) {
        const kind = at[i * 2];
        if (kind == 0 || kind == 4) {
          pos[i * 3] = out(pos[i * 3], 0.04, dx);
          pos[i * 3 + 1] = out(pos[i * 3 + 1], 0.02, dy);
        } else pos[i * 3 + 2] = Math.min(pos[i * 3 + 2], -0.0125); // the clamps of the holder stay behind it
        if (kind == 4) {
          uv[i * 2] = out(uv[i * 2], 0.04, dx);
          uv[i * 2 + 1] = out(uv[i * 2 + 1], 0.02, dy);
        }
      }
    },
    // the game writes the shape of the screen into its drawing code; this puts the new one in place of the old one
    words(shape, high, shape2, high2) {
      const l = [
        ['/' + shape + '+', '/' + shape2 + '+'],
        ['*' + shape + ')', '*' + shape2 + ')'],
        ['.y/' + (high / 2).toFixed(1), '.y/' + (high2 / 2).toFixed(1)],
        ['vec2(1024.,' + high + '.)', 'vec2(1024.,' + high2 + '.)'],
      ];
      return code => l.reduce((c, [a, b]) => c.replaceAll(a, b), code);
    },
  });
  T.set = () => {}; // the game puts its own in when it has started
})();
