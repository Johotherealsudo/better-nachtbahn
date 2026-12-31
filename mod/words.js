// The page "Lyrics" beside the modded game: one switch. Only here lyrics are switched on for the modded game, a mod cannot do it.
(() => {
  const $ = id => document.getElementById(id);
  let on = false;
  const SAY = {
    asking: 'Looking for the words of this song…',
    there: 'This song has words.',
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
  });
  $('lyrics').onclick = () => window.beside.tab('lyrics');
  $('sing').onclick = () => window.beside.lyrics(!on);
})();
