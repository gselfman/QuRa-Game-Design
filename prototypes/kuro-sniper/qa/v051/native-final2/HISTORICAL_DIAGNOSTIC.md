# Historical native diagnostic and final evidence boundary

The first intermediate native probe used entry `index-p-zsy4KW.js`, switched
synthetically from a first-level shot straight into the forest immediately on
impact (before its flight camera finished), and captured after only 700 ms / five
scope frames. That diagnostic displayed an incomplete blue view and an
`ОБЗОР undefined` label. The actual command output was inspected and counted
12 native-driver `GL_INVALID_VALUE: glGetProgramiv: Program object expected`
lines, while the JavaScript console collector reported zero. The initial
logical-only smoke criteria were therefore rejected as insufficient.

The provisional `mac-native-smoke.log` / `mac-native-final.png` paths were reused
by a later diagnostic run; the first failing raw files were not retained as
separate files. This note records the observed result and does not claim that
its original screenshot/log are included. The old settled-run copies in the
private staging folder `QA/historical-p-zsy4KW` are a later, successful
intermediate candidate, not the initial failed probe and not final evidence.

The final gate uses the final `index-BzddHEsM.js` payload. It tests a cold forest
scene and a return to the forest after a completed first-level flight camera,
waits for at least 20 real scope render frames, reads actual lens pixels and
requires standard deviation above 8 and finite world/scope view/projection
matrices. It also checks the actual hit, ammunition, minimum zoom, music
playback and renderer isolation. Final source filters nonfinite first-frame
scope-guide projections. A synthetic level switch before camera completion
is not presented as an ordinary reachable UI flow or as a physical-device
certification.

Authoritative final evidence:

- `../native-packaging-final.json`: 218 web files byte-verified in every container;
  actual final macOS runtime and final iPhone Simulator home launch results.
- `mac-native-smoke-final2.log`: current real native runtime measurements,
  scope/lens details, matrices and zero driver/JavaScript errors.
- `mac-native-final2.png`: actual final native forest screen.
- `ios-runtime-v051.json` and `ios-native-home.png`: actual final normal iOS
  Simulator home, with script hash and Simulator shutdown recorded.
- `archive-checks.json`, `archived-payload-checks.json`, `SHA256SUMS.txt`: archive
  CRC, complete current payload byte checks and downloadable artifact hashes.
