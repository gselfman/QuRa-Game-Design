# Live flight-camera verification — 0.5.1

Commands executed on the current source, Headless Chrome / actual WebGL on this Mac:

```
KS_QA_URL=http://127.0.0.1:5192/?qa=1 /opt/homebrew/bin/node tools/muzzle-exit-probe.mjs
KS_QA_URL=http://127.0.0.1:5192/?qa=1 /opt/homebrew/bin/node tools/flight-camera-qa.mjs
```

Five scenarios passed:

1. Actual Space firing path creates the camera at shot time zero, with the projectile exactly at the physical origin and no target already solved. The live rotating projectile travels the same analytic trajectory used by GameCore; the recorded maximum error is zero. The first-level flight advanced through **106 distinct positions in 106 rendered samples**, rather than a dozen visibly stepped fixed-timestep positions. One ammunition unit was spent and the actual target was resolved once. The normal camera was restored afterwards.
2. A deliberately offset shot missed, continued visibly past the target plane, displayed an actual crossing marker and reference line, and gave the measured leftward correction for the next shot.
3. A synthetic mid-flight pause held physical time, projectile point, camera position and ammunition; resuming resolved the single shot normally.
4. The actual Skip button dismissed the camera while the one physical shot continued and hit.
5. Space during flight skipped instead of consuming another round.

Exact time-zero screenshots for levels 1, 2 and the forest paintball bonus confirmed the muzzle proxy points along the actual shot direction after correction of the 180-degree look-direction mismatch. The muzzle is aligned from the imported prop's baked front vertices, rather than a guessed fixed length.

`flight-camera-report.json` and `muzzle-exit-probe.json` contain the measurements and actual screenshot paths. Both successful runs recorded zero JavaScript/HTTP errors. Prior interrupted or assertion-development runs were replaced by the successful rerun reports; no claim was made that a hot-reload interruption was a game failure.

Test fixture limits: synthetic quiet targets disable wind and sway in gated QA; they do not prove human balance or fun. Ordinary keyboard/button firing and skipping paths were used. The pause check writes the core pause state through gated QA because the cinematic intentionally hides normal pause controls. This is not a physical-device performance certification.
