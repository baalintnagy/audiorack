/**
 * The stories of the rack's own controls, by `data-info` key. A key may be qualified by the kind
 * of group whose panel it is in, as `parallel.display`, to tell that group's version.
 */
export const UI_INFO: Record<string, string> = {
    capture:
        'Starts or stops processing the audio of this browser tab. While it runs, everything the tab plays passes through the rack, and you hear the result instead of the original. Stop it to hear the tab untouched again; your settings stay as they are.',
    captureDemo:
        'Plays a demo signal through the rack, so you can try the effects without a tab to process. In the extension, this button processes the audio of the current tab instead.',
    scope: 'Chooses which rack this tab uses. This tab gives it a rack of its own, started from a copy of the shared rack, so changes here leave other tabs alone. All tabs makes it follow the rack shared by every tab set to it: a change made in one is heard in all of them.',
    audioFile:
        'Plays an audio file from your computer through the rack. Handy for trying effects on a song or recording you know well, or for preparing settings before you use them on a tab.',
    copyStack:
        'Copies the whole rack: its effects with all their settings, which are on or off, the pinned panels and whether the tab is processing. Paste it into another tab to give it exactly the same sound.',
    pasteStack:
        'Replaces this rack with the one copied last, here or in another tab, including its pinned panels and whether the tab is processing. Copy first, then paste where you want the same setup.',
    layoutStacked:
        'Shows every pinned panel one below another, as in the side panel. Pin the panels you work with most, so you can adjust several effects together without switching between them.',
    layoutRow:
        'Shows every pinned panel side by side in a row that scrolls sideways. On a wide screen you can see a whole chain at once and follow the signal from left to right.',
    dock: 'Moves the rack into the browser side panel, where it stays beside the page while you browse. The side panel shows the panels stacked.',
    resetOrder:
        'You moved panels out of chain order. This puts the panels back in the order of the effect chain, so they read like the signal flows.',
    popOutWindow:
        'Opens the rack in a larger window of its own. There the panels have more room, and you can lay them out side by side or stacked.',
    bypassAll:
        'Bypasses the whole rack: the audio plays as if no effects were there, while all settings stay as they are. Switch it back and forth to judge whether your processing really improves the sound. Match the levels for a fair comparison: louder nearly always seems better.',
    presets:
        'Presets store the whole rack: its effects, their settings, the pinned panels and the panel order. Pick a ready-made one as a starting point, or save your own to come back to it later.',
    savePreset:
        'Saves the current rack as a preset under a name you choose. It keeps every effect and setting, the pinned panels and their order.',
    exportRack:
        'Saves the rack to a file on your computer. Use it to back up your settings, move them to another browser or share them with someone else.',
    importRack:
        'Loads a rack from a file exported earlier, replacing the current one. Files from other people work too.',
    addEffect:
        'Adds an effect, an analyzer or a routing group to the chain, after the selected item. The audio flows through the chain from left to right, so the order matters: an EQ before a compressor changes what the compressor reacts to.',
    addToBranch:
        'Adds an effect at the end of this branch. Every branch processes its copy of the signal on its own before the branches are mixed back together.',
    bypass: 'Bypasses this item: the audio skips it, while its settings stay as they are. Switching it on and off is the quickest way to hear exactly what the item does. Its processing delay is kept even while bypassed, so timing never jumps.',
    popOut: 'Opens this panel in a window of its own. You can place it beside the page or on another screen and keep watching it while you work.',
    pin: 'Pins this panel among the stacked panels, so it stays open next to the others. Pin what you want to see or adjust together, such as an EQ and an analyzer.',
    remove: 'Removes this item and its settings from the rack. Removing a group keeps nothing of its branches.',
    grip: 'Drag this handle to move the panel among the stacked panels, or use Alt with the up and down arrows. Only the panel order changes; the audio still flows in chain order.',
    continuous:
        'Chooses what the history displays do with time they did not see, such as while the page was hidden. With gaps, they show that time as empty; continuous, they run on without a break, as if they had watched all along.',
    freeze: 'Holds what the analyzer shows, so you can study a moment in detail. The analyzer keeps measuring meanwhile, and unfreezing shows the current readings again.',
    resetSettings:
        'Puts every setting of this effect back to its default. Useful as a clean starting point when you have lost your way.',
    flatten:
        'Replaces the group with its effects in series, one after another. The branches are no longer mixed; every effect then processes the output of the one before.',
    slotPower:
        'Switches this item on or off directly from the chain, without opening its panel. A bypassed item lets the audio through unchanged.',
    slotMeter:
        'The output level of this item. It shows where in the chain the level rises or falls, and which items are active.',
    masterInput:
        'The level of the audio entering the rack, before any effect. Turn it up for a quiet tab or down for a loud one, so the effects receive a healthy level. Many effects, such as compressors and saturators, react to how loud their input is.',
    masterOutput:
        'The level of the audio leaving the rack, after every effect. Use it to set the final volume, or to match the processed loudness to the unprocessed one when you bypass.',
    inputMeter:
        'The level entering the rack, left and right. The solid bar shows the average level, the thin line the peaks. Red at the top means the signal is clipping.',
    outputMeter:
        'The level leaving the rack, left and right. The solid bar shows the average level, the thin line the peaks. Keep the peaks below 0 dB to avoid distortion.',
    levelMeter:
        'The level, left and right: the solid bar shows the average, the thin line the peaks.',
    reductionMeter:
        'How much the effect turns the signal down right now, in dB. Occasional dips are controlled peaks; a constantly deep reading means heavy processing.',
    'parallel.effect':
        'A parallel group sends the signal down several branches at once and mixes them back together. Each branch processes its own copy, so you can blend a heavily compressed or distorted version under the clean one, or combine two effects that would change each other in series.',
    'bandsplit.effect':
        'A band split divides the signal into frequency bands and sends each band down a branch of its own. Effects in a branch work only on that range: you can widen the highs while keeping the bass mono, or distort only the mids.',
    'parallel.display':
        "The branches with their levels and positions. Drag a branch's node up for its level and sideways for its pan; the wheel sets its width. Right-click a branch to hear it alone.",
    'bandsplit.display':
        "The bands across the spectrum. Drag the crossover handles to move the band edges, and a band's node up for its level and sideways for its pan. Right-click a band to hear it alone.",
    branchInput:
        'What the branches receive. Same sends the whole signal to every branch, for parallel processing; bands gives each branch one frequency band, turning the group into a band split.',
    branchInvert:
        'Flips the polarity of this branch. Where branches carry similar sound, inverting one cancels what they share and leaves only the difference, a useful trick to hear exactly what an effect adds.',
    branchMute: 'Silences this branch. A quick way to hear what the branch contributes to the mix.',
    branchSolo: 'Plays only the soloed branches, so you can hear and adjust one branch on its own.',
    addBranch:
        'Adds another branch to the group. Each branch receives its own copy of the signal, processed by the effects you drag into it.',
    'bandsplit.addBand':
        'Adds a band by splitting the widest one in two. Every band gets a branch of its own for effects.',
};
