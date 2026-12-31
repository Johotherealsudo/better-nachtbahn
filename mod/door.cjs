// The only thing the modded window gets from this mod. Mods of strangers can use it too, so there is nothing in it but the song that plays with its words, three buttons, and names and places of friends on the road. The invite code never comes in here.
const { contextBridge, ipcRenderer: i } = require('electron');
if (process.isMainFrame && location.href.startsWith('app://game/modded.html'))
  contextBridge.exposeInMainWorld('nbplus', {
    onSong: f => {
      i.on('nbp:song', (_, x) => f(x));
      i.send('nbp:ask');
    },
    onWords: f => {
      i.on('nbp:words', (_, x) => f(x));
      i.send('nbp:ask');
    },
    onFriends: f => i.on('nbp:friends', (_, l) => f(l)),
    me: x => i.send('nbp:me', x),
    press: n => i.send('nbp:press', ['next', 'prev', 'play'].includes(n) ? n : ''),
  });
