# Git init and package check (2026-12-17)

- Initialized repository on user request:

  ```text
  $ git init -b main
  Initialized empty Git repository in /home/jmal/Desktop/youtube-extension/.git/
  ## No commits yet on main
  ```

  No commit was created and no remote is configured.

- Updated `package.json` lint/build `--ignore-files` lists to exclude internal docs
  (`AGENTS.md`, `AGENTS.template.md`, `PLAN.md`, `PROGRESS.md`, `notes`, `tests`,
  `understanding`, `.gitignore`) from the extension package; added `.gitignore` for
  `node_modules/`, `web-ext-artifacts/`, `*.xpi`, `*.zip`.

- Verified lint and build after the script change:

  ```text
  $ npm run lint
  errors 0, notices 0, warnings 1 (KEY_FIREFOX_ANDROID_UNSUPPORTED_BY_MIN_VERSION)
  # exit 0

  $ npm run build
  Your web extension is ready: .../web-ext-artifacts/watch_later_home-0.1.0.zip
  # exit 0

  $ unzip -l web-ext-artifacts/watch_later_home-0.1.0.zip
  7 files: manifest.json, content.js, content.css, icons/icon-{48,96,128}.png
  ```

- Updated `AGENTS.md` §2 to record that the workspace is now a git repository, and
  `PROGRESS.md` Phase 2 to in-progress.
