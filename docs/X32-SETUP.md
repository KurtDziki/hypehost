# Routing HypeHost into a Behringer X32 (or any audio interface)

HypeHost has four mixer channels: **Music, SFX, Crowd, Timer**. In **Outputs & Patch** you can send each one to its own output channels. Each then arrives on its own input of your mixer, so you can EQ, compress and fade each one separately at the desk.

> **Browser:** use **Google Chrome or Microsoft Edge** on a Mac or Windows computer. Safari (including all iPad browsers) can't pick an output device or open more than 2 channels.

---

## Option A: laptop → X32 by USB (up to 32 channels)

The X32's USB card (X-USB) appears on the computer as a 32-in / 32-out audio interface.

1. **Connect** a USB cable from the laptop to the X32's card. On Windows, install the Behringer X-USB driver first.
2. **On the X32**, open **SETUP → card** and set the USB card's I/O to at least **8×8** (32×32 is fine too).
3. **Route the USB returns to channels.** On the X32: **ROUTING → home → Inputs**, set a block of 8 channels (for example **Inputs 17-24**) to **Card 1-8**. Or patch individual channels with each channel's **Source** setting.
4. **In HypeHost**, open **Outputs**:
   - Choose **X-USB / X32** as the *Audio interface*. If you only see "Output 1, Output 2…", click **Show device names** first.
   - Press the **X32 USB (8 ch)** preset:

| HypeHost channel | USB outputs | Suggested X32 channel |
|---|---|---|
| Music | 1-2 (stereo) | Ch 17/18: link as a stereo pair, name **HH MUSIC**, yellow |
| SFX | 3-4 (stereo) | Ch 19/20: **HH SFX**, green |
| Crowd | 5-6 (stereo) | Ch 21/22: **HH CROWD**, blue |
| Timer | 7-8 (stereo) | Ch 23/24: **HH TIMER**, magenta |

5. Press **Ident** on each row. You'll hear a high tone on the left channel, then a low tone on the right. Confirm it shows up on the X32 channel you expect.
6. Set HypeHost's faders around **0 dB** and do your mixing on the X32.

**Tip:** with Music on its own X32 channels, you can let HypeHost's ducking handle it, or turn ducking off and use the X32's own ducker (Dyn → Duck) keyed from the SFX channels.

---

## Option B: laptop → Focusrite Scarlett 4i4 (4 outputs)

The 4i4 has 4 line outputs on the back.

1. Plug in the Scarlett by USB-C. On Windows, install Focusrite Control 2 and the driver.
2. In **Focusrite Control 2**, make sure playback channels 1-2 go to outputs 1-2 and playback 3-4 go to outputs 3-4. This is the default.
3. **Windows only:** open *Sound settings → Scarlett 4i4 → Properties → Advanced* (or *Configure*) and set the device to **4 channels / Quadraphonic**. Otherwise Windows hands the browser only 2 channels. macOS needs nothing extra.
4. **In HypeHost**, open **Outputs**, choose the **Scarlett 4i4**, and press the **4-out (Scarlett 4i4)** preset:

| HypeHost channel | Scarlett outputs |
|---|---|
| Music | Line out 1-2 |
| SFX + Crowd + Timer | Line out 3-4 |

5. Run outs 1-2 and 3-4 into two stereo pairs on your mixer. You can change the matrix if you'd rather give Crowd or Timer their own outputs.

---

## Option C: iPad only (2 channels)

An iPad sends stereo out through its USB-C port, a USB-C audio adapter, or the headphone output. To keep music and effects separate anyway:

1. Open **Outputs** and choose **Split L/R mono**. Music goes to the **left** channel as mono, and everything else goes to the **right** as mono.
2. Use a stereo-to-dual-mono cable (TRS → 2× TS, or a Y-cable) into two mixer channels.

---

## Troubleshooting

| Problem | Fix |
|---|---|
| The device list only shows "Output 1, Output 2" | Click **Show device names** and allow the permission. The browser needs it before it will reveal device names. |
| HypeHost says *2 output channels* for a multi-output interface | Pick the interface in the list (not "System default"). On Windows, set the device's channel count in Sound settings (see Option B, step 3). |
| A cell shows **!** next to the channel number | That patch needs more outputs than the current device has, so it's temporarily playing on 1-2. |
| No sound on iPad | Tap **Start the Show** (iPads need a tap before playing audio) and check that the volume is up. |
| Pads look faded right after opening | Sounds are still being built the first time. Later launches load instantly from the device cache. |
