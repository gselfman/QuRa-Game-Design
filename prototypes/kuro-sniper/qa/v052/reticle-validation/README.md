# Reticle and feedback validation — development candidate 0.5.2

Run `node --test tests/reticle-advice.test.mjs` for 15 deterministic tests. Known target-plane geometry, changing FOV and lens diameter, wind speed/time²/ammunition coupling, and signed metre marks are checked independently of viewport decorations. The high-zoom precision tests found and guard a real defect where 0.15 MIL/metres was displayed as 0.1/0.2; the production formatter now retains two decimals.

The same suite checks seven locale directions and units, hit/safety precedence, the advice deadband, and hidden-opponent privacy. An unsolved hidden paintball target is never used as a miss reference; when every opponent is hidden, the player receives a search instruction without coordinates. A known actual hit may retain its own numeric arrival snapshot without exposing another hidden opponent.

`node tools/reticle-svg-qa.mjs` additionally parses generated markup as SVG XML and renders it in a fresh Chrome document. `report.json` records 144 FOV/range/lens combinations, 6,626 finite browser geometry boxes and no parse/runtime errors. `reticle-grid.png` is a synthetic scale preview, not a game screenshot or visual-approval claim. The actual game CSS is deliberately not copied into this pure-output check.

The full project test run is saved in `../rules/unit-tests.txt`: 84 tests pass. Browser control evidence for the forest duel is separate in `../duel-input-candidate/`; its read-only telemetry supplies aim positions, so completion demonstrates physical/control correctness rather than human discovery or fun.
