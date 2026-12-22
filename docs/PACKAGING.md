# Packaging, signing and notarization

## Building installers

Each operating system builds its own installer. A Mac can't make the Windows one, or the reverse.

| On | Command | Output, in `src-tauri/target/` |
| --- | --- | --- |
| macOS | `rustup target add aarch64-apple-darwin x86_64-apple-darwin` then `npm run desktop:build:mac-universal` | `universal-apple-darwin/release/bundle/dmg/` |
| Windows | `npm run desktop:build:windows` | `x86_64-pc-windows-msvc/release/bundle/nsis/` and `msi/` |

For a smaller Mac file, build one chip only: `npm run tauri build -- --target aarch64-apple-darwin` (Apple Silicon) or `x86_64-apple-darwin` (Intel).

`.github/workflows/build.yml` runs both on every push. It also installs each build on a clean machine, launches it, and fails if the app closes or doesn't create its database.

## Releasing a new version

1. Change the version in `package.json`, `src-tauri/tauri.conf.json` and `src-tauri/Cargo.toml`.
2. Update `docs/RELEASE_NOTES.md` and push to the default branch. The workflow builds and tests the installers, then attaches them to a new GitHub release.
3. Keep the identifier `app.studie.desktop`. Changing it gives people a new, empty data folder.

## macOS signing

Builds are ad-hoc signed, which lets them run but not without a warning. To remove it you need an [Apple Developer](https://developer.apple.com/programs/) membership and a **Developer ID Application** certificate.

Set these before building:

| Variable | Value |
| --- | --- |
| `APPLE_SIGNING_IDENTITY` | `Developer ID Application: Your Name (TEAMID)` |
| `APPLE_ID` | your Apple ID |
| `APPLE_PASSWORD` | an app-specific password, not your real one |
| `APPLE_TEAM_ID` | your team ID |

In GitHub Actions, also add `APPLE_CERTIFICATE` (the `.p12` file as base64) and `APPLE_CERTIFICATE_PASSWORD`. Store all of them as repository secrets and pass them as `env` to the build step. Tauri then signs, notarizes and staples the app. Check the result:

```bash
spctl --assess --type execute --verbose /Applications/STUDIÉ.app
```

## Windows signing

The free way to avoid the SmartScreen warning is the [Microsoft Store](MICROSOFT_STORE.md).

Outside the Store, the warning goes away only once the signed installer has built up enough reputation. Two routes:

- **A certificate from a certificate authority.** Add `certificateThumbprint`, `digestAlgorithm` (`sha256`) and `timestampUrl` under `bundle.windows` in `src-tauri/tauri.conf.json`.
- **A cloud signing service** such as Azure Artifact Signing, which currently accepts individuals only in the USA and Canada. Set `bundle.windows.signCommand` to its command line tool.

Tauri's guides: [macOS](https://v2.tauri.app/distribute/sign/macos/) and [Windows](https://v2.tauri.app/distribute/sign/windows/).

Never commit certificates or passwords.
