// The only thing the modded window gets from this mod. Mods of strangers can use it too, so there is nothing in it but the song that plays and three buttons.
const { contextBridge, ipcRenderer: i } = require('electron');
if (process.isMainFrame && location.href.startsWith('app://game/modded.html'))
  contextBridge.exposeInMainWorld('nbplus', {
    onSong: f => {
      i.on('nbp:song', (_, x) => f(x));
      i.send('nbp:ask');
    },
    press: n => i.send('nbp:press', ['next', 'prev', 'play'].includes(n) ? n : ''),
  });
