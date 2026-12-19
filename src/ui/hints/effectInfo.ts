import type { EffectType } from '../../shared/effects';

/** What an effect is, what its main display shows, and what its own controls do. */
interface EffectTexts {
    overview: string;
    display: string;
    /** By `data-info` key: switches, selectors and displays, and knobs it uses its own way. */
    controls?: Record<string, string>;
}

/** Controls that several effects share, by `data-info` key. */
export const CONTROL_INFO: Record<string, string> = {
    bands: 'How many frequency bands the effect splits the audio into. One band treats the whole signal alike; more bands let lows, mids and highs be treated separately, so a booming bass no longer drives what happens to the vocals. Drag the crossover handles in the display to set where the bands meet.',
    oversampling:
        'Runs the effect at a multiple of the sample rate. Distortion creates harmonics above the range of hearing that otherwise fold back down as harsh, inharmonic aliasing. Higher oversampling sounds cleaner but uses more CPU; 1× is the lightest.',
    bandSolo:
        'Plays only the soloed bands, so you hear exactly what one band contains and what its settings do to it. Several bands can be soloed at once. Remember to unsolo before judging the whole sound.',
    bandMute:
        'Silences this band. Muting is a quick way to hear what a frequency range contributes to the sound, or to remove it entirely.',
    bandBypass:
        'Lets this band through untouched while the other bands are still processed. Compare it on and off to hear what the processing of this band alone does.',
    channel:
        'Which signal the analyzer looks at: both channels summed (mono), left or right alone, or mid and side. Mid is what both channels share, the center of the image; side is what differs between them, the width.',
    resolution:
        'The FFT size: how many samples each analysis uses. Larger sizes resolve frequencies more finely, separating close notes in the bass, but react more slowly to changes in time. Smaller sizes follow fast events better.',
};

/** Every effect's own words, by type. */
export const EFFECT_TEXTS: Record<EffectType, EffectTexts> = {
    eq: {
        overview:
            'An equalizer raises or lowers chosen frequency ranges, shaping the tone of the sound. Use it to remove problems, such as rumble, boominess or a harsh resonance, or to add character, such as warmth or air. Each band is a filter with a frequency, a gain and a width. Small changes go a long way: cut narrowly, boost broadly.',
        display:
            'The response curve of the EQ over the spectrum of the audio. Each point is a band you can drag: sideways for frequency, up and down for gain, its ring for the width. Double-click empty space to add a band, and right-click one to hear only its range.',
        controls: {
            range: 'How many decibels the display spans up and down. A narrow range shows gentle curves in detail; a wide range fits deep cuts and big boosts.',
            pre: 'Also shows the spectrum before the EQ, so you can see what each band changes. Comparing the input and output spectra helps you find resonances and check a correction.',
            slope: 'How steep the selected filter is, in dB per octave, for cut and shelf types. Gentle slopes sound natural; steep ones remove frequencies decisively, such as rumble under a voice.',
            bandOn: 'Switches the selected band on or off without losing its settings. A quick way to compare the sound with and without one correction.',
            bandListen:
                'Plays only what the selected band affects, as a band-pass around its frequency. It makes finding a problem frequency much easier: sweep with Listen on until the problem jumps out, then switch Listen off and cut.',
            listening:
                'One band is playing alone. Click here, or right-click away from the points, to hear the whole EQ again.',
            addBand:
                'Adds a new band near the frequency you last worked on, clear of the others. Up to 12 bands are available.',
        },
    },
    compressor: {
        overview:
            'A compressor turns down the loud parts of a sound, making its level more even. It brings out quiet details, controls peaks, and can add punch or glue a mix together. The threshold decides where it starts, the ratio how strongly it works, and attack and release how fast. Use the makeup gain to win back the lost level.',
        display:
            'The level of the signal over time with the gain reduction drawn above it. It shows when and how much the compressor works. Peaks that the reduction follows closely are being controlled.',
        controls: {
            transfer:
                'The transfer curve: the input level across against the output level up. Above the threshold the line bends flatter by the ratio; the knee rounds the corner. The dot shows where the signal is right now.',
            detection:
                'How the compressor measures the level. Peak detection reacts to every short spike and controls transients tightly; RMS follows the average loudness, closer to how we hear, and compresses more musically.',
            autoMakeup:
                'Automatically adds gain to compensate part of the reduction, so the level stays roughly the same while you change threshold and ratio. Switch it off to set the makeup yourself.',
        },
    },
    limiter: {
        overview:
            'A limiter is a very fast compressor with an infinite ratio: nothing gets above the ceiling. It catches peaks, protects against clipping and lets the overall level be raised. Lookahead lets it act before a peak arrives, so it stays clean. Push it gently: heavy limiting makes music loud but flat.',
        display:
            'The level over time with the gain reduction. Every dip of the reduction is a peak the limiter caught. Constant deep reduction means the audio is being squashed.',
    },
    leveler: {
        overview:
            'The leveler rides the volume towards a loudness target, as an engineer would with a hand on the fader. It lifts quiet passages and lowers loud ones slowly, keeping the music natural. It is ideal for podcasts, lectures and videos where some voices are much quieter than others. A gate stops it from lifting pauses and noise.',
        display:
            'The loudness over time against the target, with the gain the leveler applies. Drag the target line or the gate line directly in the display.',
        controls: {
            targetPreset:
                'Common loudness targets, ready to pick. Streaming services aim for around -14 LUFS, broadcasters for -23; quieter targets leave more room for the dynamics.',
            speed: 'Slow rides the level over seconds and keeps the dynamics of the music. Fast reacts within milliseconds, like a compressor that also lifts quiet sounds, good for dialogue with sudden jumps.',
            gain: 'The gain the leveler applies right now: up when it lifts, down when it lowers.',
        },
    },
    multiband: {
        overview:
            'A multiband compressor splits the audio into up to four frequency bands and compresses each one on its own. A booming bass can be controlled without making the vocals pump, or harsh highs tamed without dulling the rest. It is a precise tool for mastering and for fixing uneven recordings.',
        display:
            "The bands across the spectrum with each band's gain reduction. Drag the crossover handles to move the band edges, and a band's node up for its threshold and sideways for its ratio. Right-click a band to hear it alone.",
    },
    saturator: {
        overview:
            'Saturation adds harmonics by gently bending the waveform, as analog tubes, tape and transformers do. It makes sounds warmer, thicker and more present, and helps them cut through on small speakers. Six curves give different flavors, from warm tube to hard clipping and wavefolding. With several bands, each range can have its own amount and character.',
        display:
            "The bands across the spectrum with each band's heat: how hard it is driven into its curve. Drag a band's node up for more drive and sideways for its tone.",
        controls: {
            style: 'The shape of the saturation curve. Tube is asymmetric and warm, with even harmonics; tape and soft compress peaks smoothly; hard clips flat for bright, odd harmonics; fold and rectify fold the wave for metallic and octave effects.',
            curve: "The selected band's curve at its drive: input level across, output up. The more the line bends, the more harmonics are added. Drag up or down to change the drive.",
        },
    },
    gate: {
        overview:
            'A noise gate silences the audio when it falls below a threshold, removing noise, hum and bleed between the sounds you want. It opens as soon as the signal rises again. Hold and hysteresis keep it from chattering on decaying notes. Use a partial range for a more natural result.',
        display:
            'The transfer curve of the gate: below the threshold the level drops by the range. Drag the node sideways for the threshold, down for more range, and its ring for the hysteresis.',
    },
    transient: {
        overview:
            'A transient shaper changes the attack and the sustain of every hit, independent of its level. It can make drums punchier, plucks snappier and claps sharper, or soften them; it can also reduce the room sound or bring it out. Unlike a compressor it needs no threshold.',
        display:
            'The attack and sustain as two nodes over the shape of a hit. Drag each one up or down for its amount and sideways for its time.',
        controls: {
            history:
                'The input level filled and the output traced over time; below, the gain the shaper applies to the attack and the sustain. It shows how each hit is reshaped.',
            clip: 'Soft-clips the output, so boosted attacks stay below full scale and do not distort harshly. Leave it on when adding a lot of attack.',
        },
    },
    filter: {
        overview:
            'A resonant multimode filter removes frequencies above or below a cutoff, or keeps only a band. With resonance it emphasizes the cutoff for the classic synthesizer sound, and an LFO can sweep it automatically. Use it creatively for sweeps and wobbles, or practically to remove rumble or hiss.',
        display:
            'The response of the filter over the spectrum. Drag the handle sideways for the cutoff, up and down for the resonance; the wheel sets the drive.',
        controls: {
            mode: 'The type of filter. Low-pass keeps the lows and removes the highs; high-pass the reverse; band-pass keeps only a range around the cutoff; notch removes one.',
            slope: 'How steeply the filter cuts beyond the cutoff, in dB per octave. 12 dB is gentle and musical, 24 dB the classic synth filter, steeper slopes cut decisively.',
            lfoShape:
                'The waveform of the LFO. Sine slows down at the ends of its sweep, lingering at the extremes; triangle moves at a constant speed for an even, mechanical sweep.',
        },
    },
    deesser: {
        overview:
            'A de-esser tames sibilance: the harsh "s", "sh" and "t" sounds of a voice. It listens for energy in the sibilant range and turns it down only when it gets too loud. It makes voices pleasant on headphones and keeps them from sounding piercing after brightening EQ or compression.',
        display:
            'The spectrum with the sibilant range highlighted and its reduction. Drag the handle sideways for the frequency and down for the range; the wheel sets the threshold.',
        controls: {
            mode: 'Wide turns down the whole signal during sibilance, which is natural and smooth. Split turns down only the high frequencies, which is more precise and leaves the body of the voice untouched.',
            listen: 'Plays only the sibilance the de-esser detects. Use it to tune the frequency and threshold so only the s sounds are caught.',
        },
    },
    denoiser: {
        overview:
            'Spectral noise reduction lowers steady background noise such as hiss, hum, fans and air conditioning. It estimates the noise floor at every frequency and turns down what stays at or below it, while sound that rises above passes through. It can follow the noise as it changes, or learn a profile from a passage of pure noise.',
        display:
            'The spectrum with the estimated noise floor and how much is removed at each frequency. Drag the dashed line for the largest reduction and the pass curve for the threshold.',
        controls: {
            mode: 'Follow keeps tracking the noise floor as the audio plays, adapting when the noise changes. Profile removes a noise print you learned from a passage of noise alone, which is more precise for constant noise.',
            learn: 'Learns the noise profile from what plays now. Start it during a passage of pure noise, such as a pause, then stop it once the profile is steady.',
            forget: 'Forgets the learned noise profile, so a new one can be learned.',
            freeze: 'Stops following the noise floor and keeps the current estimate. Useful when music would otherwise be mistaken for noise during long, steady notes.',
            listen: 'Plays only what the denoiser removes. If you hear music in it, reduce the threshold or reduction.',
        },
    },
    utility: {
        overview:
            'The utility module adjusts gain, pan, stereo width and polarity, and meters loudness. It is the multitool of the rack: balance levels between effects, fix a recording with one side out of phase, check how a mix sounds in mono, or narrow an image that is too wide.',
        display:
            'The stereo position and width as a node. Drag it sideways to pan, up or down for the width, its ring for the gain.',
        controls: {
            loudnessMeter:
                'The momentary loudness as a bar and the short-term loudness as a marker, in LUFS, the unit streaming services use for loudness normalization.',
            mute: 'Silences the output of this module, and with it everything after it in the chain.',
            invertLeft:
                'Flips the polarity of the left channel. If one side of a recording is out of phase, the sound is hollow and the bass disappears in mono; inverting one channel fixes it.',
            invertRight:
                'Flips the polarity of the right channel. If one side of a recording is out of phase, the sound is hollow and the bass disappears in mono; inverting one channel fixes it.',
        },
    },
    bassboost: {
        overview:
            'The bass booster adds weight and depth to the low end. It combines a low shelf boost with a harmonic enhancer that makes the bass audible even on small speakers. Tighten removes inaudible rumble that would only waste headroom, and Mono Bass keeps the lows centered and solid.',
        display:
            'The boost over the spectrum. Drag the handle for the frequency and the amount; the wheel sets the harmonics.',
        controls: {
            tighten:
                'Removes inaudible rumble below 25 Hz. It frees headroom for the bass you can hear and keeps speakers from wasting effort.',
            monoBass:
                'Sums the low end to mono. Bass in the center sounds tighter and more powerful, and nothing cancels out when played on a mono speaker.',
        },
    },
    spectrum: {
        overview:
            'A spectrum analyzer shows how much energy the audio has at each frequency. It helps you understand the tonal balance, spot resonances and hum, and see what an EQ or filter changes. Peak hold shows the highest levels reached.',
        display:
            'The energy at each frequency, bass on the left, treble on the right. A balanced mix with the tilt applied looks roughly flat; bumps are resonances or strong instruments.',
        controls: {
            scale: 'How frequencies are spaced. Linear spaces them evenly in hertz, which crowds the bass to the left; logarithmic spaces them by octaves, as we hear; semitone adds a keyboard to read musical notes.',
            peakHold:
                'Holds the highest level reached at each frequency for a while. It shows the peaks of a passage that the moving spectrum only flashes.',
        },
    },
    spectrogram: {
        overview:
            'A spectrogram shows frequency over time as a scrolling picture, with loudness as color. Notes, harmonics, drum hits and noise become visible shapes: you can see a melody, spot a click or a hum line, and compare sections.',
        display:
            'Time scrolls across, frequency rises upward, and brightness is level. Horizontal lines are tones and their harmonics; vertical lines are hits and clicks; a haze is noise.',
        controls: {
            palette:
                'The colors of the picture. Magma uses warm tones with high contrast, ice cool tones, and mono a simple grayscale.',
        },
    },
    stereo: {
        overview:
            'The stereo image analyzer shows how the sound is spread between left and right. The goniometer draws the image, the correlation meter warns of phase problems, and the balance meter shows which side is louder. A display by frequency shows how wide each range is.',
        display:
            'The goniometer: mono sound draws a vertical line, wide stereo a broad cloud, and sound out of phase a horizontal line.',
        controls: {
            scopeMode:
                'How the scope draws the signal: as dots, which show the density of the image, or as connected lines, which show the motion of the waveform.',
            autoGain:
                'Scales quiet signals up to fill the scope, so the shape of the image is visible at any level.',
            bandsDisplay:
                'How wide the image is in each frequency range. Bass is usually narrow and centered; reverbs and pads widen the highs.',
            meters: 'Correlation and balance. Correlation near +1 is mono-compatible; near 0 is wide; below 0 means parts cancel in mono. Balance shows which side is louder.',
        },
    },
    loudness: {
        overview:
            'The loudness meter measures perceived loudness by the EBU R128 standard, used by broadcasters and streaming services. It shows momentary and short-term loudness, the integrated loudness of the whole program, its loudness range and its true peak. Compare against a target to see whether audio will be turned up or down by a platform.',
        display:
            'The momentary and short-term loudness over time against the target line. Drag the target line to change the target.',
        controls: {
            targetPreset:
                'Common loudness targets: streaming platforms around -14 LUFS, broadcast at -23 or -24, podcasts around -16.',
            resetMeasurement:
                'Starts the integrated loudness, the loudness range and the maximum readings over, for example at the start of a new song or video.',
            readouts:
                'Integrated loudness is the average over the whole measurement; range is how much the loudness varies; true peak is the highest level including the peaks between samples.',
        },
    },
    reverb: {
        overview:
            'Reverb simulates the sound of a space: the reflections that follow a sound in a room, hall or chamber. It gives depth and atmosphere, places dry recordings in a believable environment, and glues sounds together. Early reflections tell the size of the room; the tail its character. Freeze holds the tail forever.',
        display:
            'How long each frequency rings. Drag the node up for decay and sideways for damping; its ring sets the bass decay.',
        controls: {
            firstReflections:
                'The first 400 ms of the reverb: the predelay, the early reflections and the start of the tail. Drag the line for the predelay and the node for size and early level.',
            freeze: 'Holds the reverb tail forever and lets no new sound in. Play a chord and freeze it to create an endless pad under the music.',
        },
    },
    delay: {
        overview:
            'The filter delay repeats the sound as echoes: three taps, each with its own time, position, band-pass filter and feedback. Filtered echoes stay out of the way of the dry sound, and different pans make them bounce around the stereo field. Drift adds the gentle wobble of tape echo.',
        display:
            'The echoes over time, with each tap and its repeats. Drag a tap sideways for its time and up or down for its position; its ring sets the feedback.',
        controls: {
            frequency:
                "The center of the tap's band-pass filter. Low centers give dark, dubby echoes; high ones thin, telephone-like repeats that stay clear of the dry sound.",
            pan: 'Where this tap sits between left and right. Spreading taps across the field gives wide, bouncing echoes.',
            pingPong:
                'Bounces the repeats of this tap between its position and its mirror image, so each echo jumps to the other side.',
            tapOn: 'Switches this tap on or off, to hear it alone or the mix without it.',
            tapFilter:
                "The selected tap's band-pass filter. Drag sideways for the frequency, up to narrow it; the wheel sets its level.",
        },
    },
    chorus: {
        overview:
            'A chorus mixes the sound with slightly delayed copies whose delay slowly moves, so they drift in pitch. It sounds like several players or singers in unison: wider, thicker and shimmering. It is a classic on guitars, synth pads and backing vocals.',
        display:
            "Each voice's delay over two LFO cycles. Drag the node up for depth and sideways for rate; its ring sets the base delay.",
        controls: {
            voices: 'How many modulated copies play with the dry sound. More voices give a thicker, lusher ensemble.',
            wetHighCut:
                'A high cut on the voices only. Darker voices blend behind the dry sound; brighter ones shimmer more noticeably.',
        },
    },
    phaser: {
        overview:
            'A phaser sweeps notches through the spectrum, giving a swirling, whooshing movement; a flanger does it with a comb filter of many evenly spaced notches, for a jet-plane sweep. Feedback makes both more intense, and a stereo offset makes them circle around you.',
        display:
            "The response where the LFO is now, the right channel thin. Drag the node sideways for the sweep's center and up for feedback; its ring sets the depth.",
        controls: {
            mode: 'Phaser sweeps a few all-pass notches, a soft, swirling sound. Flanger sweeps a comb filter of many notches, a sharper, metallic jet sound.',
            lfoShape:
                'The waveform of the LFO that sweeps the effect. Sine slows down at the ends of its sweep, lingering at the extremes; triangle moves at a constant speed for an even sweep.',
            stages: 'How many all-pass stages the phaser uses. Every two stages add one notch: more notches give a richer, more pronounced sweep.',
        },
    },
    pitch: {
        overview:
            'The pitch shifter transposes the sound up or down, or shifts every frequency by a fixed amount. Transposing keeps harmonics in tune: use it for harmonies, octave effects or tuning. Frequency shifting breaks harmonic relationships for metallic and robotic sounds.',
        display:
            'Where each harmonic of the sound lands after shifting. Drag the node sideways for the interval and up for the mix; its ring sets the feedback.',
        controls: {
            mode: 'Pitch transposes by semitones, keeping harmonics in tune, like singing higher or lower. Frequency moves every partial by the same number of hertz, for inharmonic, bell-like or robotic effects.',
        },
    },
    distortion: {
        overview:
            'Distortion drives the signal into hard clipping for overdrive, distortion and fuzz, the sound of rock guitar amps and pedals. Bit crushing degrades the digital resolution for lo-fi grit. Tone controls before and after shape what the distortion emphasizes.',
        display:
            'The tone shaping over the input and output spectra. Drag the Low Cut and Tone lines.',
        controls: {
            style: 'The kind of distortion. Overdrive is a warm, mid-forward pedal sound; distortion clips firmly with odd harmonics; fuzz clips hard and lopsided for a buzzing tone; crush lowers the bit depth and sample rate for lo-fi grit.',
            transfer:
                'The transfer curve at the drive, with dots where the signal reaches. Drag up or down for drive; the wheel sets the bias.',
        },
    },
    vinyl: {
        overview:
            'Vinyl & Tape adds the character of analog media: the wow and flutter of motors and belts, warped records, saturation, noise, crackle and the narrowed bandwidth of a worn medium. Use it for lo-fi, nostalgic or vintage sounds, from a subtle warmth to an old, battered record.',
        display:
            'The worn bandwidth over the input and output spectra. Drag the node sideways for age and up for saturation; its ring sets the stereo width.',
        controls: {
            mode: 'Vinyl gives off-center wow, surface noise, clicks and pops. Tape gives drifting wow, a head bump in the bass, hiss and dropouts.',
            machine:
                'The medium turning, with its warps, and the pitch bends of wow, flutter and warp.',
            width: 'The stereo width of the medium. Old records and tapes are often narrower than modern recordings.',
        },
    },
};
