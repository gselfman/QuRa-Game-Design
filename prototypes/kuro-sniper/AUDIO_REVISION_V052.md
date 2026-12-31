# Audio revision, candidate 0.5.2

Breathing and heartbeat previously sat too low behind ambience, music and the default 0.38 master gain. This revision gives physiology its own volume bus, adds quiet 82–128 Hz heartbeat harmonics for small speakers, raises breath presence and ducks music when aiming.

## Integration

- `audio.setPhysiologyVolume(value)` accepts 0–1, defaults to 0.85 and fades over 60 ms. Zero fully mutes this bus without muting music or effects.
- `updatePhysiology(pulse, holding, breath, active)` remains compatible. Holding breath fades respiration over 35 ms; heartbeat continues. Pause/master mute cancels scheduled voices; resume starts cleanly.
- Call `audio.play("hen-complaint", characterCode)` once on an actual target hit. The equivalent direct API is `henDisgruntled(code)`. The older `play("hit")` now plays only the impact/mechanism, avoiding a double complaint. Requests within 150 ms are coalesced.
- Three healthy, irritated hen performances cycle without extreme voice pitching. Idle/landing clucks use a quieter separate excerpt. A first reaction requested while samples load can wait up to 1.5 s, then expires on pause/stop. There is no cartoon vocal fallback.
- Existing original music is retained. The music bus factor is 0.38 when aiming, 0.72 in active unscoped play and 0.42 during external bullet camera.

## New assets

`public/assets/audio/v052/` contains three 2.7 s mono complaint WAVs, a 1.4 s idle-cluck WAV and a manifest with hashes and provenance. Total WAV size: 838,212 bytes. They were exported from one original Sound-generated effect featuring uneven clucking, a short squawk and feather flutter from a living, unharmed hen. No external recording or protected music was fetched.

The original WAV and matching continuation were saved and size-verified privately outside the project. Signed links, task identifiers, continuation files and private metadata are excluded from distributions. Exports use section cuts, 110 Hz high-pass/9.5 kHz low-pass filtering, level normalization and short fades. Exported peaks are 0.36–0.75; RMS is 0.064–0.071.

## Actual verification and limits

`node tools/audio-v052-qa.mjs` uses Chrome, a user gesture, the current AudioDirector and an isolated historical director for the signal comparison. `qa/v052/audio-runtime.json` records four checks passing, zero JavaScript errors and zero failed HTTP requests:

- New clips decode; three variants cycle; one impact does not double-play.
- At the same master gain, calm physiology RMS is about 5.6× the old mix; held-breath heartbeat is about 4.9×. Stress produces five breath cycles per 12 s versus three at rest. Holding retains pulse while stopping breath.
- A 100 Hz–3.2 kHz speaker-band proxy retains pulse RMS around 0.00144 and breathing around 0.0054. This is a signal proxy, not a physical phone test.
- Independent physiology mute reaches zero while music remains active. Holding fades respiration; master pause/resume stops and restores voices cleanly.

An earlier isolated fixture included an unrelated ambient rustle; `audio-first-isolation.json` is retained as diagnostic history. The final signal comparison suppresses unrelated rustles.

The prescribed audition was attempted, but the host reported that this model cannot receive audio input. Therefore subjective naturalness and listening quality are unverified. Decoding, routing, signal levels, timing, frequency bands and mute behavior are verified. No claim of listening by ear is made.
