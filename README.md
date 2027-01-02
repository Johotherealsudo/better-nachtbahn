# Better Nachtbahn

An unofficial mod for [NACHTBAHN](https://motatodev.itch.io/nachtbahn) by MotatoDev, made for version 1.8.1 on Windows. It makes speed feel fast, brings SoundCloud and Spotify onto the phone on your handlebar and lets you ride online with up to 3 friends.

**New names since 31 December 2026:** this mod was called Better Nachtbahn Plus. The small mod that had the name Better Nachtbahn before is now [Better Nachtbahn Lite](https://github.com/Johotherealsudo/better-nachtbahn-lite).

This is the big version with an installer. It also brings music into the game's own window for mods, so ZIP mods by others and your songs run in the same ride. If you want no installer, take the small one: [Better Nachtbahn Lite](https://github.com/Johotherealsudo/better-nachtbahn-lite).

![Riding with a song on the phone](docs/ride.jpg)

## Install

You need the game itself, from [its own page](https://motatodev.itch.io/nachtbahn). Since 1.7.0 it has a price there; who had it before keeps it. The mod is free and does not replace the game.

Install NACHTBAHN or unpack its ZIP (right click, **Extract All**), close the game, open PowerShell and paste:

```powershell
irm https://raw.githubusercontent.com/Johotherealsudo/better-nachtbahn/main/install.ps1 | iex
```

Then start NACHTBAHN as always. The mod is in it.

**Something does not work, or not sure which mod you need?** See [HELP.md](HELP.md).

**Do not drop a ZIP of this page on Settings, Mods.** The game answers with "Not taken in" and "The file name .gitattributes is not allowed", because "Source code (zip)" is only the source of this mod. This mod comes in with the command above. The ZIP for the game's mod page is the small mod: [Better Nachtbahn Lite](https://github.com/Johotherealsudo/better-nachtbahn-lite/releases/latest).

## Uninstall

One click: Start menu, **Uninstall Better Nachtbahn**. It is also in the Windows list of installed apps. The game is then the original again, byte for byte. Your scores and settings stay, the SoundCloud login is deleted.

## What you get

- **Multiplayer** (main and pause menu): up to 4 riders on one road, in the same traffic. See below.
- **Computer riders**: nobody online? Ride and race against up to three of them, in four levels from Easy to Insane, without any network. Or lean back and watch one, from four cameras.
- **Speed feel** (Settings, Game, Riding): wider view, more blur, louder wind and trembling at high speed, from 0 to 150 %. The bike itself is no faster.
- **Speed feel, advanced**: one slider for every effect, and the speeds where they start and are full.
- **Ride cam** (Settings, Game, or **F7** while riding): a small wide camera on the tank. The bike leans deep in the picture and the camera goes with it, cars and trees smear, the lens bends and the engine shakes. Every part has its own slider. The bike rides as before.
- **Colour looks** (Settings, Game, Colour): seven more, from Grey day and Golden hour to Old film and Black and white.
- **Mod preset** (Settings, Graphics): one choice sets the whole picture: camera, field of view, motion blur, colours, light, plants, sky, speed feel and ride cam. Better Nachtbahn, Original game, Smooth, Realistic, Action camera, Body camera, Phone video, Cinema film, Ride cam and Full speed. Your own mix is kept as My own. **Copy my preset** turns yours into a short text for a friend, **Use a copied preset** takes one.
- **Watch replay** (pause menu, free ride): the last two minutes again from seven cameras, first person included, with slow motion at close passes and crashes. The sound comes from where the camera is and slows down with the film. Space pauses, the arrows wind and set the speed, Tab or 1 to 7 changes the camera, H hides the bar, Esc goes back to your ride. With a controller: A, B, LB, RB and the left stick. Not in multiplayer and Time Trial.
- **Riders from outside**: in the replay, in multiplayer and next to computer riders you see a real body in riding position on a clean, glossy bike. Wheelies (left Ctrl) are seen from outside too, also by friends with 4.10.0 or newer.
- **Camera look** (Settings, Graphics): the ride looks as if it was filmed with an action camera, a body camera, a film camera or a phone. Each has its own lens, light, colours, noise and movement, and turns itself up at night. It works in replays too. Off is the clear picture.
- **Real light** (Settings, Graphics): the low sun throws long shadows, mirrors itself in the asphalt and shines on bike and gloves, the road mirrors sky, trees and cars, colours are stronger, corners and the ground under cars get soft shade, light streams past the trees, and strong light glows as in a real lens. Original, Real or Extreme. It needs the preset High or Ultra and costs some frames per second.
- **Lyrics on the road** (Settings, Audio): with a live preview beside the settings. The words of your song stand over the road as glowing 3D letters, in time with the music. When a line is over its letters burst and you ride through them. Thirteen looks from Gothic and Chrome to Fire, Rainbow and Handwriting, four movements, three places and a size. Every style takes your own colour (thirteen, or the one of the cover), a colour for the newest word, one of six fonts, capitals or not, a brightness and a distance. Many songs have a time for every single word, for the others the words inside a line are estimated; the timing you set is kept for each song. In the modded game the words show with Better Nachtbahn Lite 3.4 (F8, Lyrics). Off at first, because it asks the free service [LRCLIB](https://lrclib.net) for the words and sends it the title, artist and length of each song. Not every song has words there, and **Lyrics timing** moves them if they are a little off. Songs in the free [AMLL database](https://github.com/amll-dev/amll-ttml-db), which people timed by hand word for word, are used as a second source. When neither has the song, [lrcmux.dev](https://lrcmux.dev) is asked with the same title, artist and length; it looks at Deezer, KuGou and YouTube Music.
- **Lyrics for remixes, sped up and slowed songs**: the mod takes the words of the original and fits them to the speed of your version. With **Listen along** (off at first) a speech model on your PC hears the song from SoundCloud or the Spotify app, and nothing else, and finds out when the words are sung. Words that stand online without times are laid on the song the same way: the first lines come after a few seconds, and the next time they fit better. Songs that have no words online at all are written down by the two bigger models (not every word is right). **On SoundCloud** they come while the song plays for the first time, because the player has the next seconds ready and the model hears them ahead. With Spotify play such a song once to the end, the next time its words are there. The sound is not kept and never leaves your PC.
- **Lyrics text** (F8, Lyrics text): the words are missing or wrong? Open the song on Genius in your browser with one click, copy its lyrics and paste them. The speech model finds out when each word is sung, already while the song plays for the first time. Your text stays on your PC.
- **Lyrics models** (F8, Lyrics models): four to pick from. **Light** (59 MB, weak PCs, rough times), **Normal** (95 MB, most PCs), **Strong** (267 MB, a good processor) and **Max** (596 MB, a good graphics card). Each is loaded once from huggingface.co and jsdelivr.net, when you pick it, and can be deleted there again. They are made from [Whisper](https://github.com/openai/whisper) by OpenAI.
- **Foliage** (Settings, Graphics): more trees, bushes and grass beside the road, in three steps up to Jungle.
- **Clothing** (Settings, Game, Clothing): six ready outfits, or your own mix: hoodie or leather, five patterns, any colour for jacket, gloves and trousers. A preview shows it beside the settings. Friends in multiplayer see the colours of your outfit, computer riders wear outfits too.
- **Dusk sky and Night sky** (Settings, Game, Colour): eight skies from Golden hour to Milky Way, or your own 360° panorama. Light, haze and reflections follow the sky. It can be turned and made brighter or darker. By night every sky is dimmed to the dark. A preview beside the settings shows every sky as you choose.
- **Music** in the main and pause menu, or F8 while riding, opens the mod's own SoundCloud page: search with filters, Discover, Charts, your feed, likes, playlists, albums, stations, follows and history, with mouse, keyboard or controller. Songs have their own page with comments and related songs, artists have theirs with all their music. Like, repost, follow, Next up, stations and copying a link work right there; adding to a playlist and writing a comment open SoundCloud's own page. Songs play only when you are signed in; you sign in on SoundCloud's own page.
- **Spotify** (Music, Spotify): your own Spotify app plays on this PC, the phone shows its cover, title and artist, and the song buttons work. You pick songs in the Spotify app or on your real phone, with this PC as the device. Search, playlists, likes and the volume stay in Spotify. The mod needs no Spotify login.
- **The phone** shows the song while you ride, in the look you choose under Music, Phone display: cover, full cover, a turning record, big text, the lyrics, map and song, or only the map. **Lyrics** lights up every word as it is sung, on the phone and on the tablet, with or without the lyrics on the road; what is in colour, font, text size, left or middle, and the other lines are your choice. While it is chosen, title, artist and length of your song go to lrclib.net and lrcmux.dev. Nine colours, one of them taken from the cover, and four backgrounds. Without a song it shows the map.
- **Hokkaido** (Ride, Free Ride): a mountain road through deep snow, 6.3 km, with light snow, heavy snow or a clear sky. The land beside the road is made from a 3D scan: [Hokkaido snowfield, mountain road and forest](https://sketchfab.com/3d-models/hokkaido-snowfield-mountain-road-and-forest-f0052c62e2b24622a5175ffa648aae89) by Metazeon, [CC BY 4.0](http://creativecommons.org/licenses/by/4.0/), changed.
- **Traffic and weather on The Island and Hokkaido**: choose them in Free Ride as for the motorway. Cars also come towards you there, so look before you overtake. Not with friends.
- **Tablet** (Settings, Game, or F8, Phone display): a tablet takes the place of the phone. Map, song, friends and web page get a bigger screen, on every bike.
- **Browser on the phone** (F8, Browser): open YouTube or any other web page, and it runs on the phone at your handlebar while you ride, with sound. **F9** switches between the page and the map. Ads stay as the page shows them, signing in to Google may be refused, and films with copy protection do not play.
- **Song buttons**: next, previous and pause on the controller (RB, LB and Y at first) and on the keyboard (N, B and V). Change them in Settings, Controls. With the manual gearbox RB and LB change gear and the cross skips songs.
- **Volume**: SoundCloud follows Master volume and Mute, and has its own slider in Settings, Audio.
- **Ad blocker** for the SoundCloud page.

## In the game itself since 1.7.0

Three things of the mod are gone, because the game has them now: the volume of rain and wet tyres (Settings, Audio, Weather), hiding the speed (Settings, Game, **Speedo blur**, also with the ride cam) and your own picture on hoodie and gloves (Settings, **Mods**; choose the outfit **Original** to see it). Your choice for the speed and your weather volume move over.

## Together with mods from ZIPs

**Settings, Mods, Start modded** opens the game's own window for mods. This mod works together with it:

1. Put the ZIP of [Better Nachtbahn Lite](https://github.com/Johotherealsudo/better-nachtbahn-lite) 3.2 or newer into the mods, next to any others you like. It brings the speed feel, skies, outfits and computer riders into that window, and the song onto the phone.
2. Press **Start modded**. **Music, friends, lyrics** in the menu, or **F8**, opens a page over the game for them. Another key can be set in the mod menu (G) under Better Nachtbahn Lite. F8 again goes back to the ride. The Spotify app shows up by itself.
3. **K** is the next song, **J** the one before, **I** pauses. On the controller: the cross and Y. Keys and the look of the phone are in the mod menu (G).

**Friends** in this window: one hosts and sends the invite code, up to three others join. All of you need Better Nachtbahn and Better Nachtbahn Lite, and all press **Start modded**. You see each other on the road with your names, everybody has their own traffic, and **X** brings you to a friend. Shared traffic, races against friends and slipstream are only in the normal window.

The game keeps the internet away from its window for mods, and that stays so. Music and friends run in a program of their own beside it. ZIP mods can see the song, the names and places of friends, and press next, previous and pause. They never see the invite code or your login.

## Computer riders

Open **Multiplayer** and click **Ride with them**, **Race them** or **Watch them race**. The ride starts at once, from the menu, the pause or a time trial. They ride through the same traffic as you, overtake, split lanes and lean into the bends.

- **Level**: Easy, Normal, Hard or Insane. Insane goes up to about 290 km/h and brakes and swerves late.
- **Watch** puts you beside a computer rider. **Tab** changes the camera: behind, low beside, from the front, from the saddle. **Ride yourself again** gives you your bike back.
- They also fill the free seats when friends join. A friend who comes later gets the seat of a computer rider.

## Multiplayer

![At the start line](docs/race.jpg)

One of you clicks **Multiplayer**, **Host a ride** and sends the invite code to the others. You click **Start riding**, they enter the code and click **Join**, and everyone lands on the road next to the others. Everyone needs this mod in the same version.

- The names float over the other bikes, and the phone shows how far away everyone is. **Ride to** brings you to a friend.
- **Race**: the host picks 3, 5, 10 or 20 km. Everybody is put on one line, then comes the countdown.
- **Slipstream**: close behind a friend you go faster.
- **G** or a press on the left stick is the horn, **1** to **4** or cross down greets the others.
- You ride through each other, there are no collisions between players. Everyone chooses dusk or night alone.

There is no game server. The host's PC runs the ride and the others connect straight to it, in most home networks without any router settings. Some networks, such as mobile data or offices, do not allow that. When the host leaves, the ride ends.

**Privacy:** play with people you trust, because players can find out each other's IP address. To meet, the PCs use two public WebTorrent trackers and the STUN servers of Cloudflare and Google. Those see your IP address. What the PCs tell each other there is encrypted with the invite code, which the servers never get. Nothing is sent while you do not host or join. While you host, the mod asks your router (UPnP) to open a UDP port to your PC for each friend, because some networks cannot connect without it. The ports are shut when the ride ends, and after two hours by the router itself.

![Ride cam](docs/ridecam.jpg)

![Golden hour](docs/sky.jpg)

![Milky Way by night](docs/night.jpg)

![Phone display](docs/phone.jpg)

![Speed feel settings](docs/settings.jpg)

## Good to know

- **Update the mod**: Settings, Game, Better Nachtbahn. If there is a newer version, the button is in the main menu too. The game closes, the installer runs, and the game opens again. The mod looks once per start, unless **Look for updates** is off.
- After a game update the mod is gone. Run the install command again. If the mod does not fit the new version yet, the game says so and starts without it. That window has a button that installs a version that fits as soon as there is one.
- The game from the ZIP: the installer finds it in Downloads, Desktop and Documents. Put the folder where it should stay before you install the mod, because the uninstaller remembers the place. The game's own update (Settings, Game, Check for updates) works with the mod.
- The game somewhere else? Run the install command and start the game when it asks for it, so it sees the folder. Or name it: `$env:NACHTBAHN_PATH = 'D:\Games\NACHTBAHN'`, then the install command.
- Look at [install.ps1](install.ps1) before you run it, as with every script from the internet.

## How it works

The installer puts the folder `mod` into the game as `resources\app`, renames the game's `app.asar` to `game.asar` and flips three of [Electron's switches](https://www.electronjs.org/docs/latest/tutorial/fuses) in `NACHTBAHN.exe`: load that folder, allow it, and encrypt cookies. The content of the game's package is never changed. The mod changes the code in memory while the game starts, see [patches.cjs](mod/patches.cjs). The skies are painted by a shader, see [sky.js](mod/sky.js). Multiplayer is WebRTC, see [mp.js](mod/mp.js) and [signal.cjs](mod/signal.cjs). This repository holds no game files.

SoundCloud's website runs in its own sandbox, unseen behind the music page. The mod reads its lists and what is playing, presses its buttons and scales its volume, see [site.cjs](mod/site.cjs). It uses no key and no login of its own and never sees your password. For Spotify the mod asks Windows what is playing, through the same media controls as on the lock screen, see [spotify.ps1](mod/spotify.ps1). It never talks to Spotify's servers. When SoundCloud changes its website a list may stay empty until the mod is updated; **SoundCloud website** on the page always opens the original.

The game's window for mods has no internet, and the mod leaves every lock of it as it is. The music there runs in a second program beside it, see [beside.cjs](mod/beside.cjs). The two talk over a pipe on your PC. A mod can read title, artist, time and cover of the song and press next, previous and pause, nothing else, see [door.cjs](mod/door.cjs) and [song.cjs](mod/song.cjs).

On the first visit the mod answers SoundCloud's cookie question with Reject all, because nothing plays before it is answered.

The browser on the phone is a window of its own without any door to the game or your PC: no downloads, no camera, no microphone. Its cookies are kept apart from SoundCloud's, and one button deletes them. See [browse.cjs](mod/browse.cjs).

The ad blocker is a few lines of code, see [ads.cjs](mod/ads.cjs), and a list of addresses, see [ads.txt](mod/ads.txt). Every file of the mod is readable text, nothing is compiled.

Work on it: `bun test`. `bun adblock.ts --fetch` renews the ad list. To try it, run `install.ps1` from your copy.

## Licence

The mod's own code is [MIT](LICENSE). Parts by others are listed in [THIRD-PARTY.md](THIRD-PARTY.md). NACHTBAHN belongs to MotatoDev, SoundCloud to SoundCloud and Spotify to Spotify. None of them has anything to do with this mod.
