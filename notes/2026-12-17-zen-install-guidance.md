# Zen install guidance added to README (2026-12-17)

Follow-up to `2026-12-17-zen-browser-investigation.md`.

- Conclusion unchanged: no extension code change is needed for Zen; fresh Zen 1.26b
  temp-profile test passes with the current build.
- Added a **Zen Browser** section to `README.md`: temporary load via
  `about:debugging#/runtime/this-firefox` + `manifest.json`, note that temporary add-ons
  disappear on Zen quit, permanent path via AMO signing (unlisted) and Add-ons Manager
  install, and the logged-out "playlist does not exist" behavior.
- Updated README intro/limitations to mention Firefox-based browsers and the logged-out
  symptom. No code files changed.
