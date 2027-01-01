// What the mod does inside the SoundCloud website: read its lists and its player, press its buttons. No key and no login of SoundCloud is touched.
// Everything here is text that runs in the website, which stays unseen behind the mod's own music page.
const HELP = `if(!window.__nbs){const P=HTMLMediaElement.prototype,play=P.play;P.play=function(){window.__nbm=this;return play.apply(this,arguments)};const q=(x,e=document)=>e&&e.querySelector(x),t=e=>e?(e.textContent||'').replace(/\\s+/g,' ').trim():'',own=e=>e?[...e.childNodes].filter(n=>n.nodeType==3).map(n=>n.data).join(' ').replace(/\\s+/g,' ').trim()||t(e):'',href=e=>{const h=e&&e.getAttribute('href')||'';return h[0]=='/'&&h[1]!='/'?h.split('?')[0]:''},
 img=e=>{for(const s of e?e.querySelectorAll('[style*="background-image"]'):[]){const m=/url\\("?([^")]+)/.exec(s.style.backgroundImage);if(m)return m[1]}return ''},
 clock=x=>{const m=/(-?)((?:\\d+:)?\\d{1,2}:\\d{2})\\s*$/.exec(x||'');return m?{left:!!m[1],s:m[2].split(':').reduce((a,b)=>a*60+ +b,0)}:null};
 window.__nbs={q,t,own,href,img,clock,n:0,on:(e,s)=>!!q(s+'.sc-button-selected',e),shut:b=>!!b&&b.classList.contains('sc-button-disabled'),plus:e=>!!q('.tierIndicator__goPlus',e),box:()=>q('.modal.showBackground:not(.invisible)')&&[...document.querySelectorAll('.modal__closeButton')].find(e=>e.offsetParent||e.getClientRects().length),
 num:e=>e.dataset.nbi=e.dataset.nbi||++window.__nbs.n,
 hit:async find=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),on=()=>!!find()?.classList.contains('sc-button-pause'),was=on(),stay=e=>e.preventDefault();if(!find())return false;if(__nbs.shut(find()))return 'locked';let shown=0;
  window.addEventListener('click',stay);try{for(let k=0;k<(shown?3:5);k++){for(const n of ['pointerover','mouseover','pointerdown','mousedown','pointerup','mouseup','click'])find()?.dispatchEvent(new (n[0]=='p'?PointerEvent:MouseEvent)(n,{bubbles:true,cancelable:true,view:window,button:0,detail:1}));for(let i=0;i<8;i++){await w(200);if(on()!=was)return true;const b=__nbs.box();if(b){shown++;b.click()}}}}finally{window.removeEventListener('click',stay)}return shown?'locked':false}}}const S=__nbs,{q,t}=S;`;
const run = body => `(()=>{${HELP}${body}})()`;
exports.PLAYER =
  run(`const s=navigator.mediaSession,m=s&&s.metadata,b=q('.playControls__play'),link=q('.playbackSoundBadge__titleLink'),title=m&&m.title||link&&link.getAttribute('title')||'',
 a=S.clock(t(q('.playbackTimeline__timePassed'))),d=S.clock(t(q('.playbackTimeline__duration'))),bar=q('.playControls'),pos=a?a.s+(S.beat&&S.beat.s==a.s&&b?.classList.contains('playing')?Math.min(1.2,(Date.now()-S.beat.at)/1000):0):0,has=(x,c)=>!!(q(x)&&q(x).classList.contains(c)),r=q('.repeatControl');
 if(bar&&S.bar!=bar){S.bar=bar;S.beat=null;new MutationObserver(()=>{const c=S.clock(t(q('.playbackTimeline__timePassed')));if(c&&c.s!=S.beat?.s)S.beat={s:c.s,at:Date.now()}}).observe(bar,{subtree:true,childList:true,characterData:true})}
 return{title,artist:m&&m.artist||q('.playbackSoundBadge__lightLink')?.getAttribute('title')||'',cover:m&&m.artwork&&m.artwork.length?m.artwork[m.artwork.length-1].src:S.img(q('.playbackSoundBadge')),
 paused:b?!b.classList.contains('playing'):s?.playbackState!='playing',href:S.href(link),pos,dur:d?d.left?pos+d.s:d.s:0,liked:has('.playbackSoundBadge .sc-button-like','sc-button-selected'),shuffle:has('.shuffleControl','m-shuffling'),
 repeat:r?r.classList.contains('m-one')?'one':r.classList.contains('m-all')?'all':'':'',user:q('.header__loginMenu')?false:q('.header')&&q('#content')?.firstElementChild?true:null}`);
// the songs, playlists and artists the website shows right now, in its order
exports.LIST =
  run(`const c=q('#content'),first=c&&c.firstElementChild,late=S.go&&performance.now()-S.go.at<2500;if(!c||S.go&&late&&(S.go.old===first||S.go.path!=location.pathname+location.search))return{loading:true,items:[]};
 const items=[];for(const e of c.querySelectorAll('.sound,.playableTile,.trackItem,.userItem,.userBadgeListItem')){if(e.parentElement.closest('.sound,.playableTile')||e.closest('.fullHero'))continue;
 let kind='track',a,by,info='',group='';
 if(e.classList.contains('userItem')){kind='artist';a=q('.userItem__title a',e);info=t(q('.sc-ministats-followers [aria-hidden]',e))}
 else if(e.classList.contains('userBadgeListItem')){kind='artist';a=q('.userBadgeListItem__heading',e);info=t(q('.sc-ministats-followers [aria-hidden]',e))}
 else if(e.classList.contains('trackItem')){a=q('.trackItem__trackTitle',e);by=q('.trackItem__username',e);info=t(q('.trackItem__playCount',e))}
 else if(e.classList.contains('playableTile')){a=q('.playableTile__mainHeading',e)||q('.playableTile__heading',e);by=q('.playableTile__usernameHeading',e);group=t(q('.mixedSelectionModule__titleText',e.closest('.mixedModularHome__item')))}
 else{a=q('.soundTitle__title',e);by=q('.soundTitle__username',e);info=[...e.querySelectorAll('.soundStats [title]')].map(x=>x.title).find(x=>/play/i.test(x))||''}
 const href=S.href(a)||S.href(q('a.playableTile__artworkLink,a.sound__coverArt',e));if(!a||!href)continue;if(kind=='track'&&/^\\/[^/]+\\/sets\\//.test(href))kind='list';else if(kind=='track'&&/^\\/[^/]+$/.test(href))kind='artist';
 S.num(e);const u=by&&(by.matches('a')?by:q('a',by));items.push({id:+e.dataset.nbi,kind,title:t(a),href,artist:by?t(u||by):'',by:S.href(u),cover:S.img(e),info,group,plus:S.plus(e),lock:kind=='track'&&S.shut(q('.playButton',e)),on:S.on(e,kind=='artist'?'.sc-button-follow':'.sc-button-like')});if(items.length>=300)break}
 const h=q('.fullHero',c),p=q('.profileHeader',c),top=h?{title:t(q('.soundTitle__title,h1,h2',h)),sub:S.own(q('.soundTitle__username a',h))||(location.pathname.includes('-stations:')?'Station':''),by:S.href(q('.soundTitle__username a',h)),cover:S.img(q('.fullHero__artwork',h)),info:t(q('.genericTrackCount__title',h)),play:!!q('.playButton',h),plus:S.plus(h),lock:S.shut(q('.playButton',h)),on:S.on(q('.listenEngagement',c),'.sc-button-like')}:p?{title:S.own(q('.profileHeaderInfo__userName',p)),sub:[...p.querySelectorAll('.profileHeaderInfo__additional')].filter(e=>!q('.creatorBadge',e)).map(t)[0]||'',cover:S.img(q('.profileHeaderInfo__avatar',p)),artist:true,on:S.on(c,'.userInfoBar__buttons .sc-button-follow')}:null;
 if(h&&/^\\/[^/]+\\/[^/]+$/.test(location.pathname)){top.song=true;top.stats=[...c.querySelectorAll('.listenEngagement__stats li')].map(e=>e.title).filter(Boolean);top.about=(q('.truncatedAudioInfo__content',c)?.innerText||'').trim().slice(0,1500);top.reposted=S.on(q('.listenEngagement',c),'.sc-button-repost');
 top.said=[...c.querySelectorAll('.commentItem')].slice(0,300).map(e=>({id:+S.num(e),who:t(q('.commentItem__usernameLink',e)),by:S.href(q('.commentItem__usernameLink',e)),at:t(q('.commentItem__timestampLink',e)),text:t(q('.commentItem__body',e)),when:t(q('time [aria-hidden]',e)),cover:S.img(e)}))}
 return{path:location.pathname+location.search,top,items,loading:!items.length&&!!S.go&&performance.now()-S.go.at<7000}`);
// addresses inside SoundCloud the page may ask for
exports.path = p => (typeof p == 'string' && p.length < 400 && /^\/(?!\/)[\w\-.~%/?=&+:]*$/.test(p) ? p : null);
// moves inside the website without loading it anew, so the song plays on
exports.go = p =>
  run(
    `const c=q('#content'),path=${JSON.stringify(p)};if(!c)return false;if(location.pathname+location.search==path){S.go=null;return true}S.go={at:performance.now(),old:c.firstElementChild,path};const a=document.createElement('a');a.href=path;(q('#app')||document.body).append(a);a.click();a.remove();return true`,
  );
// down in steps, because a cover is loaded only when its song has been in view
exports.more = run(
  `if(S.down)return false;S.down=true;return(async()=>{const w=ms=>new Promise(r=>setTimeout(r,ms)),end=document.documentElement.scrollHeight;for(let y=Math.max(0,scrollY-600);y<end;y+=900){scrollTo(0,y);await w(120)}scrollTo(0,end);S.down=false;return true})()`,
);
// SoundCloud asks about cookies once, and plays nothing for a new guest until that is answered and the page was loaded anew.
// The answer is no to all of them, unless the player was faster; true when it was given just now, by either
exports.refuse = run(
  `return new Promise(done=>{const said=()=>document.cookie.includes('OptanonAlertBoxClosed');if(said())return done(false);let n=0;const i=setInterval(()=>{if(said()){clearInterval(i);setTimeout(()=>done(true),500);return}const b=q('#onetrust-reject-all-handler');if(b&&b.offsetParent)b.click();if(++n>120){clearInterval(i);done(false)}},500)})`,
);
// a play button is a link without an address: until the website's code behind it has woken up, a click is lost and even loads the page anew.
// A song the website keeps shut (SoundCloud Go+ without a subscription, or not offered in this country) has a grey button, or answers with a window over the whole page:
// the grey one is left alone, the window is closed again (a guest gets it once before any song, so the click is tried again), and the answer is 'locked'.
// S.hit stops that, tells the whole way of a mouse and clicks until the button has changed
exports.play = id => run(`const e=q('[data-nbi="${id | 0}"]'),b=()=>e&&q('.playButton',e);return S.hit(b)`);
exports.playTop = run(`return S.hit(()=>q('#content .fullHero .playButton'))`);
const KEYS = {
  next: '.playControls__next',
  prev: '.playControls__prev',
  play: '.playControls__play',
  like: '.playbackSoundBadge .sc-button-like',
  shuffle: '.shuffleControl',
  repeat: '.repeatControl',
};
exports.press = n => (Object.hasOwn(KEYS, n) ? run(`const b=q('${KEYS[n]}');if(!b)return false;b.click();return true`) : null);
exports.seek = k =>
  run(
    `const w=q('.playbackTimeline__progressWrapper');if(!w)return false;const r=w.getBoundingClientRect(),o={bubbles:true,cancelable:true,view:window,button:0,clientX:r.left+r.width*${Math.min(1, Math.max(0, +k || 0))},clientY:r.top+r.height/2};for(const [e,n] of [[w,'mousedown'],[document,'mousemove'],[document,'mouseup']])e.dispatchEvent(new MouseEvent(n,{...o,buttons:n=='mouseup'?0:1}));return true`,
  );
// the buttons of one song, playlist or artist: id from the list, 0 is the one the page is about. Some are in the "More" menu only.
const ACTS = {
  like: '.sc-button-like',
  repost: '.sc-button-repost',
  follow: '.sc-button-follow',
  queue: '.addToNextUp',
  playlist: '.sc-button-addtoset',
  station: '.sc-button-startstation',
};
exports.act = (id, what) =>
  Object.hasOwn(ACTS, what)
    ? run(`return(async()=>{const id=${id | 0},sel='${ACTS[what]}',w=ms=>new Promise(r=>setTimeout(r,ms)),e=id?q('[data-nbi="'+id+'"]'):q('.listenEngagement')||q('.userInfoBar__buttons');if(!e)return false;
 for(const n of ['mouseover','mouseenter','mousemove'])e.dispatchEvent(new MouseEvent(n,{bubbles:n!='mouseenter',view:window}));await w(60);let b=q(sel,e),more=null;
 if(!b){more=q('.sc-button-more',e);if(!more)return false;more.click();for(let i=0;i<12&&!(b=q('.moreActions '+sel));i++)await w(60)}
 const was=location.href;if(!b){more.click();return false}b.click();
 if('${what}'=='repost'){await w(250);const d=document.getElementById(b.getAttribute('aria-owns')||'-');[...d?.querySelectorAll('button')||[]].find(x=>/^(remove )?repost$|^unrepost$/i.test(t(x)))?.click()}
 if('${what}'=='station'){for(let i=0;i<40&&location.href==was;i++)await w(80);return location.href==was?false:{path:location.pathname}}
 return true})()`)
    : null;
// a comment's time plays the song from there
exports.said = id =>
  run(`const b=q('[data-nbi="${id | 0}"] .commentItem__timestampLink');if(!b)return false;b.click();return true`);
// "Next up": the website draws only the songs in view, so its panel is made tall
const PANEL = `const p=q('.queue'),k=q('.playbackSoundBadge__showQueue')||q('.playbackSoundBadge__queueCircle'),R=document.documentElement;`;
exports.QUEUE =
  run(`${PANEL}if(!p)return{path:'queue',top:null,items:[]};if(!q('#nbq')){const s=document.createElement('style');s.id='nbq';s.textContent='.nbq .queue{height:1380px!important;max-height:none!important}.nbq .queue__scrollable{height:1300px!important;max-height:none!important}';document.head.append(s)}
 if(!R.classList.contains('nbq')){R.classList.add('nbq');k?.click();window.dispatchEvent(new Event('resize'));return{loading:true,items:[]}}
 return{path:'queue',top:null,items:[...p.querySelectorAll('.queueItemView')].map(e=>({y:+(/, *(-?[\\d.]+)px/.exec(e.parentElement.style.transform)||[])[1]||0,id:+S.num(e),kind:'track',title:t(q('.queueItemView__title',e)),href:S.href(q('.queueItemView__title a',e)),artist:t(q('.queueItemView__username',e)),by:S.href(q('.queueItemView__username',e)),cover:S.img(e),info:t(q('.queueItemView__duration',e)),group:'',on:S.on(e,'.sc-button-like'),now:e.classList.contains('m-active')})).sort((a,b)=>a.y-b.y)}`);
exports.queueOff = run(
  `${PANEL}if(!R.classList.contains('nbq'))return true;R.classList.remove('nbq');q('.queue__hide')?.click();return true`,
);
const QUEUE = { play: '.queueItemView__playButton .sc-button-play', remove: '.removeFromNextUp' };
exports.queue = (id, what) =>
  what == 'clear'
    ? run(`const b=q('.queue__clear');if(!b)return false;b.click();return true`)
    : Object.hasOwn(QUEUE, what)
      ? run(`const b=q('[data-nbi="${id | 0}"] ${QUEUE[what]}');if(!b)return false;b.click();return true`)
      : null;
exports.login = run(`const b=q('.loginButton');if(!b)return false;b.click();return true`);
// "Listen along" (listen.cjs): the last seconds of the song that plays, as 16000 samples per second, with their place in the song. They stay in the page's memory and are
// overwritten all the time. A protected song gives no sound here, and none is asked for.
exports.listen = seconds => `(()=>{const m=window.__nbm;let E=window.__nbe;if(!m||m.paused)return null;
 if(!E||E.m!==m||E.src!=m.currentSrc){if(E)E.end();E=window.__nbe=null;let st;try{if(m.mediaKeys)return null;st=m.captureStream()}catch{return null}if(!st.getAudioTracks().length)return null;
  const R=16000,x=new AudioContext({sampleRate:R}),a=x.createMediaStreamSource(st),p=x.createScriptProcessor(4096,1,1);
  E=window.__nbe={m,src:m.currentSrc,ring:new Float32Array(R*30),n:0,t:-9,at:[],end(){p.onaudioprocess=null;a.disconnect();p.disconnect();x.close()}};
  p.onaudioprocess=e=>{if(m.paused||m.seeking)return;const t=m.currentTime,b=e.inputBuffer.getChannelData(0);if(Math.abs(t-E.t-b.length/R)>.5){E.n=0;E.at=[]}E.t=t;
   for(let i=0;i<b.length;i++)E.ring[(E.n+i)%E.ring.length]=b[i];E.n+=b.length;E.at.push(t-E.n/R);if(E.at.length>45)E.at.shift()};
  a.connect(p);p.connect(x.destination);x.resume();return null}
 const R=16000,n=Math.min(E.n,${+seconds}*R);if(n<R*6)return null;const o=new Int16Array(n);let big=0,sum=0;
 for(let i=0;i<n;i++){const v=Math.abs(E.ring[(E.n-n+i)%E.ring.length]);if(v>big)big=v;sum+=v*v}
 if(big<.001)return{from:0,to:0,loud:0,sound:''};for(let i=0;i<n;i++)o[i]=E.ring[(E.n-n+i)%E.ring.length]/big*32000;
 const u=new Uint8Array(o.buffer);let s='';for(let i=0;i<u.length;i+=32768)s+=String.fromCharCode(...u.subarray(i,i+32768));
 const off=[...E.at].sort((a,b)=>a-b)[E.at.length>>1],to=off+E.n/R;return{from:to-n/R,to,loud:Math.sqrt(sum/n)/big,sound:btoa(s)}})()`;
exports.deaf = `(()=>{const E=window.__nbe;window.__nbe=null;if(E)E.end()})()`;
// The player loads 15 to 30 seconds ahead. Those pieces are remembered as they come in (the last eight, in the page's memory only), so that words nobody has times for
// can be found before they are sung. A protected song comes in locked pieces: they are not kept and not touched.
exports.early = `(()=>{if(window.__nbq||!window.MediaSource)return;const Q=window.__nbq={urls:new WeakMap(),of:new WeakMap(),list:[]},
 make=URL.createObjectURL,add=MediaSource.prototype.addSourceBuffer,put=SourceBuffer.prototype.appendBuffer;
 URL.createObjectURL=function(o){const u=make.apply(this,arguments);if(o instanceof MediaSource)Q.urls.set(o,u);return u};
 MediaSource.prototype.addSourceBuffer=function(type){const b=add.apply(this,arguments);if(/^audio\\/mp4/.test(type)){const e={ms:this,head:null,rate:0,segs:[]};Q.of.set(b,e);Q.list.push(e);if(Q.list.length>3)Q.list.shift()}return b};
 const find=(u,name,from=0)=>{const c=[...name].map(x=>x.charCodeAt(0));for(let i=from;i+4<u.length;i++)if(u[i]==c[0]&&u[i+1]==c[1]&&u[i+2]==c[2]&&u[i+3]==c[3])return i;return -1};
 SourceBuffer.prototype.appendBuffer=function(data){try{const e=Q.of.get(this);
  if(e){const u=new Uint8Array(data.buffer?data.buffer.slice(data.byteOffset,data.byteOffset+data.byteLength):data.slice(0)),v=new DataView(u.buffer),top=u.subarray(0,4000);
  if(find(top,'moov')>=0){const i=find(u,'mdhd');e.head=i<0||find(u,'enca')>=0||find(u,'sinf')>=0?null:u;e.rate=i<0?0:v.getUint32(i+(u[i+4]?24:16))}
  const t=find(top,'tfdt');if(t>=0&&e.head&&e.rate){const at=(u[t+4]?v.getUint32(t+8)*4294967296+v.getUint32(t+12):v.getUint32(t+8))/e.rate+this.timestampOffset;e.segs=e.segs.filter(x=>Math.abs(x.at-at)>.5);e.segs.push({at,u,own:e.head===u,x:null});if(e.segs.length>8)e.segs.shift()}
  else if(t<0&&find(top,'moov')<0&&e.segs.length){const l=e.segs.at(-1),a=new Uint8Array(l.u.length+u.length);a.set(l.u);a.set(u,l.u.length);l.u=a;l.x=null;l.full=true}}}catch{} // the sound comes after its head
  return put.apply(this,arguments)}})()`;
// what is loaded from that second on, at most `most` seconds of it. dur: the song that is meant, so that the sound of the one before is never taken for it
exports.ahead = (from, most, dur) => `(async()=>{const m=window.__nbm,Q=window.__nbq,R=16000;if(!m||!Q||m.mediaKeys||Math.abs(m.duration-${+dur})>2.5)return null;
 const e=Q.list.find(e=>Q.urls.get(e.ms)==m.currentSrc);if(!e||!e.head)return null;const l=e.segs.filter(x=>x.full||x.u.length>20000).sort((a,b)=>a.at-b.at);
 for(const x of l)if(!x.x){const h=x.own?[]:e.head,all=new Uint8Array(h.length+x.u.length);all.set(h);all.set(x.u,h.length);
  const d=await new OfflineAudioContext(1,1,R).decodeAudioData(all.buffer),a=d.getChannelData(0),b=d.numberOfChannels>1?d.getChannelData(1):a;x.x=Float32Array.from(a,(v,i)=>(v+b[i])/2)}
 const end=x=>x.at+x.x.length/R;let i=l.findIndex(x=>end(x)>${+from}+.5);if(i<0)return null;const a=Math.max(l[i].at,${+from});let z=end(l[i]);const use=[l[i]];while(l[++i]&&Math.abs(l[i].at-z)<.3){use.push(l[i]);z=end(l[i])}
 const more=z>a+${+most};z=Math.min(z,a+${+most});const n=Math.floor((z-a)*R),o=new Float32Array(n);for(const x of use){const d=Math.round((x.at-a)*R);for(let k=Math.max(0,-d);k<x.x.length&&k+d<n;k++)o[k+d]=x.x[k]}
 let big=0,sum=0;for(const v of o){const w=Math.abs(v);if(w>big)big=w;sum+=w*w}const c=new Int16Array(n);if(big>.001)for(let k=0;k<n;k++)c[k]=o[k]/big*32000;
 const u=new Uint8Array(c.buffer);let s='';for(let k=0;k<u.length;k+=32768)s+=String.fromCharCode(...u.subarray(k,k+32768));return{early:true,more,from:a,to:a+n/R,loud:big>.001?Math.sqrt(sum/n)/big:0,pcm:btoa(s)}})()`;
