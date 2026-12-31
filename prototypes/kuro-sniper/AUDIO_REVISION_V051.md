# QuRa audio revision 0.5.1

Implemented source: `src/audio.ts`. Asset provenance and byte hashes: `public/assets/audio/v051/audio-manifest-v051.json`. Runtime evidence: `qa/v051/audio-runtime.json`. Reproducible isolated-browser check: `tools/audio-revision-qa.mjs` (`QURA_AUDIO_QA_URL` selects a development server).

## New audio

- Ten 18-second peaceful scenic cues, each a different movement of an original 180-second Sound-generated instrumental suite. Level11 has a separate original36-second restrained tactical/paintball theme. Current level chooses its cue; at most three decoded theme buffers remain resident.
- Original32-second Sound-generated natural wind/leaves/birds/insects loop. Old synthetic two-note bird sequence is removed.
- Original Sound-generated first-level spring-airgun and second-level bolt-action shot/mechanism clips. Attacks are trimmed to the observed transient rather than playing the source's leading silence. The bolt rifle has separate open/casing/close samples.
- Remaining five weapon profiles retain original synthesis with sharp noise transients, low pressure body and different mechanical/tail parameters. They are game sound designs, not verified recordings of exact commercial firearm models.
- Cartoon descending miss sound, pitched target ping, cash tune, round/win tune and legacy synthetic glamour jazz have been removed from runtime. Hit feedback is a dense dry strike, chain rattle and timber release; a miss has a material/dust impact rather than a melody.
- Continuous camera-flight air texture starts and fades with `setBulletCam`; it does not duplicate the shot crack.

## Physiology and controls

`setLevelTheme(levelId, mode)` selects the scene cue. `updatePhysiology(pulse, holding, breath, active)` controls respiration. `tick` alone schedules the low53/47Hz two-part heartbeat using the same `time*pulse/60` phase as the visual sway. Heartbeat levels are deliberately low. Respiration is smooth filtered turbulent air with an inhale/exhale envelope: quiet slower breathing at72BPM and faster/stronger breathing at120BPM. Holding breath stops the scheduled respiration sources immediately; heartbeat remains. Pause/mute/camera states stop or suppress the corresponding sources. Master/music controls, first-gesture AudioContext unlock, source tracking and loop crossfade remain supported.

## Verification

Five isolated Chrome checks passed with zero JS errors and zero failed HTTP requests:

1. Context user-gesture unlock, new theme/nature and first-two-weapon sample decoding and actual looping source creation.
2. All11 cue selections use their own decoded buffer, loops play, decoded theme cache never exceeds3.
3. All7 weapon profiles render non-silent and below full scale. First2 use generated clips. Hit/miss/round/won/cash/zoom events create zero pitched oscillators.
4. A12-second offline physiology timeline produces3 calm breaths at72BPM and5 stressed breaths at120BPM; stressed RMS is approximately2.6× calm. Holding produces0 breaths while low heartbeat remains.
5. Continuous flight source starts/stops, music fades to0, master mute clears all scheduled sources, restarting restores the music bed with zero load failures.

MP3 measurements after normalization: first peaceful cue18.00s / mean-23.9dBFS / peak-7.4dBFS; paintball36.00s / mean-21.9dBFS / peak-3.2dBFS; nature32.00s / mean-29.2dBFS / peak-6.2dBFS. Export total18files,5,580,197bytes. TypeScript no-emit passed after implementation.

**Subjective listening remains unverified:** the model/tool explicitly does not support audio input. Instrumented playback, duration, level, attack timing, decoding and lifecycle were checked; musical quality, exact instrument adherence and recording authenticity are not claimed. Full generated WAVs and matching continuation files are retained privately outside the public/source tree. No commercial recording, protected tune or game sound was imported.
