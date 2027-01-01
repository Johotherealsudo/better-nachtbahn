// Between the page beside the game (beside.html) and its program. Never loaded into the game's window.
const { contextBridge, ipcRenderer: i } = require('electron');
contextBridge.exposeInMainWorld('beside', {
  mp: m => i.invoke('nb:mp', m),
  on: f => {
    i.on('nb:mp', (_, { k, ...d }) => f(k, d));
    i.on('bs:me', (_, x) => f('me', x));
    i.on('bs:tab', (_, x) => f('tab', x));
    i.on('bs:lyr', (_, x) => f('lyr', x));
  },
  news: l => i.send('bs:news', l),
  tab: t => i.send('bs:tab', t),
  lyrics: on => i.send('bs:lyr', !!on),
  ear: on => i.send('bs:ear', !!on),
  ears: (d, id) => i.invoke('bs:ears', { do: String(d), id: String(id || '') }),
  back: () => i.send('bs:back'),
});
