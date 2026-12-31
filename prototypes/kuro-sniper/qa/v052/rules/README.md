# Wind and forest-duel rules — 0.5.2

The stage now samples a seeded prevailing crosswind once per attempt. Gusts vary its speed without reversing direction. `windBearingDeg` is the direction of screen drift (90° right / 270° left), not a full meteorological simulation. All projectile coefficients are still frozen at the trigger; daily fixed seeds reproduce the weather.

Normal forest rules:

- Initial eight-second observation interval. Covered players are not acquired and can still observe the NPC's normal glint/exposure pattern.
- One selected `paintThreat` with a visible 1.65-second acquisition warning; a new launched capsule then takes 1.35 seconds to reach the player. A new peek therefore offers approximately three seconds, including visible flight, rather than a queued instant hit.
- One incoming capsule at a time; 4.8-second global recovery after a volley. Hiding, being tagged, or losing the player to cover cancels pending acquisition.
- Targets are selected early enough in their existing exposure window to permit a response. Hidden NPCs never fire from an expired threat. Exposure phases are not artificially prolonged.
- Body accuracy is 50%: a miss is a real lateral projectile ending 1.25–2.1 m away, with no health damage. Lens contamination remains an independent 50% chance only after an actual hit, with the existing normal-density cap and anti-flood interval.
- Cover cancels acquisition, not an already flying capsule. Rapid cover toggles do not grant invulnerability if the player exposes themselves again in front of an airborne hit.

Expert retains a shorter 0.7-second acquisition, 0.9-second enemy flight, 1.8-second recovery, 85% body accuracy and heavy lens contamination, alongside the existing +30% distance. Camouflage still changes whether the player is detected (one seeded decision per acquired volley) and extends acquisition.

APIs for the HUD: `paintThreat` contains targetId, remaining/duration/fireAt and sourceX/Y/Z; `peekGraceRemaining` is read-only. `paint-warning` and `paint-fire` events include the actual source coordinates. `paint-fire` supplies frozen from/to/willHit; `paint-miss` and `paint-dodge` provide the actual endpoint.

Verification: 84 automated tests pass, including the rules and the separate physical-reticle/advice checks. Eight new rule tests cover stable gusts across 210 seconds and several seeds/stages, the actual reaction interval, glint observation from cover, cancellation, real misses, recovery cadence, and no-gear moving-duel completion through five integrated trajectories. The latter uses .55 seconds of preparation and .4 seconds before returning to cover; both Standard and Expert finish with health 3, ammo 7 and reserve 24. It does not call resolve(), quiet/freeze or alter targets/ammunition. This is a rule-controller proof of possibility, not human balance/fun certification.

The separate actual-input browser pilot uses read-only QA telemetry for aim but changes the game only through pointer/keyboard/UI input. The candidate run in `../duel-input-candidate/report.json` completes five physical hits with health 3, ammo 8 and reserve 23 after an ordinary reload. It checks remembered 10× zoom through ADS, cover, weapon reload, retry, and page reload, and preserves the base aimed point through stance changes. Its art is a development candidate, not an approved release visual.
