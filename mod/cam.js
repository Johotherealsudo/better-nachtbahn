// Camera: what the picture was filmed with. A real camera bends the picture, blows out a bright sky, sharpens too much or too little, has noise in
// the dark and moves with the body that carries it. The shader part (NB.cam.glsl) sits in the game's last picture step, the numbers below feed it.
(() => {
  const NB = window.NB,
    clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // bend: lens, fov: degrees added, light: exposure, edge: sharpening (below 0 soft), clip: how early bright parts turn white, con: contrast,
  // sat: colour, lift: grey in the black, low and high: colour of shadows and lights, noise: strength and size in pixels at 1080 lines,
  // spots: noise in colours, glow: red rim round lights (film), dark: corners, open: how much the shadows are opened (phone), sway: movement
  const NONE = { bend: 0, fov: 0, light: 1, edge: 0, clip: 0, con: 1, sat: 1, lift: 0, low: [1, 1, 1], high: [1, 1, 1], noise: 0, size: 1, spots: 0, glow: 0, dark: 0, open: 0, sway: 0 };
  const C = {
    action: ['Action camera', 'A small wide camera as on a real helmet: bent edges, hard contrast, sharpened by the camera itself.', { bend: 0.9, fov: 7, light: 1.34, edge: 0.6, clip: 0.55, con: 1.16, sat: 1.12, lift: 0.006, low: [0.93, 1, 1.07], high: [1.02, 1, 0.97], noise: 0.012, size: 1.3, spots: 0.3, dark: 0.12, sway: 0.5 }],
    body: ['Body camera', 'A cheap camera on the chest: very wide, pale colours, a white sky, noise and dark corners.', { bend: 1.35, fov: 8, light: 1.32, edge: -0.35, clip: 0.8, con: 1.06, sat: 0.66, lift: 0.022, low: [0.94, 1.03, 1], high: [1.03, 1.01, 0.93], noise: 0.034, size: 2, spots: 0.7, dark: 0.55, sway: 1.3 }],
    film: ['Film camera', 'A cinema lens and film: closer, soft, with grain, warm lights, cold shadows and a red glow round every lamp.', { fov: -6, light: 1.04, edge: -0.3, clip: 0.15, con: 1.12, sat: 0.92, lift: 0.014, low: [0.9, 1.01, 1.08], high: [1.07, 1.01, 0.91], noise: 0.024, size: 1.7, spots: 0.15, glow: 0.7, dark: 0.3, sway: 0.25 }],
    phone: ['Phone video', 'As a new phone films it: shadows opened, sky held back, everything crisp.', { bend: 0.15, fov: -2, light: 1.2, edge: 0.75, con: 1.05, sat: 1.18, high: [1.01, 1, 0.99], noise: 0.007, size: 1.2, spots: 0.2, dark: 0.04, open: 0.9, sway: 0.35 }],
  };
  const now = () => C[NB.G?.nbCam]?.[2] || {},
    of = k => now()[k] ?? NONE[k];
  // slow and never the same twice: a body breathes and carries the camera, at speed the wind pulls at it
  const drift = (t, a) => Math.sin(t * [0.83, 0.61, 0.71][a] + a * 1.7) * 0.5 + Math.sin(t * [2.1, 1.73, 1.9][a] + a) * 0.32 + Math.sin(t * [5.3, 6.1, 4.7][a] + 2 * a) * 0.18;
  NB.cam = {
    C,
    has: k => k == 'off' || k in C,
    bend: () => of('bend'),
    fov: () => of('fov'),
    sway: (t, v, a) => [0.0052, 0.0036, 0.0075][a] * of('sway') * (0.35 + 0.65 * clamp(v / 60, 0, 1)) * drift(t, a),
    v: { value: new Float32Array(20) },
    tick(lines) {
      const x = { ...NONE, ...now() };
      // in the dark a camera turns itself up: brighter, less contrast, more noise
      if (now().light && NB.mp?.game?.time() == 'night') Object.assign(x, { light: x.light * 1.75, con: 1, clip: x.clip * 0.4, dark: x.dark * 0.45, noise: x.noise * 1.35, lift: x.lift + 0.012 });
      NB.cam.v.value.set([x.light, x.edge, x.clip, x.con, x.sat, x.lift, x.noise, x.size * Math.max(1, (lines || 1080) / 1080), x.spots, x.glow, x.dark, x.open, ...x.low, ...x.high, now().light ? 1 : 0, 0]);
    },
    decl: 'uniform float nbC[20];',
    // before the colour table: light, the camera's own sharpening or softness, the glow in the film
    before: `
if(nbC[18]>.5){
 vec3 e_=c-n*.25*(c/max(c4.rgb,vec3(1e-3)));
 if(nbC[1]>0.)c+=clamp(e_*nbC[1],-.35*c-.01,.35*c+.01);else c-=e_*-nbC[1];
 vec3 w_=texture2D(tB,u).rgb;c+=max(w_.r*.6+w_.g*.3,0.)*vec3(1.,.24,.06)*nbC[9]*.55;
 c=max(c,0.)*nbC[0];
}`,
    // after it: what the camera makes of the picture
    after: `
if(nbC[18]>.5){
 c=clamp(c,0.,1.);float y=dot(c,vec3(.21,.72,.07));
 // phone: dark parts opened, bright ones held back, the colours kept
 float o_=y+nbC[11]*(.30*y*(1.-y)*(1.-y)*2.2-.16*y*y*smoothstep(.55,1.,y));c*=o_/max(y,1e-3);y=o_;
 c=mix(vec3(y),c,nbC[4]*(1.-.45*nbC[2]*smoothstep(.62,1.,y)));
 c=mix(c,c*c*(3.-2.*c),clamp((nbC[3]-1.)*2.4,0.,1.));
 c=mix(c,vec3(1.),nbC[2]*smoothstep(.70,.98,y)*.75);
 c*=mix(vec3(nbC[12],nbC[13],nbC[14]),vec3(nbC[15],nbC[16],nbC[17]),smoothstep(.08,.62,y));
 c=c*(1.-nbC[5])+nbC[5];
 c*=1.-nbC[10]*smoothstep(.35,1.5,r2);
 vec2 g_=floor(gl_FragCoord.xy/nbC[7]);float t_=fract(time*1.31)*417.;
 vec3 z_=vec3(h(g_+t_),h(g_+t_+53.),h(g_+t_+109.))+vec3(h(gl_FragCoord.xy+t_+7.))-1.;
 c+=mix(vec3(z_.g),z_,nbC[8])*nbC[6]*(1.25-.95*y)*smoothstep(-.02,.10,y);
 c=clamp(c,0.,1.);
}`,
    row: () => ({
      k: 'nbCam',
      t: 'pick',
      n: 'Camera look',
      o: () => [['off', 'Off'], ...Object.entries(C).map(([k, [n]]) => [k, n])],
      d: k => (C[k] ? C[k][1] : 'What the ride looks as if it was filmed with. Off is the clear picture of the game.'),
    }),
  };
})();
