# HypeHost

**The sound board for game nights & game shows.**

HypeHost is a touch-friendly sound board for hosting live game shows. It runs in a web browser on a laptop or iPad and has:

- **Game boards**: big, color-coded pads grouped by the moment in the game you'll need them. The first board is **Survey Showdown**, a Feud-style survey game.
- **A real mixer**: Music, SFX, Crowd and Timer channels, each with a fader, mute, solo and level meter, plus a Master fader.
- **Auto-ducking**: background music dips while sound effects and crowd reactions play.
- **Multi-channel outputs and a patch matrix**: send each channel to its own outputs on an audio interface (Behringer X32 USB, Focusrite Scarlett 4i4, …) so each gets its own fader on your desk.
- **Your own sounds**: drag any audio file onto a pad (or use *Edit*). Files are saved in this browser only and never uploaded.
- **Keyboard shortcuts**: every pad has a key. **Space** = stop everything, **Esc** = fade everything out.
- **Works offline**: after the first visit it keeps working without internet, and you can add it to an iPad home screen like an app.

All built-in sounds are original and generated in code (see `js/synth.js`), so HypeHost doesn't ship any copyrighted audio.

## Using it

| Do this | How |
|---|---|
| Play a pad | Tap it, or press its key |
| Stop one sound | Tap its chip in the *Now playing* bar (or tap a looping pad again) |
| Stop everything | **STOP** button or **Space** |
| Fade everything out | **Fade All** or **Esc** |
| Change a pad | **Edit**, then tap the pad (or right-click any pad) |
| Use your own audio | Drag a file onto a pad, or Edit → *Load your own…* |
| Route outputs | **Outputs** button (or *Patch outputs →* in the mixer) |
| Reset a fader to 0 dB | Double-tap the fader |

### Pad play modes
- **Restart on tap**: each tap starts the sound over from the beginning (stingers, buzzers).
- **Tap on / tap off**: tap to start, tap again to fade it out (music beds, clocks).
- **Stack**: each tap layers another copy (applause, reveal dings).
- **Hold to play**: plays only while you hold the pad down.

## Audio interfaces & the X32
See **[docs/X32-SETUP.md](docs/X32-SETUP.md)** for step-by-step routing with a Behringer X32 and a Focusrite Scarlett 4i4.

Short version: use **Chrome or Edge on a Mac or Windows laptop**. Open **Outputs**, pick your interface, then pick a preset or tap the patch matrix. iPad Safari can only send stereo; for two separate feeds from an iPad, use the **Split L/R mono** preset.

## Running it yourself
It's plain HTML/CSS/JavaScript with no build step. Serve the folder over `http://localhost` or HTTPS, because browsers block audio-device features on `file://`:

```bash
python3 -m http.server 8000
```

Then open http://localhost:8000.

### Project layout
```
index.html                 app shell
css/styles.css             all styling / brand
js/app.js                  UI: pads, mixer, editor, patch matrix, shortcuts
js/engine.js               audio engine: buses, ducking, voices, multichannel routing
js/synth.js                the original built-in sound library (synthesized)
js/storage.js              settings (localStorage) + your sounds (IndexedDB)
js/boards/*.js             game boards — add a file here to add a new game
assets/                    logo + app icons
docs/X32-SETUP.md          interface / mixer routing guide
```

### Adding a new game board
Copy `js/boards/survey-showdown.js`, change the sections and pads, and add it to the `BOARDS` list at the top of `js/app.js`. Each pad's `sound` must name a built-in sound from `js/synth.js`. A pad can also start with that slot empty and use your own file loaded on it.
