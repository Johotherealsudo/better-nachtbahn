// The page "Lyrics" beside the modded game: one switch. Only here lyrics are switched on for the modded game, a mod cannot do it.
(() => {
  const $ = id => document.getElementById(id);
  let on = false,
    hears = false;
  const SAY = {
    asking: 'Looking for the words of this song…',
    there: 'This song has words.',
    remix: 'This is a remix. With "listen along" the words of the original are laid on it.',
    write: 'This song has no words online. The speech model writes them down: on SoundCloud they come after a few seconds, with Spotify the next time it plays.',
    learn: 'The words of this song have no times. With "listen along" they are found while it plays.',
    none: 'There are no timed words for this song.',
    failed: 'No answer from lrclib.net, it is tried again.',
  };
  window.beside.on((k, x) => {
    if (k == 'tab') {
      $('pals').hidden = x == 'lyrics';
      $('words').hidden = x != 'lyrics';
      $('lyrics').classList.toggle('on', x == 'lyrics');
    }
    if (k != 'lyr') return;
    on = !!x.on;
    $('sing').textContent = on ? 'Switch lyrics off' : 'Switch lyrics on';
    $('sing').setAttribute('aria-pressed', on);
    $('sung').textContent = on ? (x.title ? x.title + ': ' : '') + (SAY[x.state] || 'Start a song in Music, or in the Spotify app.') : '';
    hears = !!x.hears;
    $('along').hidden = !on;
    $('hear').textContent = hears ? 'Switch listen along off' : 'Switch listen along on';
    $('hear').setAttribute('aria-pressed', hears);
    $('ear').textContent = !hears ? '' : /^loading/.test(x.ear) ? 'The speech model is ' + x.ear + '.' : x.ear == 'gpu' ? 'This graphics card cannot run the model Max. Pick another one.' : x.ear == 'failed' ? 'The speech model could not be loaded. Switch it off and on again.' : 'Ready. It hears SoundCloud and the Spotify app.';
  });
  // the models to pick from
  let was = '';
  async function models(x) {
    x ??= await window.beside.ears('get');
    const k = JSON.stringify(x);
    if (!x || k == was) return;
    was = k;
    $('models').replaceChildren(
      ...x.list.map(l => {
        const box = document.createElement('div'),
          b = document.createElement('button');
        box.className = 'model';
        b.setAttribute('aria-pressed', l.picked);
        b.append(l.name);
        for (const [t, s] of [['span', l.for], ['em', l.picked && /^loading/.test(x.ear) ? x.ear : l.mb + (l.there ? ' MB, on this PC' : ' MB to load once')]]) b.append(Object.assign(document.createElement(t), { textContent: s }));
        b.onclick = async () => models(await window.beside.ears('use', l.id));
        box.append(b);
        return box;
      }),
    );
  }
  setInterval(() => !$('words').hidden && !$('along').hidden && models(), 700);
  $('hear').onclick = () => window.beside.ear(!hears);
  $('lyrics').onclick = () => window.beside.tab('lyrics');
  $('sing').onclick = () => window.beside.lyrics(!on);
})();
