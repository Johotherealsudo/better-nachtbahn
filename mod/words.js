// The page "Lyrics" beside the modded game: one switch. Only here lyrics are switched on for the modded game, a mod cannot do it.
(() => {
  const $ = id => document.getElementById(id);
  let on = false,
    hears = false;
  const SAY = {
    asking: 'Looking for the words of this song…',
    there: 'This song has words.',
    remix: 'This is a remix. With "listen along" the words of the original are laid on it.',
    learn: 'The words of this song have no times. With "listen along" they are found while it plays, for the next time.',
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
    $('ear').textContent = !hears ? '' : /^loading/.test(x.ear) ? 'The speech model is ' + x.ear + '.' : x.ear == 'failed' ? 'The speech model could not be loaded. Switch it off and on again.' : 'Ready. It hears SoundCloud, not the Spotify app.';
  });
  $('hear').onclick = () => window.beside.ear(!hears);
  $('lyrics').onclick = () => window.beside.tab('lyrics');
  $('sing').onclick = () => window.beside.lyrics(!on);
})();
