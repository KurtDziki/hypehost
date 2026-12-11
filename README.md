# HypeHost

**The sound board for game nights & game shows.**

HypeHost is a touch-friendly sound board for hosting live game shows. It runs in a web browser on a laptop or iPad and has:

- **Game boards**: big, color-coded pads grouped by the moment in the game you'll need them. The first board is **Survey Showdown**, a Feud-style survey game.
- **A real mixer**: Music, SFX, Crowd and Timer channels, each with a fader, mute, solo and level meter, plus a Master fader.
- **Auto-ducking**: background music dips while sound effects and crowd reactions play.
- **Multi-channel outputs and a patch matrix**: send each channel to its own outputs on an audio interface (Behringer X32 USB, Focusrite Scarlett 4i4, …) so each gets its own fader on your desk.
- **Your own sounds, several per pad**: drag audio files onto a pad (or use *Edit*). Each tap plays the next one, **in order** or at **random** (never the same twice in a row). Crowd pads come with 3 built-in variations. Files are saved in this browser only and never uploaded.
- **An animated answer board for the TV**: flip-tile answers, big red ✕ strikes, a round bank, team scores, double and triple rounds, and a Fast Money board with an on-screen clock. Run it from the **Game Board** tab, and it plays the right sounds for you.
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
| Use your own audio | Drag one or more files onto a pad, or Edit → *+ Add sounds…* |
| Cycle sounds in order / at random | Edit → *Play order* |
| Route outputs | **Outputs** button (or *Patch outputs →* in the mixer) |
| Reset a fader to 0 dB | Double-tap the fader |

### Pad play modes
- **Restart on tap**: each tap starts the sound over from the beginning (stingers, buzzers).
- **Tap on / tap off**: tap to start, tap again to fade it out (music beds, clocks).
- **Stack**: each tap layers another copy (applause, reveal dings).
- **Hold to play**: plays only while you hold the pad down.

## The answer board (Game Board tab)
1. Click **Game Board** at the top, then **📺 Open TV display**. Drag the new window onto your TV or projector and double-click it for full screen. The preview in the Game tab mirrors it live.
2. **Ready-made sets:** in **Questions & look**, pick one from **📖 Ready-made sets…**. Included: *Christmas Showdown* and *Bible Showdown 1–10*, each a standard game of 4 rounds (single, single, double, triple), *Eyewitness Showdown*, a lighthearted Bible game where the surveys come from the people who were there (Israelites in the wilderness, Noah's neighbors, the crowd of 5,000), plus *Extended Bible Game 1 & 2* with all 20 questions of the original lists in their original order (all single points; change any round in Questions & look). Every Bible answer has its verse. Bible games draw 5 random Fast Money questions from a pool of 20; the draw is the same on the laptop and in Host Notes on the same day (check the draw number), and **🔀 Draw again** on both picks new ones.
3. **Questions & look** also lets you edit the board title, color theme, every round's question, answers and points (single / double / triple), and the Fast Money survey. **Save question set** / **Load question set** store a whole game as a file, so you can prepare game nights ahead of time.
4. **Running a round:** tap an answer to flip it on the TV (its points go into the bank, multiplied for double or triple rounds). Tap **✕ Strike** for wrong answers; on the third strike a big triple ✕ shows. **Face-off ✕** shows one ✕ without counting it. Use **+ Bank → Team** to award the points, then **▶** for the next round.
5. **Fast Money:** for each answer, type it or pick it from the survey list (⌄), then tap **A** to show the answer and **#** to show its points. Start the **20s / 25s clock**, which also shows on the TV. **Cover Player 1** hides their answers while Player 2 plays, and **🏆 Winner!** fires the win banner and confetti.
6. With **Auto sounds** on, reveals, strikes, banking and Fast Money points play the matching pads (including your own sounds on those pads).

The TV display and the controls talk to each other inside one browser, so run both windows in the same browser on the same computer. The display also works from an iPad through screen mirroring (AirPlay / HDMI adapter), but that mirrors the whole iPad screen.

## Host Notes (the host's iPad script)
Open **https://kurtdziki.github.io/hypehost/host.html** on the iPad (or tap **Host Notes** in the app's top bar). It's a step-by-step script for the whole show: welcome, opening prayer, team intros, the rules, Rounds 1–4, picking the Fast Money team, Fast Money players 1 and 2, the big reveal and the closing.

- Every step has **SAY** lines in big type, **DO** reminders, **fun lines** to pick from, and **BOARD** / **SOUND** tags that tell you (and the person at the laptop) what should happen on the TV and speakers.
- Round steps show the question with the answers (and, for the Bible sets, each answer's verse) hidden behind **Tap to show answers**, so nobody in the front row reads them off your iPad.
- Fast Money steps list all five questions in large print, plus a countdown timer just for you.
- Move with the big **Back / Next** buttons, swipe left or right, or tap **☰** to jump to any step. **Aa** has text size, the answer-peek setting and the question set picker.
- Type the team names on the first step and the script uses them. The screen stays awake while it's open, and the page remembers where you are.
- Host Notes doesn't talk to the laptop. The host moves through the steps by hand, and the BOARD and SOUND tags keep both of you in step.
- Lines come from the question set's `host` section (see `question-sets/christmas-church.json`). A set without one gets generic lines. In **Aa** you can switch to the Game Board questions saved on this device or load a question set file.
- In Safari, **Share → Add to Home Screen** opens it full-screen like an app.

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
js/feud/game.js            answer-board game state + sample questions
js/feud/control.js         Game Board tab (host controls)
js/feud/display.js         the TV display (board.html + css/board.css)
js/host.js                 Host Notes, the host's iPad script (host.html + css/host.css)
question-sets/             ready-made question sets with host lines
assets/                    logo + app icons
docs/X32-SETUP.md          interface / mixer routing guide
```

### Adding a new game board
Copy `js/boards/survey-showdown.js`, change the sections and pads, and add it to the `BOARDS` list at the top of `js/app.js`. Each pad's `sound` must name a built-in sound from `js/synth.js`. A pad can also start with that slot empty and use your own file loaded on it.
