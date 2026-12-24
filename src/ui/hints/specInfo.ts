import type { SpecKey } from '../../shared/effects';

/**
 * What every knob and fader parameter does and what it is good for, in a few sentences. An effect
 * whose use of a parameter differs tells its own story in `EFFECT_TEXTS`.
 */
export const SPEC_INFO: Record<SpecKey, string> = {
    frequency:
        'The center of the selected band, from the deep bass at 20 Hz to the top of hearing at 20 kHz. Sweep it with some gain to find where a sound lives: boom sits low, honk in the middle, hiss and air at the top. Once found, boost or cut it there.',
    gainDb: 'How much the selected band raises or lowers its frequencies. Small cuts of a few dB usually sound more natural than big boosts. Cut what bothers you first, then boost what is missing.',
    q: 'How wide the selected band is. A low Q touches a broad, gentle region, good for tonal shaping; a high Q is a narrow notch, good for removing a single ringing tone or hum.',
    outputDb:
        'The level of what comes out of the effect, beside a meter of it. Match it to the level without the effect, by bypassing it now and then, to judge the sound rather than the loudness.',
    satLevelDb:
        'The level of the selected band after its saturation, to balance it against the others.',
    thresholdDb:
        'The level above which the compressor starts to turn the signal down. The lower it is, the more of the audio gets compressed. Watch the gain reduction meter: a few dB on peaks evens things out, a lot squashes them.',
    ratio: 'How strongly the signal is turned down above the threshold. At 2:1 every 2 dB over the threshold comes out as 1 dB; at 20:1 the compressor acts almost like a limiter. Gentle ratios glue, high ratios control.',
    kneeDb: 'How gradually compression begins around the threshold. A hard knee (0 dB) clamps down at once, which is audible and punchy; a soft knee eases in, which is smoother and more transparent. Soft knees suit voices and whole mixes.',
    attackMs:
        'How fast the compressor reacts once the signal goes over the threshold. Fast attacks catch every peak but dull the snap of drums and plucks; slower attacks let the initial hit through, keeping punch. Around 10 to 30 ms is a good start for music.',
    releaseMs:
        'How fast the compressor lets go once the signal falls back below the threshold. Too fast and the level pumps and distorts on bass; too slow and the compressor never recovers between notes. Set it so the gain reduction meter moves with the music.',
    makeupDb: 'Restores level lost during compression.',
    mix: 'Blends the processed signal with the dry one. Below 100% you get parallel processing: heavy compression or saturation mixed under the original keeps its natural transients and adds density. Many engineers prefer this to processing the whole signal gently.',
    sidechainHpHz:
        'Filters the low end out of what the detector listens to, not out of the audio itself. Without it, a kick drum or bass makes the effect react to everything and pump. Raising it to 100 or 150 Hz lets the effect respond to the rest of the mix.',
    sidechainLpHz:
        'Filters the high end out of what the detector listens to, not out of the audio itself. Lowering it to 100 or 150 Hz makes the effect follow the kick and bass while still acting on the whole signal, for pumping in time with the beat.',
    inputDb:
        'Drives the signal into the limiter. Every dB of gain above the ceiling becomes a dB of limiting, so the music gets louder while peaks stay put. Push gently: beyond a few dB of reduction the sound flattens and loses its life.',
    ceilingDb:
        'The highest level the output may reach. Nothing gets past it, which protects against clipping. A ceiling of -1 dB leaves room for the small overshoots that conversion and streaming codecs add.',
    limiterReleaseMs:
        'How quickly the limiter lets go after a peak. Short releases sound louder but can distort low notes; long releases are cleaner but can duck the music audibly after a big hit. Around 50 to 100 ms suits most material.',
    lookaheadMs:
        'How far ahead the limiter looks, delaying the audio by this much so it can turn down before a peak arrives. More lookahead gives gentler, cleaner limiting of sharp transients. The latency is compensated when you bypass, so timing never shifts.',
    crossover:
        'The frequency where one band hands over to the next. Linkwitz-Riley filters split the signal so the bands add back up flat when nothing is processed. Place crossovers between the instruments you want to treat separately, such as bass and vocals.',
    cutoff: 'The frequency where the filter starts to work. A low-pass lets what is below through and removes what is above, a high-pass the reverse. Sweeping the cutoff is the classic filter move in electronic music.',
    filterQ:
        'Emphasis at the cutoff frequency. Low values give a smooth, neutral filter; high values make it whistle and ring, which sounds vocal and synthetic. Sweep a resonant filter to hear the effect most clearly.',
    driveDb:
        'Pushes the signal into the filter harder, adding warmth and grit like an analog circuit. A little thickens the sound; a lot makes it growl. Combine it with resonance for aggressive synth tones.',
    lfoRate:
        'How fast the LFO moves the cutoff up and down. Slow rates give gradual sweeps over several seconds; fast rates give a wobble or tremolo-like pulse. Try matching it to the tempo of the music.',
    lfoDepth:
        'How far, in octaves, the LFO moves the cutoff around its setting. At zero the filter stands still. One or two octaves give a clear, musical sweep; four octaves cover most of the audible range.',
    deessFrequency:
        'Where the de-esser listens for sibilance. The harsh "s" and "t" sounds of a voice typically sit between 5 and 8 kHz, lower for deep voices, higher for bright ones. Sweep it with Listen on to find the spot where the s sounds jump out.',
    deessThresholdDb:
        'How loud sibilance has to be before the de-esser reacts. Lower it until only the sharp s sounds trigger reduction, not every word. Too low and the voice starts to lisp.',
    rangeDb:
        'The most the de-esser turns sibilance down. A few dB tames harshness and stays invisible; large values can make the voice sound dull or lispy. It limits the effect even when the sibilance is very loud.',
    deessReleaseMs:
        'How quickly the de-esser recovers after an s sound. Short releases affect only the sibilant itself; long ones can dull the vowels that follow. Keep it short for natural speech.',
    levelerTargetLufs:
        'The loudness the leveler aims for, in LUFS, the unit broadcasters and streaming services use. Quiet passages are lifted towards it and loud ones lowered. -18 to -16 LUFS suits speech and most listening; -14 is typical of streaming.',
    levelerResponse:
        'How many seconds the leveler takes to follow a change in loudness. Long responses ride the level gently, like a careful engineer at the fader, and keep the music breathing. Short ones level more tightly but can pump.',
    levelerFastResponse:
        'In fast mode, how many milliseconds the leveler takes to react. It then behaves like a compressor that also lifts quiet sounds. Useful for dialogue with big jumps in level, such as quiet speech between loud scenes.',
    maxBoostDb:
        'The most the leveler may raise the level. Limiting it stops quiet passages, pauses and noise from being pulled up too far. Increase it for very quiet sources.',
    maxCutDb:
        'The most the leveler may lower the level. Limiting it keeps loud passages from being flattened completely. Increase it for sources that are much too loud at times.',
    levelerGateLufs:
        'Below this loudness the leveler stops adjusting and holds its gain. It keeps silence, room tone and noise between sentences from being lifted. Raise it if pauses get louder; lower it if quiet parts are left alone.',
    utilityGainDb:
        'A clean volume change, from muting -60 dB up to +36 dB. Use it to balance levels in the chain, feed an effect at the level it likes best, or bring a quiet tab up. No coloration is added.',
    pan: 'Moves the sound between left and right. At the center both sides play equally; fully to one side, only that side plays. Panning separates sounds and gives a mix width.',
    width: 'The stereo width. At 100% the sound is unchanged; at 0% it is mono, and above 100% the difference between left and right is exaggerated for a wider image. Too much width can sound hollow and disappear when played in mono.',
    boostDb:
        'How much the low shelf raises the bass. A few dB adds weight to thin audio; more gives a club-like thump. Very large boosts can overload small speakers, so keep an eye on the output.',
    bassFrequency:
        'Where the bass boost starts. Around 60 to 80 Hz targets the sub-bass felt more than heard; 100 to 200 Hz adds body that small speakers can play. Choose by what you listen on.',
    harmonics:
        'Adds overtones of the bass, so it is heard even on speakers too small to reproduce the fundamental. Your ear fills in the missing low note from its harmonics. Raise it for laptops and phones.',
    masterDb:
        "The rack's overall level. The input gain sets how hot the tab's audio enters the effects, the output gain how loud it leaves. Keep the input out of the red and use the output to match loudness when bypassing.",
    branchGainDb:
        'The level of this branch or tap in the mix. Lower it to blend the branch in more subtly; raise it to bring it forward. Balancing branches is the core of parallel processing.',
    branchWidth:
        'The stereo width of this branch alone. Narrowing it to mono keeps low or central elements focused; widening it spreads ambience and effects. Different widths per branch give depth to the image.',
    tilt: 'Tilts the display upwards towards the high frequencies, in dB per octave. Music naturally has less energy at the top, so without a tilt the highs look weak. 4.5 dB per octave shows a balanced mix as roughly flat.',
    smoothing:
        'Averages the display over time. Low smoothing shows every flicker of the spectrum; high smoothing shows the overall tonal balance. Increase it to judge a mix, lower it to catch short events.',
    analyzerRange:
        'How many decibels the vertical scale spans. A smaller range shows detail in the loud part of the spectrum; a larger one reveals quiet details and the noise floor. 96 dB covers the range of CD audio.',
    floorDb:
        'The level drawn as black at the bottom of the color scale. Raise it to hide noise and see only the clear parts of the sound; lower it to inspect quiet details and the noise floor.',
    spectrogramCeilingDb:
        'The level drawn in the brightest color. Lower it to make quieter sounds glow; raise it if everything looks saturated. Together with the floor it sets the contrast of the picture.',
    persistence:
        'How long the trace stays on the scope. Short persistence shows the immediate motion of the signal; long persistence paints its overall shape over time, which shows the stereo image better.',
    gateThresholdDb:
        'The level the signal must exceed for the gate to open. Set it above the noise and bleed, and below the quietest notes you want to keep. The gate then silences everything between the sounds.',
    gateRangeDb:
        'How far the gate turns down the signal while closed. Full range silences it; a modest range, such as 10 to 20 dB, just lowers the noise and sounds more natural. Natural-sounding gates rarely close all the way.',
    gateAttackMs:
        'How fast the gate opens. Very fast attacks keep the snap of drums but can click; slower ones fade in smoothly, good for pads and voices.',
    holdMs: 'How long the gate stays open after the signal falls below the threshold. Hold stops it from chattering open and shut on decaying notes. Set it to roughly the length of a note or syllable.',
    transientAttack:
        'Strengthens or softens the start of each hit. Positive values add punch and snap to drums and plucks; negative values push them back for a softer, more distant sound. Unlike a compressor it works the same at every level.',
    transientSustain:
        'Strengthens or reduces what follows each hit: the ring of a drum, the tail of a note and the room around it. Positive values add body and ambience; negative values make the sound tight and dry.',
    transientSpeedMs:
        'How quickly the detector reacts to an attack. Short times catch only the very front of a hit, such as a stick on a snare; longer times treat more of the onset as attack.',
    transientReleaseMs:
        'How long each hit is counted as sustain after its attack. Short lengths affect only the near tail; long lengths reach into the room and the decay of notes.',
    transientFocusHz:
        'Filters the low end out of what the detector listens to, not out of the audio itself, so the shaper ignores low hits. Raising it keeps a kick or busy bass from triggering the attack and the sustain, leaving snares and hi-hats.',
    gateReleaseMs:
        'How fast the gate closes once the hold time is over. Short releases cut the sound off abruptly; long ones let notes fade naturally. Too long and noise stays audible after each sound.',
    hysteresisDb:
        'How far below the threshold the signal has to fall before the gate closes again. Without hysteresis, a signal hovering at the threshold makes the gate flutter. A few dB keeps it steady.',
    denoiseReductionDb:
        'The most the denoiser lowers the noise by. Moderate values, around 10 to 15 dB, remove noise without artifacts; very high values can leave a watery, metallic sound behind. Listen to the removed part to check.',
    denoiseThresholdDb:
        'How far above the noise floor a frequency must rise to count as wanted sound. Higher values remove more noise but may also take quiet details; lower values are safer but leave more hiss.',
    denoiseSmoothing:
        'Smooths the reduction over time and frequency. More smoothing avoids the bubbly, chirping artifacts known as musical noise. Less smoothing is more precise on fast material.',
    satDriveDb:
        'How hard the band is driven into the saturation curve. Low drive warms the sound subtly; high drive adds rich harmonics, then clear distortion. The heat bars in the display show how far each band goes.',
    satDynamics:
        'Makes the saturation follow the level. Positive values saturate the loud parts more and leave quiet parts clean; negative values do the reverse, adding density to quiet passages. Zero is a fixed curve.',
    satTone:
        'Tilts the tone of the band before saturation, darker or brighter. Brightening first brings out harmonics at the top; darkening first gives a rounder, thicker saturation.',
    targetLufs:
        'The loudness target the meter compares against. Streaming services normalize to around -14 LUFS, broadcast to -23 or -24. The readings show how far the audio is from the target.',
    resets: 'How many times the measurement has started over.',
    reverbPredelayMs:
        'A gap before the reverb starts. In a real room it is the time before the first reflections arrive; a longer predelay keeps a voice or instrument clear in front of its reverb. 10 to 40 ms is typical.',
    reverbSize:
        'How large the simulated space is. Small sizes sound like a booth or room; large sizes like a hall or cathedral. Size and decay together set the character of the space.',
    reverbDecayS:
        'How long the reverb takes to fade away. Short decays add a sense of space without clouding the mix; long decays create lush, washed-out atmospheres. Match it to the tempo so tails do not blur the beat.',
    reverbDampingHz:
        'Above this frequency, the reverb fades faster, as in a real room where soft furnishings absorb highs. Lower damping gives a dark, warm reverb; higher damping a bright, airy one.',
    reverbBass:
        'How long the low frequencies ring compared with the mids. Above 1 the bass lingers, warm and big; below 1 it fades quicker, keeping the low end clean.',
    diffusion:
        'How densely the echoes blend into a smooth tail. Low diffusion lets individual echoes be heard, a grainy and rhythmic sound; high diffusion gives a dense, smooth wash.',
    modulation:
        'Gently moves the reverb tail in pitch and time. It breaks up metallic ringing and gives the tail a lush, chorus-like movement. Too much can sound seasick on sustained notes.',
    early: 'The level of the early reflections, the first echoes off nearby walls. They tell the ear the size and shape of the room. More early sound places the source in a definite space; less gives an ambient wash.',
    wetLowCut:
        'Removes the low end from the effect only. Reverb and echoes on bass make a mix muddy; cutting them below 100 to 300 Hz keeps it clean and focused.',
    wetHighCut:
        'Removes the highest frequencies from the effect only. A darker effect sits behind the dry sound and feels natural; a bright one is more noticeable and sparkly.',
    wetMix: 'How much of the effect is added to the dry signal. A little adds space without being noticed; a lot puts the sound far back in the room. On a whole mix, less is usually more.',
    blendMix:
        'Balances the dry and the effected signal. At 50% both play equally, giving the classic, strongest effect. Lower values add movement subtly; 100% gives only the processed sound.',
    delayTimeMs:
        'The time between the sound and its echo. Short times thicken the sound; longer ones give distinct, rhythmic repeats. Times that match the beat, such as 375 ms at 120 BPM for dotted eighths, keep echoes in the groove.',
    feedback:
        'How much of each echo is fed back to repeat again. Low feedback gives one or two repeats; high feedback lets echoes trail on for a long time. Very high values build into a self-sustaining wash.',
    bandwidth:
        "How wide the tap's band-pass filter is, in octaves. Narrow bands give thin, telephone-like echoes that stay out of the way of the dry sound; wide bands keep the echoes full.",
    delayModulation:
        'Lets the delay times drift slowly, like an old tape machine. It softens the echoes and gives them a gentle pitch wobble, which sounds warm and less digital.',
    tapDrift:
        'How much this tap follows the global drift. At 100% it drifts as set; at 0% it stays steady, and up to 200% it drifts twice as much. Different drifts per tap make the echoes feel alive.',
    chorusRate:
        'How fast the voices move in pitch. Slow rates give a gentle shimmer; faster rates a more obvious wobble or vibrato. Around 0.5 to 1 Hz is the classic chorus.',
    chorusDepth:
        'How far the voices move. Small depths thicken the sound like several players in unison; large depths make it swirl and detune noticeably.',
    chorusDelayMs:
        'The base delay of the voices. Short delays, under 10 ms, give a flanging, metallic color; longer ones, 15 to 30 ms, sound like a doubled performance.',
    signedFeedback:
        'Feeds the effect back into itself for a stronger, resonant sound. Positive and negative values emphasize different frequencies: a whistle or a hollow tone. High values make the effect very intense.',
    spread: 'How far the voices are spread across the stereo field. At zero they sit in the middle; at 100% they spread from left to right, making the sound wide and immersive.',
    phaserRate:
        'How fast the notches sweep. Slow rates give a gentle, swirling sweep; fast ones a bubbly, vibrato-like warble.',
    sweepDepth:
        'How far the notches sweep around the center frequency. Shallow depths shimmer gently; deep sweeps travel across the spectrum dramatically.',
    phaserFeedback:
        'Feeds the effect back into itself, sharpening the notches into resonant peaks. Higher values make the phaser more intense and vocal; positive and negative values color it differently.',
    stereoPhase:
        'Offsets the LFO between left and right. At 0° both sides sweep together; at 90° or 180° they move apart, so the effect swirls across the stereo field.',
    phaserFrequency:
        'The center frequency around which the notches sweep. Low settings work on the body of a sound; high settings on its brightness and air.',
    flangerDelayMs:
        'The base delay of the flanger. Shorter delays move the comb filter higher, giving a thin, jet-like sweep; longer ones move it lower, for a deeper, hollow sound.',
    stereoizerAmount:
        'How loud the invented side signal is. A little opens up a mono recording; a lot sounds very wide, but hollow on headphones and up to twice as loud in places. The mono sum stays the same at any amount.',
    stereoizerDelayMs:
        'How far the side signal lags behind. Short times color the sound more; longer ones feel more spacious, until clicks and drum hits begin to double above about 25 ms.',
    stereoizerMotion:
        'How far the image drifts on its own. It slides the bands up and down the spectrum, or moves the delays of the other modes, so nothing stays stuck on one side. A little keeps a widened recording alive; a lot swirls. Zero holds it still.',
    stereoizerMotionRate:
        'How fast the image drifts. Slow rates, below about 0.3 Hz, are felt more than heard; faster ones sway audibly and add a touch of chorus. The movement never quite repeats.',
    stereoizerLowCut:
        'Keeps everything below this frequency in the center. Wide bass sounds weak and unfocused, so 100 to 300 Hz is a good place to start.',
    semitones:
        'How many semitones to transpose, up or down by up to two octaves. 12 semitones is an octave, 7 a fifth. Small shifts mixed under the dry signal thicken; large ones create harmony or special effects.',
    cents: 'Fine tuning in cents, hundredths of a semitone. A few cents mixed with the dry signal give a chorus-like doubling; it also corrects a slightly out-of-tune recording.',
    shiftHz:
        'Moves every frequency by this many hertz. Unlike transposing, it breaks the harmonic relationships of the sound: a few hertz gives a beating, phasing effect; large shifts give metallic, robotic tones.',
    windowMs:
        'The length of the pieces of audio the shifter works with. Short windows suit percussive sounds and keep timing tight; long windows suit sustained tones and sound smoother but can smear transients.',
    pitchFeedback:
        'Feeds the shifted sound back to be shifted again, building cascades of rising or falling pitch. Combined with an octave or fifth, it produces shimmering, ethereal textures.',
    pitchSpread:
        'Shifts left and right by different amounts, for a wide stereo image. When transposing, it detunes them by up to 25 cents either way, like a chorus; in frequency mode, it turns the shift of the right channel around until it mirrors the left.',
    distDriveDb:
        'How hard the signal is driven into distortion. Low drive gives a warm overdrive; high drive a saturated distortion or fuzz with long sustain. Use the output level to keep the volume under control.',
    bias: 'Shifts the signal off center before it is distorted, making the clipping asymmetrical. This adds even harmonics, a warmer and more tube-like sound, and at extremes a sputtering, gated fuzz.',
    distToneHz:
        'A low-pass filter after the distortion. Distortion adds many high harmonics, which can sound fizzy; lowering the cut tames them for a smoother, darker sound.',
    distLowCutHz:
        'A high-pass filter before the distortion. Cutting lows first keeps the distortion tight and clear; letting them through gives a big but muddier sound.',
    bits: 'Reduces the bit depth, the number of steps that describe each sample. Fewer bits add a gritty, noisy, lo-fi character, like early samplers and game consoles.',
    downsample:
        'Reduces the sample rate by this factor. It adds aliasing, metallic overtones that do not belong to the music, a classic sound of retro digital gear.',
    wow: 'Slow wobbles in pitch, as from an off-center record or a stretched tape. A little adds a nostalgic, wavering feel; a lot makes the music seasick.',
    flutter:
        'Fast, small wobbles in pitch, as from a worn capstan or motor. It gives a subtle shimmer and roughness that marks tape and old machines.',
    warp: 'Slow pitch bends from a warped record or a stretched tape, repeating with each turn. It makes the sound sag and recover, like a medium that has seen better days.',
    wowRate:
        'How fast the wow repeats. Around 0.5 Hz matches a record at 33⅓ RPM; other rates suggest different machines.',
    flutterRate:
        'How fast the flutter wobbles. Typical tape machines flutter somewhere between 5 and 10 Hz.',
    warpRate: 'How fast the warp comes round again: once per turn of the record or reel.',
    dropoutRate:
        'How often the sound drops out briefly, as when the tape loses contact with the head. Occasional dropouts add realism; frequent ones sound like a damaged tape.',
    saturation:
        'Adds the soft compression and harmonics of analog media. It rounds off peaks and makes the sound feel warmer and thicker.',
    noise: 'The level of the background noise: hiss for tape, surface rumble for vinyl. A little makes the effect believable; a lot makes it sound old and worn.',
    crackle:
        'The amount of clicks and pops from dust and scratches. Sparse crackle evokes a cozy old record; dense crackle sounds like a badly worn disc.',
    age: 'How worn the medium is. Older media lose their highest and lowest frequencies, so the sound becomes narrower, softer and further away.',
};
