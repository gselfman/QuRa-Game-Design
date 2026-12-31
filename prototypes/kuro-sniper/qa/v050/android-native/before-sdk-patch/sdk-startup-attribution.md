# Baseline startup attribution

The three baseline messages belong only to app PID 2517, tag `Capacitor/Console`, thread 2517. They are not global AVD or SystemUI messages:

```text
File:  - Line 6 - Msg: Error injecting safe area CSS: TypeError: Cannot read properties of null (reading 'style')
```

The native bridge injected the script before the WebView root element existed. Capacitor 8.7.2 source: `node_modules/@capacitor/android/capacitor/src/main/java/com/getcapacitor/plugin/SystemBars.java`, `injectSafeAreaCSS` at line 263, baseline statements at lines 284–288:

```javascript
try {
  document.documentElement.style.setProperty("--safe-area-inset-top", "%dpx");
  document.documentElement.style.setProperty("--safe-area-inset-right", "%dpx");
  document.documentElement.style.setProperty("--safe-area-inset-bottom", "%dpx");
  document.documentElement.style.setProperty("--safe-area-inset-left", "%dpx");
} catch(e) { console.error('Error injecting safe area CSS:', e); }
```

The final APK adds a guarded IIFE before these statements. The error handler remains active; later callbacks still apply all four variables. Full-load and rotation runtime checks confirmed the document root and four 0px values. In the repeated cold launch, the exact safe-area message count was zero. Baseline logs are retained in this directory; final logs are one directory above.
