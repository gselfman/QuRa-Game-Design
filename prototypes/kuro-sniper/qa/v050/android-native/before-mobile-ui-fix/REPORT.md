# Android native APK smoke — SDK guard applied

These are unmodified native screenshots captured with `adb exec-out screencap -p` from the exact final debug APK, not browser device emulation. The official ARM64 Android API 35 Google APIs Emulator used HVF, host/Metal GPU, 2 cores and1536 MB RAM. Google WebView was 124.0.6367.219. No physical device was tested.

The ordinary UI path was home → Start → ADS → Fire in portrait, accelerometer rotation to landscape, Pause → Main menu → Choose level →2 → ADS → Fire. Touches were trusted CDP input events on visible buttons; no game QA flags or hooks were used. Both shots reduced ammo 18→17 and completed the target. L2 awarded 13 points, +12 XP, +$15. The L2 lens visibly contains the enlarged hen, target and wooden wall/floor. The full lens scene sample has RGB standard deviation 34.580/28.723/22.592; the separate hen and wood samples are recorded in lens-pixel-stats.json. Pixel variance is supporting evidence, not a substitute for visual review.

The Capacitor 8.7.2 SDK startup DOM timing problem was corrected with a small guarded IIFE in SystemBars.java. The patch is applied by the native package postinstall, pinned to the exact SDK version/snippet, idempotent and covered by 7 isolated checks. The compiled guard is present in classes4.dex. Safe-area injection errors fell from 3 to 0; after full load all 4 CSS variables are0px because the WebView already lies within native system bars.

The run is functionally successful with GPU warnings, not a clean graphics certification. PID 3047 app-only logs contain 42 unique Chromium GL_INVALID_FRAMEBUFFER_OPERATION warnings and 1 GL_INVALID_ENUM, each duplicated in Capacitor/Console (84 + 2 total log messages). They remained with the same host/Metal backend and Low graphics setting. No warnings were suppressed; FATAL EXCEPTION count is 0. The game world, scope and both shots worked despite them. Frame rate, subjective audio and physical-device GPU compatibility remain untested.

AVD shutdown was confirmed by emulator process exit 0 and an empty dedicated adb devices list. The task-local ADB 5039 server was stopped. No global installation or user Android profile was modified.

See provenance.json for exact APK/snapshot hashes, screenshot hashes, dimensions and runtime evidence.
