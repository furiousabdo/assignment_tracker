# STUDIÉ

**Your academic life, beautifully organized.**

An offline-first desktop app for students, on macOS and Windows. It brings tasks, assignments, projects, exams, a calendar, focus sessions, notes and analytics into one place. There is no account, no server and no tracking: everything lives in a SQLite database on your own computer.

![Dashboard](docs/images/dashboard.png)

| Matcha Studio | Midnight Muse |
| --- | --- |
| ![Calendar in Matcha Studio](docs/images/calendar.png) | ![Focus Studio in Midnight Muse](docs/images/focus.png) |

## What it does

- **Priorities that explain themselves.** Each task gets a score from 0 to 100, built from deadline, importance, difficulty, time needed and your own boost. You can see the calculation, change the weights, or set a priority by hand (always marked as manual).
- **What should I work on next?** Tell it how much time and energy you have and it suggests one task, with the reason.
- **Tasks** as a list, board, priority groups, calendar or by course, with filters, bulk edits, recurring work, templates and undo.
- **Assignments, projects and exams** with submission tracking, milestones, dependencies, topic checklists and a revision planner that can fill your calendar.
- **Calendar** in month, week, day and agenda views. Drag anything to reschedule it.
- **Focus Studio**, a Pomodoro timer with full screen mode and generated ambient sound.
- **Notes and resources**, in Markdown, linked to courses and tasks.
- **Analytics** calculated only from what you have actually recorded.
- **Six themes**, each in light and dark, plus your own accent, fonts, density, corners and wallpaper.

Press `Ctrl K` (or `Cmd K`) to search or run any command, and `N` to add something.

## Install

- **[Download STUDIÉ for Windows](https://github.com/furiousabdo/assignment_tracker/releases/latest/download/STUDIE-Windows-x64-setup.exe)** (Windows 10 or 11, 64-bit). Open the file to install it.
- **[Download STUDIÉ for Mac](https://github.com/furiousabdo/assignment_tracker/releases/latest/download/STUDIE-macOS-universal.dmg)** (macOS 11 or newer, Apple Silicon or Intel). Open the file and drag STUDIÉ into Applications.

These links give the newest version that is ready for both Windows and Mac. The [releases page](https://github.com/furiousabdo/assignment_tracker/releases) lists every version, including an `.msi` for managed computers.

These builds are **not signed with a paid developer certificate**, so the first launch shows a warning:

- **Windows:** choose **More info**, then **Run anyway**.
- **macOS:** open the app once, close the warning, then go to **System Settings > Privacy & Security** and choose **Open Anyway**.

[docs/PACKAGING.md](docs/PACKAGING.md) explains how to sign the builds and remove the warnings. For Windows, the free route is the Microsoft Store: see [docs/MICROSOFT_STORE.md](docs/MICROSOFT_STORE.md).

## On your phone

STUDIÉ also runs as a web app on iPhone and Android, laid out for small screens. Open https://furiousabdo.github.io/assignment_tracker/ on the phone and add it to the home screen:

- **iPhone:** Share, then **Add to Home Screen**. Do this before you start adding things: the home screen app keeps its own data, separate from Safari's.
- **Android:** the browser menu, then **Add to home screen** or **Install app**.

After the first visit it works offline. Its data stays on the phone and doesn't sync with your computer. To copy everything across once, use **Settings > Data and storage > Export** on one device and **Import** on the other. Importing replaces what is there.

Reminders and the timer's chime need the app to be open. Files can only be attached in the desktop app.

## Run it from source

You need [Node.js](https://nodejs.org) 22 or newer, the stable [Rust](https://rustup.rs) toolchain, and:

- **macOS:** `xcode-select --install`
- **Windows:** Microsoft C++ Build Tools with "Desktop development with C++". WebView2 is already part of Windows 11.
- **Linux (for development):** `libwebkit2gtk-4.1-dev build-essential libssl-dev librsvg2-dev`

```bash
npm install
npm run desktop:dev     # the desktop app, with live reload
npm run dev             # the interface alone, at http://localhost:1420
npm run build:web       # the phone web app, in dist-web
npm test                # unit and database tests
npm run typecheck
npm run desktop:build   # installers for the computer you are on
```

The browser version keeps its data in IndexedDB, separately from the desktop app. A push to the default branch publishes it through `.github/workflows/web.yml`, once **Settings > Pages > Source** is set to **GitHub Actions**.

## Your data

| | Database | Backups |
| --- | --- | --- |
| macOS | `~/Library/Application Support/app.studie.desktop/studie.db` | `backups/` in the same folder |
| Windows | `%APPDATA%\app.studie.desktop\studie.db` | `backups\` in the same folder |

The Microsoft Store version keeps both in its own private folder, and Windows deletes them when you uninstall it. Export your data first.

STUDIÉ makes a backup each day you open it, and before anything that replaces your data. It keeps the latest eight automatic ones. To move to another computer, use **Settings > Data and storage > Export**, then **Import** on the new one.

## Good to know

- Reminders only appear while STUDIÉ is open. If a reminder was due while it was closed and the deadline is still ahead, you see it the next time you open the app.
- Attached files are links to the original, not copies. Moving or deleting the original breaks the link, and exports don't include the files.
- Attachments must be inside your home folder. This is a deliberate security limit.
- There is no sync between computers and no automatic update.
- STUDIÉ collects nothing. See the [privacy policy](PRIVACY.md).
- Data is not encrypted by the app. Use FileVault or BitLocker if you need that.

## How it is built

Tauri 2 (Rust) hosts a React and TypeScript interface.

```
src/data      database driver, migrations, repository, backups
src/lib       pure logic: priority scoring, planning, statistics
src/store     state and every action that changes data
src/features  shared pieces: task sheet, quick add, command palette
src/pages     one file per screen
src/theme     themes and appearance
web           service worker, manifest and icons for the phone web app
scripts       draws every icon from one logo (npm run icons), and Windows checks
src-tauri     desktop shell, permissions and packaging
store         Microsoft Store package and listing images
```

To change the database, add a new entry at the end of `src/data/migrations.ts`. Never edit one that has shipped.
