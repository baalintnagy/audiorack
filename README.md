# AudioRack

**[Install from the Chrome Web Store](https://chromewebstore.google.com/detail/audiorack/aekjaeimckneicbcffpcmejemikhcjgd)** ·
**Website and live demo:** [baalintnagy.github.io/audiorack](https://baalintnagy.github.io/audiorack/)

A Chrome extension that routes the audio of a browser tab through a configurable chain of
effects, with a dark, analyzer-driven interface inspired by modern plug-in suites. Every effect,
group and band can wear a [color of your own](#accent-colors), saved with the rack and its presets.

<table>
    <tr>
        <td align="center" colspan="2">Equalizer</td>
    </tr>
    <tr>
        <td colspan="2"><img src="store/screenshots/1-equalizer.jpg" alt="The equalizer curve on a live spectrum"></td>
    </tr>
    <tr>
        <td align="center">Compressor</td>
        <td align="center">Spectrogram</td>
    </tr>
    <tr>
        <td><img src="store/screenshots/2-compressor.jpg" alt="Compressor transfer curve and gain-reduction history"></td>
        <td><img src="store/screenshots/3-spectrogram.jpg" alt="Spectrogram of the demo track"></td>
    </tr>
</table>

## Modules

The add menu groups them in studio terms: processors, effects and analyzers. It opens with a
search field that narrows the list by name and description as you type; Enter adds the first match.

### Processors

Shape the tone, level and dynamics of the sound, or clean it up.

| Processor    | What it does                                                                                                                                                                                                         |
| ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Equalizer    | Up to 12 bands (bell, shelves, 12–48 dB/oct cuts, notch, band pass) edited directly on the live pre/post spectrum; listen to any band alone.                                                                         |
| Compressor   | Feed-forward soft-knee compressor with peak/RMS detection, detector low and high cut, auto makeup and parallel mix.                                                                                                  |
| Limiter      | Lookahead brickwall limiter; the output never exceeds the ceiling, before its output fader.                                                                                                                          |
| Leveler      | Rides the gain to a BS.1770 loudness target, slowly or fast like an AGC, within boost and cut limits; holds below a gate.                                                                                            |
| Multiband    | 2–4 band compressor on phase-compensated Linkwitz-Riley crossovers, with solo/mute/bypass per band.                                                                                                                  |
| Saturator    | 1–4 band saturation (tube, tape, soft, hard, fold, rectify) with drive, dynamics, tone, mix and level per band; 1×/2×/4× oversampling.                                                                               |
| Gate         | Noise gate with range, attack, hold, release, hysteresis and a detector low and high cut; a transfer curve, zoomed to fit the settings, shows the hysteresis loop.                                                   |
| Transient    | Raises or softens the attack and the sustain of every hit at any level, with speed, length, a detector low cut, mix and clipper.                                                                                     |
| De-esser     | Band-pass detector, split-band or wideband reduction, and a listen mode.                                                                                                                                             |
| Denoiser     | Spectral noise reduction (STFT) on an adaptive noise floor or a learned noise profile, with listen; ~32 ms latency.                                                                                                  |
| Utility      | Gain, constant-power pan, stereo width, mute, per-channel polarity and a momentary/short-term loudness bar.                                                                                                          |
| Bass Booster | Low shelf boost plus a harmonic enhancer that suggests bass on small speakers, optional rumble filter and mono bass. What it adds lights up on the spectrum, and the harmonic bars follow the harmonics it mixes in. |

<table>
    <tr>
        <td align="center">Limiter</td>
        <td align="center">Leveler</td>
        <td align="center">Multiband</td>
    </tr>
    <tr>
        <td><img src="site/images/limiter.jpg" alt="Limiter"></td>
        <td><img src="site/images/leveler.jpg" alt="Leveler"></td>
        <td><img src="site/images/multiband.jpg" alt="Multiband compressor"></td>
    </tr>
    <tr>
        <td align="center">Saturator</td>
        <td align="center">Gate</td>
        <td align="center">Transient Shaper</td>
    </tr>
    <tr>
        <td><img src="site/images/saturator.jpg" alt="Saturator"></td>
        <td><img src="site/images/gate.jpg" alt="Gate"></td>
        <td><img src="site/images/transient.jpg" alt="Transient Shaper"></td>
    </tr>
    <tr>
        <td align="center">De-esser</td>
        <td align="center">Denoiser</td>
        <td align="center">Utility</td>
    </tr>
    <tr>
        <td><img src="site/images/deesser.jpg" alt="De-esser"></td>
        <td><img src="site/images/denoiser.jpg" alt="Denoiser"></td>
        <td><img src="site/images/utility.jpg" alt="Utility"></td>
    </tr>
    <tr>
        <td align="center">Bass Booster</td>
        <td></td>
        <td></td>
    </tr>
    <tr>
        <td><img src="site/images/bass-booster.jpg" alt="Bass Booster"></td>
        <td></td>
        <td></td>
    </tr>
</table>

### Effects

Add space, movement or character.

| Effect           | What it does                                                                                                                                                                                                                                                                                                                                                                                          |
| ---------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Reverb           | Algorithmic room: predelay, early reflections, and an eight-line feedback delay network whose lows, mids and highs decay over their own times; modulation, width, wet low/high cut and freeze. Its decay curve lights up where the tail rings.                                                                                                                                                        |
| Filter Delay     | Three echoes, each with its own time, feedback, pan, level and a band-pass filter that shapes every repeat; ping-pong and tape-like drift, both set per tap.                                                                                                                                                                                                                                          |
| Chorus           | One to four voices swept by an LFO, spread across the stereo field, with feedback and a high cut. The voices glow with its output.                                                                                                                                                                                                                                                                    |
| Phaser / Flanger | Swept all-pass notches (2–12 stages) or a swept comb filter, with feedback, stereo LFO offset and a live response display.                                                                                                                                                                                                                                                                            |
| Filter           | Resonant LP/HP/BP/notch filter with drive and a sine/triangle LFO on the cutoff. Its sweep leaves a trail, an LFO scope shows the phase, and the cutoff glows with the sound left there.                                                                                                                                                                                                              |
| Stereoizer       | Makes stereo from mono sound with a generated side signal that cancels in mono: diffuse (all-passes), a short delay (Haas) or frequency bands leaning left and right in turn, with a low and high cut on the side. A slow, never quite repeating LFO can move the delays or slide the bands along the spectrum. Shows what each channel gains, lit where the side sounds, and the image by frequency. |
| Pitch Shifter    | Transposes by semitones and cents (granular), or shifts every frequency by a fixed number of hertz (Hilbert transformer); feedback for spirals, stereo detune.                                                                                                                                                                                                                                        |
| Distortion       | Overdrive, distortion, fuzz or a bit crusher with bias, a low cut before and a high cut after the curve; 1×/2×/4× oversampling.                                                                                                                                                                                                                                                                       |
| Vinyl & Tape     | Wow, flutter and the deep bends of a warped record or a stretched tape, each with its own depth and rate, saturation, worn bandwidth, hiss and rumble, clicks and pops on vinyl or dropouts (depth and rate) and a head bump on tape. Clicks spark at the needle, dropouts darken the tape head, and a fan shows the stereo width.                                                                    |

<table>
    <tr>
        <td align="center">Reverb</td>
        <td align="center">Filter Delay</td>
        <td align="center">Chorus</td>
    </tr>
    <tr>
        <td><img src="site/images/reverb.jpg" alt="Reverb"></td>
        <td><img src="site/images/filter-delay.jpg" alt="Filter Delay"></td>
        <td><img src="site/images/chorus.jpg" alt="Chorus"></td>
    </tr>
    <tr>
        <td align="center">Phaser / Flanger</td>
        <td align="center">Pitch Shifter</td>
        <td align="center">Distortion</td>
    </tr>
    <tr>
        <td><img src="site/images/phaser.jpg" alt="Phaser / Flanger"></td>
        <td><img src="site/images/pitch-shifter.jpg" alt="Pitch Shifter"></td>
        <td><img src="site/images/distortion.jpg" alt="Distortion"></td>
    </tr>
    <tr>
        <td align="center">Vinyl &amp; Tape</td>
        <td align="center">Filter</td>
        <td align="center">Stereoizer</td>
    </tr>
    <tr>
        <td><img src="site/images/vinyl-tape.jpg" alt="Vinyl and Tape"></td>
        <td><img src="site/images/filter.jpg" alt="Filter"></td>
        <td><img src="site/images/stereoizer.jpg" alt="Stereoizer"></td>
    </tr>
</table>

### Analyzers

Analyzers are pass-through modules: insert them anywhere in the chain to see the signal at
that point (for example one before and one after the EQ).

| Analyzer     | What it shows                                                                                                                                                                  |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Spectrum     | 2k–8k point FFT of mono, left, right, mid or side on a linear, log or semitone (keyboard) scale, with tilt, smoothing, peak hold, freeze and a hover readout.                  |
| Spectrogram  | Scrolling time-frequency image with adjustable floor/ceiling, tilt, Magma, Ice or Mono palettes and freeze.                                                                    |
| Stereo Image | Goniometer with persistence and auto zoom next to the image by frequency, with the position, width and phase of 30 third-octave bands; correlation, balance and width; freeze. |
| Loudness     | EBU R128 meter: momentary, short-term, gated integrated loudness, loudness range, 4× oversampled true peak and freeze.                                                         |

<table>
    <tr>
        <td align="center">Spectrum</td>
        <td align="center">Stereo Image</td>
        <td align="center">Loudness</td>
    </tr>
    <tr>
        <td><img src="site/images/spectrum.jpg" alt="Spectrum analyzer on the semitone scale"></td>
        <td><img src="site/images/stereo.jpg" alt="Stereo image analyzer"></td>
        <td><img src="site/images/loudness.jpg" alt="Loudness meter"></td>
    </tr>
</table>

The Loudness analyzer follows ITU-R BS.1770-4 and EBU Tech 3341/3342 (K-weighting, 400 ms gating
blocks with absolute and relative gates, short-term values for the range). Integrated loudness,
range and the maxima cover everything played through the rack since its last reset (the reset
button under Measurement); the
history shows the last minute against a target (−14, −16, −23 or −24 LUFS, or any value).

The chain can be reordered by dragging slots, each effect can be bypassed (with a short crossfade),
and the whole rack can be bypassed for comparison. Each slot, and each parallel group or band
split, has a small meter of its own output level (−60 to 0 dBFS) in its color; a bypassed item's
meter stays empty, and all meters drop to zero when processing stops. Every
effect except the analyzers has an output fader with a meter of what comes out of it, opened from
its header (the Utility's is its gain). Every display
shows its effect's own signal, so the rack's input and output gain do not change them. On displays
over frequency, the colored area of a curve or band lights up at the frequencies that sound.
Factory presets are included; your own presets can be saved, exported and imported as JSON, and
put in any order by dragging them in the preset menu (or with Alt+↑/↓). Saving over a preset
keeps its place. The menu opens with a search field that narrows the presets by name and
description as you type; Enter loads the first match.

The header has two rows. The first holds the **Process tab** button with the tab's title, the
**This tab / All tabs** switch and the window buttons (dock in the side panel, open in a larger
window). The second holds the preset menu with its save, export and import buttons, **+** to add
an effect, and the bypass button for the whole rack at the end.

### Buttons

Buttons show an icon only; hover one for its name and what it does. Every control, display and
button explains itself in a hint, and its info button opens a few sentences on what it does and
what it is good for. A hint shows after the pointer rests on a control for a moment, and waits
that moment again for each control the pointer moves on to; every option of a switch and every
band chip has a hint of its own. An opened hint stays until you press elsewhere or press Escape.

| Button        | Where                           | What it does                                                                                                             |
| ------------- | ------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| **+**         | Header, EQ bands, mixer         | Adds an effect, an EQ band or a parallel branch.                                                                         |
| Snowflake     | Analyzer header, Denoiser       | Freezes what an analyzer shows (it keeps measuring) or the noise floor. Histories fill in the frozen stretch on thawing. |
| Reset knob    | Effect header, Loudness         | Resets the effect's settings, or starts the loudness readings over.                                                      |
| Fader         | Effect header                   | Opens the effect's output fader and level meter; filled while the level is changed.                                      |
| Merging lanes | Parallel group header           | Flattens the group into its effects in series.                                                                           |
| Bin           | Denoiser                        | Forgets the learned noise profile.                                                                                       |
| ● / ■         | Denoiser                        | Starts and stops learning the noise profile.                                                                             |
| Pop-out, pin  | Effect and group header         | Opens a panel in its own window, or pins it open among the stacked panels.                                               |
| Red ×         | Chain slots, panel header       | Removes the effect or group (a group with its effects).                                                                  |
| Small red ×   | EQ band chips                   | Removes the band.                                                                                                        |
| Headphones    | EQ display, band chip           | Shows the band heard alone; click it to hear the whole EQ again.                                                         |
| Bypass        | Header, panel header            | Bypasses the whole rack, or the effect or group the panel shows.                                                         |
| Info (i)      | Header                          | Turns the hints on or off in every rack window; they start on. Its own hint always shows.                                |
| Copy, paste   | Header                          | Copies the whole stack, and pastes it here or in another tab.                                                            |
| Panel layout  | Header (outside the side panel) | Cycles one panel at a time, the pinned panels stacked as in the side panel, and side by side (rack windows only).        |
| Note          | Header (demo only)              | Plays a local audio file instead of the demo track.                                                                      |

Toggles that set a parameter, such as Solo, Mute, Listen or Auto, keep their names.

Copy takes the whole stack: every effect and group with its settings and on/off, the rack's own
bypass and gains, the items pinned in the side panel with their order, whether the tab is being
processed, and the view it is shown in. Paste replaces this tab's stack with it, starts or stops
processing to match, and moves to that view: a stack copied in the side panel opens in this
tab's side panel, one copied in a window of its own opens in one. A popup cannot be opened from
a page, so a stack copied in the popup stays in the view it is pasted into. The copy stays in the extension's own storage, never the system clipboard, so it can be
pasted in any tab, also after the browser restarts.

### Parallel groups

![A parallel group's mixer](site/images/parallel.jpg)

Add **Parallel** from the **+** menu to split the signal into two to twelve branches. Every branch
receives the same input, runs its own serial chain and is summed back; an empty branch carries
the dry signal (a compressor next to it gives parallel compression). Selecting the group shows a
small mixer: per branch a fader with a post-fader meter, pan, stereo width, mute, solo and
polarity invert, plus a meter of the sum. Drag effects into, out of and between branches, or use a branch's own “+”. Branches are
delay-compensated, so lookahead (the limiter) does not comb-filter against the other branches, and
bypassing an effect keeps its latency. Groups do not nest. The rack holds up to 16 effects in
total and up to four groups.

### Band split

![A band split: the lows compressed and in mono, the mids dry, the highs widened with reverb](site/images/band-split.jpg)

Add **Band Split** from the **+** menu for a parallel group whose branches each receive one
frequency band of the input instead of all of it: two to six bands, low to high, each with its own
serial chain, summed back afterwards. Any parallel group of up to six branches can switch between
**Same input** and **Bands**. The crossovers are 4th-order Linkwitz-Riley filters with
all-pass compensation, so with empty branches at 0 dB the sum is the input with a flat response.
Above the mixer, a band display shows the group's input and output spectra with draggable
crossovers; each band glows with its level at the frequencies that sound, and its node sets
the branch's level (up), pan (across) and width (wheel). Right-click a band to hear it alone,
and again to hear them all. The mixer below has a strip per band with the same controls as a
parallel branch: fader, meter, pan, width, mute, solo and polarity. Adding a band splits the
widest one; removing one hands its range to a neighbour. Empty lanes in the chain show their
frequency range.

### Per-tab racks

The **This tab / All tabs** switch in the header decides which rack a tab plays through. By
default each tab has its own rack: the first time a tab is opened or processed, it gets a copy of
the shared rack, which then changes independently. Tab racks live in `chrome.storage.session` and
are removed when the tab closes. **All tabs** makes the tab follow the shared rack (stored in
`chrome.storage.local`, and the starting point for new tabs) and discards its own rack. The switch
is not shown in demo mode.

### Accent colors

Every effect and group has an accent color for its chain slot, panel and graphs. Click the color
dot in front of its name to pick another one from the palette, the color picker or a hex code;
the reset button next to the default swatch restores the original. Colors belong to each item in the chain, so two equalizers
can have different colors, and they are saved with the rack and in presets.

Bands, taps and branches have colors of their own too: the bands of the equalizer, the multiband
and the saturator, the taps of the filter delay and the branches of parallel groups and band
splits. Click the dot at the start of a band's chip (the number on equalizer and delay chips),
before the name of its control group, or in the corner of a branch's mixer strip. The display,
chip, knobs and chain card follow the color; choosing the default swatch again returns to the
color the band gets by its place.

### Pop-out windows

The pop-out button in an effect's or group's header opens it in a window of its own, so several
can be watched side by side: the spectrogram next to the compressor, say. Pop-out windows edit
the same rack as the main window and follow its changes, have their own bypass toggle, and
come back to life when processing is started from another window. Pressing the button again
focuses the open window. Pop-out windows exist only in the extension, not in demo mode.

### Side panel

![The rack docked in the side panel](site/images/side-panel.jpg)

The side panel button in the rack header docks the tab's rack in Chrome's side panel, next to the
page. The panel belongs to that tab: it hides when you switch to another tab and comes back when
you return. In a narrow panel the header keeps its two rows (with only the logo), controls wrap and the master meters move below the rack. The pop-out button in the panel moves the rack to a window and closes the panel.

The pin button in an effect's or group's header pins it to the panel. Every item starts
pinned, and so does each item you add; unpin the ones you want out of the way. Open panels follow
the chain strip: left to right, and a parallel group before the effects of its branches, top to
bottom. Each keeps its own height, also when it is the only one open, and the panel scrolls.
Picking an item in the strip scrolls to its panel; an item that is not pinned opens in its place
among the pinned ones and closes again when another item is picked. Working in a panel, by
clicking, dragging or tabbing into it, selects its item in the strip without moving the panel.
The chain strip stays at the top while the panel scrolls. Pins belong to the tab and are
forgotten when it closes.

The panel layout button in the header of the popup or a rack window cycles through the layouts.
Stacked lays the panels out the same way as the side panel: the pinned items in panel order, with
pins, panel grips and the same pins and order as the tab's side panel. In a rack window of its
own, side by side sets the same panels next to each other instead, each as tall as the window, in
a row that scrolls sideways under the chain strip; picking an item scrolls the row to its panel,
and Alt+←/→ on a panel's grip moves it. The next press goes back to one panel at a time, the item
picked in the chain strip, which is how every rack window opens. The popup, too narrow for a row,
switches between one panel and stacked panels only.

Presets you save and racks you export keep the tab's pins (exported files have an optional `pins`
list of item ids). Loading one restores them, also in an open side panel when the preset is
loaded from the popup; factory presets and presets without pins clear them.

### Controls

- **Knobs:** drag vertically (Shift for fine), mouse wheel, arrow keys; double-click resets;
  click the value to type one (`2.5k`, `-6`, …).
- **EQ display:** double-click to add a band, drag a point's center for frequency/gain (Shift
  locks gain) and its ring for Q, double-click it for 0 dB and a Q of 1 at the same frequency,
  Alt-click to turn it on or off. Right-click a point (or its
  chip, or use **Listen**) to hear only the frequencies its band acts on; right-click it again
  or away from the points for the whole EQ. The × on a band's chip removes it, and **+** adds a
  band near the frequency last worked on, half an octave clear of the others. A new EQ starts
  with four flat bells; saved racks and presets keep their own bands.
- **Nodes:** many displays have nodes that set three things at once. Drag the center of a node
  to move it for two of them; drag its ring up or down, like a knob, for the third. The ring
  lights up under the pointer, fills a full circle at the maximum, and for settings that can go
  negative turns half a circle each way from the top: clockwise for positive, counterclockwise
  for negative values. Dotted guides run from the node to where its settings read off the
  display, and each can be dragged for its own setting: the one across up and down, the one
  down sideways; they light up under the pointer like the dashed lines. Shift drags in fine
  steps; double-click the center to reset all three, the ring or a guide to reset its own
  setting. The mouse wheel turns the ring too, except in the side panel, where
  it only scrolls the panel.
    - Compressor (on the threshold line): up or down for the threshold, sideways for the
      ratio (1:1 at the left, ∞ at the right), ring for the knee. Its guide across drags the
      threshold, the one through it from top to bottom the ratio.
    - Gate (on its transfer curve, where it opens): sideways for the threshold, down for more
      range, ring for the hysteresis. Its guide through the node from top to bottom drags the
      threshold, the one across the range, and the one where the gate closes the hysteresis.
    - Multiband (one per band): up for the threshold, sideways for the ratio, ring for the
      makeup gain. Each band glows with its output level, as in the band split.
    - Saturator (one per band): up for drive, sideways for tone (left darker, right brighter),
      ring for dynamics. Each band glows with its output level, as in the band split.
    - Bass Booster: frequency and boost, ring for the harmonics.
    - De-esser: sideways for the frequency, down for more range, ring for the threshold.
    - Filter: cutoff and resonance, ring for drive.
    - Transient Shaper (on the shaped hit): the attack node up for more punch (down softens),
      sideways for the speed, ring for the detector's low cut; the sustain node up to lengthen the
      tail (down shortens), sideways for the length, ring for the mix.
    - Utility (on the sound stage): sideways for the pan, up for a wider image (mono at the
      floor, 200% at the top), ring for the gain (half circles, boost clockwise and cut
      counterclockwise).
    - Reverb: on the decay graph, up for the decay, sideways for the damping, ring for the bass
      ratio; on the envelope, sideways for the size, up for the early reflections, ring for
      the diffusion.
    - Filter Delay (one per tap): sideways for the time, up or down for the pan, ring for the
      feedback; on the filter graph, sideways for the frequency, up to narrow the band, ring
      for the tap's level.
    - Chorus: up for the depth, sideways for the rate, ring for the delay.
    - Phaser / Flanger: sideways for the center of the sweep, up for the feedback, ring for
      the depth.
    - Pitch Shifter: sideways for the interval (in semitones, or hertz in frequency mode), up
      for the mix, ring for the feedback.
    - Vinyl & Tape: sideways for the age, up for the saturation, ring for the stereo width.
- **Lines:** the dashed threshold, ceiling, target and limit lines can be dragged too. They
  light up when the pointer is over them, and drag the same way:
    - Compressor, Gate and Limiter: the threshold or ceiling line of the level history; the
      compressor's curve above the threshold for the ratio.
    - Multiband and Saturator: the crossover handles; click a band to edit it. In the multiband,
      right-click a band (or its chip) to hear it alone. The saturator's
      curve plot drags the drive.
    - Denoiser: the dashed line for the largest reduction and the pass curve above the noise
      floor for the threshold.
    - Leveler: the target and gate lines of the loudness history.
    - Loudness: the target line.
    - Reverb: the predelay line of the envelope.
    - Stereoizer: the Low Cut and High Cut lines of the side signal, and the line across for the
      amount.
    - Distortion: the Low Cut and High Cut lines; its curve plot drags the drive, and the wheel
      over it sets the bias.

## How it works

```
popup / window (React UI) ──messages──▶ service worker ──▶ offscreen document
        ▲                                (tabCapture)        getUserMedia(tab)
        └────────── telemetry port (meters + spectrum, 30 fps) ──┘   │
                                                                     ▼
                                       MediaStreamSource ─▶ AudioWorklet (effect chain) ─▶ speakers
                                                    └─▶ AnalyserNode (pre)     └─▶ AnalyserNode (post)
```

- `src/dsp` contains host-independent DSP kernels (RBJ biquads, Butterworth/Linkwitz-Riley
  filters, log-domain dynamics, lookahead limiter). They run inside one AudioWorklet that
  executes the whole chain, so reordering does not rewire the audio graph. The chain is a tree
  of stages (`stage.ts`: effect, bypass crossfade, serial chain; `parallel.ts`: parallel group)
  that `pool.ts` rebuilds on every rack change, keeping each effect's state by id.
- The offscreen document keeps the shared rack and each tab's own rack (`src/offscreen/routing.ts`);
  the UI sends rack updates tagged with its tab and scope.
- `src/engine` wires the worklet and analysers; the same graph powers the extension's
  offscreen document and the in-page demo mode.
- `src/shared` holds the rack model, validation of stored/imported state, presets and
  messaging types. `src/ui` is the React interface; `src/ui/display` holds what the editable
  displays share: pointer handling (`pointer.ts`), hit tests and handles (`handles.ts`), the
  drawing of nodes, guides and lines (`draw.ts`), the transfer-curve scale (`transfer.ts`) and
  the control node (`node.ts`). Every three-setting node is a `ControlNode`: a display gives its
  position, how a new position maps to its settings, its ring and how far its guides reach, and
  `nodeHandle` and `drawControlNode` do the rest, the same way everywhere.
- Editors made of several files keep them in a folder of their own (`src/ui/editors/eq`,
  `transient`, `parallel`, `stereo`, `vinyl`), and what several editors share sits in
  `src/ui/editors/shared`. `src/ui/backend` runs the rack in the extension or in the page,
  `src/shared/storage` keeps racks, panel layouts, presets and the copied stack, and
  `src/shared/rackFile.ts` writes and reads exported rack files.

## Development

Requires Node.js 24.

```bash
npm install
```

```bash
npm run dev
```

`npm run dev` serves the UI at `http://127.0.0.1:5173/rack.html` in **demo mode**: outside the
extension the rack runs in the page itself with a generated drum & bass demo track, or with a local audio file
via the note button. Add `?panel=side` (`rack.html?panel=side`) to preview the side panel layout,
pins included, in a narrow window.

```bash
npm run build
```

Then load `dist/` in `chrome://extensions` (Developer mode → Load unpacked). Open the toolbar
popup on a tab that plays audio and press **Process tab**. Use the pop-out button for a
larger window.

Other scripts: `npm test` (Vitest DSP and state tests), `npm run check` (TypeScript),
`npm run format` / `format:check` (Prettier), `npm run package` (zip `dist/` into `release/`),
`npm run icons` (regenerate `public/icons`).

## Website

`site/` holds the GitHub Pages site: a landing page, the privacy policy (rendered from
`PRIVACY.md` at build time) and screenshots. Every picture, one per module plus the side panel,
is captured with the store screenshots by `npm run store:assets` from
[`site/screenshot-rack.json`](site/screenshot-rack.json), and the modules that no longer fit it
from [`site/extra-rack.json`](site/extra-rack.json),
[`site/effects-rack.json`](site/effects-rack.json) and
[`site/bandsplit-rack.json`](site/bandsplit-rack.json) (see [`store/`](store/README.md)).
`npm run site` builds it into `site-dist/`, including the in-browser demo
(`vite build --mode demo`, the rack UI with relative URLs).
`npm run site:preview` serves the result locally.

`.github/workflows/pages.yml` deploys it on pushes to `main` that touch the site, the app
sources or `PRIVACY.md`. One-time setup: in the repository's **Settings → Pages**, set
**Source** to **GitHub Actions**.

## Releasing to the Chrome Web Store

`.github/workflows/ci.yml` checks formatting, types and tests, builds, and uploads the zip as an
artifact on every push and pull request.

`.github/workflows/release.yml` runs on tags matching `v*.*.*` (and manually). It verifies that the
tag matches `package.json`, builds, uploads the package with the Chrome Web Store API v2,
submits it for review and creates a GitHub release with the zip.

One-time setup:

1. Create the store item and publish the first version manually in the
   [Developer Dashboard](https://chrome.google.com/webstore/devconsole); the API cannot create
   new items. Everything the listing asks for is in [`store/`](store/README.md): the
   description, privacy answers, icon, screenshots and promo tiles.
2. In Google Cloud, enable the Chrome Web Store API and create an OAuth client, then obtain a
   refresh token for the `https://www.googleapis.com/auth/chromewebstore` scope (see
   [Use the Chrome Web Store API](https://developer.chrome.com/docs/webstore/using-api)).
3. In the GitHub repository create an environment named `chrome-web-store` (add required
   reviewers if you want a manual gate) with:
    - secrets `CWS_CLIENT_ID`, `CWS_CLIENT_SECRET`, `CWS_REFRESH_TOKEN`
    - variables `CWS_PUBLISHER_ID`, `CWS_EXTENSION_ID`

To release, bump the version and push the tag:

```bash
npm version patch
```

```bash
git push --follow-tags
```

Running the workflow manually with “Submit for review” unchecked uploads a draft only.

Until the tag is pushed, fixes can go into the release itself: `npm run amend-release` stages
every change, amends the tagged commit and moves the tag to it (`-- --message-file <path>` gives
the commit a new message). It refuses once the tag is on the remote; release again instead.

## Privacy

AudioRack processes audio locally, makes no network requests and stores only your rack and
presets. See [PRIVACY.md](PRIVACY.md).

## License

[MIT](LICENSE)
