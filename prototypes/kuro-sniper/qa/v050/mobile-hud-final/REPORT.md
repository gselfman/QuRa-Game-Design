# Short-landscape HUD correction

Only view changes: `src/mobile.css` compact instrument row and ADS button spacing; `src/expedition-ui.ts` reticle display density. Ballistics, economy, character art and weapons are unchanged. Parent-owned service-worker/update maintenance is included in the candidate separately.

At 776×342 CSS px, before: instrument panel x18,y86,w128,h108.5 overlaps the vitals y161.75..232 by32.75px; the timing hint sits inside the instrument panel. ADS also overlaps Fire by4px. After: instrument panel x18,y80,w147,h42.20; timing y136..152.25; vitals y161.75..232. ADS ends234 and Fire starts242, leaving8px. Breath61×61, Fire77×77, ADS58×58 and Pause44×44 retain full touch targets. Wind speed, bearing, range and earned dollars remain visible.

The reticle keeps the existing angular projection. At≤4× it shows the existing duplex crosshair without dense MIL numbers or minor ticks. Above4×, labels use actual angular positions and adaptive intervals of at least18 CSS px; minor tick density is reduced independently. Measured label spacing:10×18.34px,48×35.23px,144×26.40px. All rendered numeric positions match the unchanged angular transform within0.5px.

Executed checks:776×342,667×375,844×390 and390×844, touch/coarse + low quality; levels2/9/10/11 (16 scenes), real Pause→Quit→Shop controls and scrolling at all4 sizes, plus10×/48×/144× reticles. Zero relevant HUD overlaps, zero horizontal body overflow, primary touch targets≥44px. Additional776×342 RU/DE/FR/ZH on levels2+11 (8 scenes): wind/range/dollars/cover/reload text range boxes stay inside their containers; zero overlaps. The longest translated instrument row ends129.40, before the timing strip starts136. Browser page errors:0.

Evidence: `before-boxes.json`, `after-boxes.json` (passed), `locale-checks.json` (passed), before/after PNGs and `candidate-build.json`. Screens are actual Chrome renderings with QA state control; they emulate CSS dimensions and coarse input, not a physical-device performance measurement.

Candidate: `/private/tmp/qura-v05-mobile-final-dist`,199 files, relative resource prefix`./`, version0.5.0/local-only. Old frozen native candidate is unchanged. Built using `--emptyOutDir`; typecheck and production build pass. Parent performs final offline-upgrade and native-container QA.

Final UI bootstrap correction: `initI18n()` now emits the same existing `languagechanged` event after its initial refresh. Cold ordinary-browser tests (no QA hooks and no manual setLocale) pass for auto-detected EN, saved EN, FR and ZH: initial settings/eye captions, close eye, reopen eye, correct mask state, one initial event per boot. Eight cold screenshots and `cold-locale-checks.json` document this. No further source changes are planned. Final candidate hashes are in `candidate-build.json`.
