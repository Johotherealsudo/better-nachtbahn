# Help for Better Nachtbahn and Better Nachtbahn Lite

## Which one do I need?

There are two mods. The names changed on 31 December, so here is what is what:

**Better Nachtbahn** (called *Plus* before) is the big mod. It has an installer, and you start the game as always. It brings SoundCloud and Spotify, riding with friends, and everything about speed, camera, light, skies and outfits.

**Better Nachtbahn Lite** (called *Better Nachtbahn* before) is the small mod. It is one ZIP for the game's own mod menu. Speed, cameras, light, skies, outfits and computer riders are in it. Music and friends are not.

**Not sure?** You want music or friends: take the big one. You want no installer: take Lite.

## Install Better Nachtbahn (big)
1. Close the game.
2. Press the Windows key, type `powershell` and press Enter.
3. Paste this line and press Enter:
```
irm https://raw.githubusercontent.com/Johotherealsudo/better-nachtbahn/main/install.ps1 | iex
```
4. Wait for the green "Done". Start NACHTBAHN as always.

## Install Better Nachtbahn Lite
1. Download the file `better-nachtbahn-lite-...zip` here: <https://github.com/Johotherealsudo/better-nachtbahn-lite/releases/latest>. Do not unpack it.
2. In the game open **Settings, Mods, Your mods** and drop the ZIP on the page.
3. Switch the mod on and click **Start modded**.
4. Press **G** for all its settings.

## FAQ

### Do I need both?

No, one is enough. You only need both if you want music and friends together with ZIP mods in the modded game.

### How do I use both together?

Install both as described above and click **Start modded**. Then choose **Music, friends, lyrics** in the menu, or press F8.

### What is the difference between a normal start and Start modded?

A normal start shows the big mod. Start modded shows your ZIP mods, so also Lite. That is how the game works.

### Do I need to buy the game?

Yes, you need your own copy of NACHTBAHN 1.8.1. Both mods are free.

### Do my scores count?

In the modded game they do not. That is a rule of the game for all mods with code.

### How do I update?

Big mod: Settings, Game, Better Nachtbahn, **Update the mod**. Lite: download the new ZIP and drop it on Settings, Mods, Your mods again.

### How do I remove it?

Big mod: Windows start menu, **Uninstall Better Nachtbahn**. Your scores and settings stay. Lite: Settings, Mods, Your mods, **Remove**.

### How do I ride with friends?

All of you need the big mod in the same version. Click **Multiplayer**, one of you hosts and sends the invite code to the others. Only send the code to people you trust, never post it in a public channel.

### Can I share my settings?

Yes, with a preset code. Big mod: Settings, Graphics, **Copy my preset**. Lite: press G, tab **Codes**. The codes work in both mods.

### Does it work on Linux?

There is a hobby version without support: <https://github.com/Johotherealsudo/better-nachtbahn-linux>

## Common problems, solved

### The installer does not find my game

Your game is in a folder the installer does not know. Run the install line again. When it asks, just start the game: the installer sees where it is. Then close the game and it goes on by itself.
You can also name the folder. Paste this line first, with your own folder, then the install line in the same window:
```
$env:NACHTBAHN_PATH = "D:\Games\NACHTBAHN"
```

### "Not taken in" or "The file name .gitattributes is not allowed"

You took the wrong ZIP. "Source code (zip)" is not a mod. Take `better-nachtbahn-lite-...zip`. The big mod has no ZIP, only the install line.

### "irm is not recognized"

You are in the old command prompt. Open **PowerShell** and paste the line there.

### "This version of NACHTBAHN is not supported"

Update the game to 1.8.1 first, then install the mod again.

### The mod is gone after a game update

That is normal. Run the install line again.

### I clicked Start modded and the big mod is gone

The modded game only shows ZIP mods. Start the game normally, or put Lite in as well.

### Everything is too strong or doubled in the modded game

The old Better Nachtbahn is still there next to Lite. Remove the old one under Settings, Mods, Your mods.

### Low FPS

Choose the preset **Smooth** in the big mod. In Lite set **Real light** to Original and **More trees** to 100 %.

### My friend cannot join

Check that you all have the same version and start the game the same way. Mobile data and some school or office networks block it.

**Still stuck?** Open an [issue](https://github.com/Johotherealsudo/better-nachtbahn/issues) and write which mod you use, what you did and the exact message. A screenshot helps a lot.
