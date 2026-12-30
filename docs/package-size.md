# Distribution size

## Linux

`npm run electron:build` exports the local web app and prepares an isolated
desktop package. Its only Node runtime dependency is `electron-updater` and its
transitive dependencies. React Native, Expo and their Android build caches must
not be copied into the desktop package; the renderer is already bundled in
`dist/`. No extra install or network dependency resolution is needed.

Use the build script rather than invoking electron-builder on the mobile
project directly. Temporary staging directories are removed after the build.

Packaging verification on 2026-12-02 produced a **104.6 MiB AppImage** versus
the existing local **1,033.3 MiB** artifact. Desktop resources fell from about
8.5 GiB to 5.2 MiB. This is a local packaging comparison, not a published release
or a complete desktop acceptance test.

## Android

Historical measurements from the split-build experiment on 2026-12-02
(the default workflow now builds only the universal APK):

| APK | Size |
| --- | ---: |
| Previous local universal | 103.7 MiB |
| New ARM64 | 22.5 MiB |
| New ARMv7 | 21.6 MiB |
| New x86 | 23.2 MiB |
| New x86_64 | 22.8 MiB |
| New universal | 44.1 MiB |

Each split was inspected for its intended ABI and compressed native libraries.
All five outputs passed `apksigner verify` and shared the same package,
version and signing identity. Device acceptance remains pending.

The local `plugins/with-small-apks.js` Expo plugin persists release R8 code
shrinking, Android resource shrinking and native-library compression across
prebuilds. Compression reduces download size but extracts libraries during
installation, trading some installed space for smaller downloads.

The default release configuration builds only `app-release.apk`, published as
`coconut-<version>.apk`, containing all supported architectures. It does not
enable ABI splits or collect architecture-specific APKs. Shrinking and
compression remain enabled. Splits are available only through the explicit
manual Gradle option `-Pseedworks.splitApks=true`, outside the default release workflow.

Normal development builds also do not enable splits. All outputs keep the same app
identity, version code and signing configuration; no per-ABI version offsets
are added. Existing installations and local data must be retained.

New Android clients choose the first available ABI in Android's supported-ABI
order, falling back only to the universal or historical `Coconut.apk`.
Unknown/debug/incompatible APKs are not update fallbacks. Old clients still
need the universal APK first: `ordered_assets = true` uploads assets serially
in release-config order, keeping a newly created release a draft until uploads
finish.

Before distribution, test release startup, SQLite, backup/restore and update
installation on a connected device, including upgrade/data preservation and
universal fallback. Automated checks and successful packaging do not replace
those checks. Do not clear, uninstall or reset existing app/emulator data.
