// The only door between the game's page and the desktop side of the mod.
const { contextBridge, ipcRenderer: i } = require('electron');
if (location.href.startsWith('app://game/'))
  contextBridge.exposeInMainWorld('nbmod', {
    place: r => i.send('nb:place', r && { x: +r.x, y: +r.y, width: +r.width, height: +r.height }),
    nav: n => i.send('nb:nav', String(n)),
    sc: m => i.invoke('nb:sc', m),
    lyr: (title, artist, dur) => i.invoke('nb:lyr', String(title), String(artist), +dur),
    ear: on => i.send('nb:ear', !!on),
    ears: (d, id) => i.invoke('nb:ears', { do: String(d), id: String(id || '') }),
    onWords: f => {
      i.on('nb:words', (_, x) => f(x));
    },
    vol: k => i.send('nb:vol', +k),
    mp: m => i.invoke('nb:mp', m),
    onMp: f => {
      i.on('nb:mp', (_, x) => f(x));
    },
    sp: m => i.invoke('nb:sp', m),
    onSpotify: f => {
      i.on('nb:spotify', (_, x) => f(x));
    },
    code: x => i.invoke('nb:code', x),
    up: d => i.invoke('nb:up', String(d)),
    onUp: f => {
      i.on('nb:up', (_, x) => f(x));
    },
    onState: f => {
      i.on('nb:state', (_, x) => f(x));
    },
    onClose: f => {
      i.on('nb:close', () => f());
    },
  });
