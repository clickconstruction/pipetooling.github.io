---
last_updated: 2026-12-02
sections:
  - What it is, and what it is not
  - What to install
  - The device
  - Driving it
  - Signing in
  - What only a real phone proves
---

# The Android emulator

A session looks at the app on an iPhone through the iOS Simulator. This is the same thing for Android: an emulator on the Mac, shaped like one real phone, driven one `adb` call at a time by `scripts/android-emulator.sh`.

## What it is, and what it is not

The device is shaped like a Galaxy S23+ (model SM-S916U) on Android 17: 1080 by 2340 pixels at density 450, which a page sees as 384 by 832 at a pixel ratio of 2.8125.

It runs Google's Android, not Samsung's One UI. So it matches the Android version, the screen, the cut-out, the bottom bar, Chrome, dark mode, rotation and a slowed network. It does not have Samsung Internet, the Samsung keyboard, Knox, or One UI's bars and battery rules.

Every report of a look made here says so: *Chrome on Google's Android, not a Samsung phone*.

## What to install

Nothing in this repo downloads or installs any of it. Each download, and Google's licence terms, is the owner's own yes on the Mac it lands on.

| What | From | Where it goes |
|---|---|---|
| A JDK, 17 or newer (Temurin 21 is what was used) | the JDK vendor | `~/Library/Android/jdk/` |
| Android command-line tools | `dl.google.com/android/repository/` | `~/Library/Android/sdk/cmdline-tools/latest/` |
| `platform-tools` (which is `adb`), `emulator`, and the image `system-images/android-37.0/google_apis_playstore/arm64-v8a` | Google's own tool: `android --no-metrics sdk install <name>` | `~/Library/Android/sdk/` |

- Command-line tools 24.0 replaced `sdkmanager` with a tool named `android`. It writes package names with slashes, and it sends Google usage data unless every call carries `--no-metrics`.
- The image is Android 17 at API level 37.0, the Google Play kind, with the ordinary 4 KB memory page. The 37.1 and 37.2 images come only with a 16 KB page, which the phone does not have.
- No Android Studio, no password, and no line in a shell profile. The script finds the tools under `~/Library/Android` by itself, or under `ANDROID_HOME` and `JAVA_HOME` when they are set.
- To take it all away, stop the emulator and delete `~/Library/Android` and `~/.android`.

## The device

`scripts/android-emulator.sh make-avd` makes it once: an AVD named `ZZ_walk_S23_Plus` with the screen above, 4 GB of memory and the Play Store on. `ANDROID_AVD` and `ANDROID_IMAGE` name another device or image.

After the first boot, `scripts/android-emulator.sh bars buttons` (or `bars swipes`) sets the bottom bar and switches on a punch-hole cut-out. Both are Android's own overlays.

Chrome's first run asks the owner to agree to its Terms of Service. That tap is the owner's, or a session's on their typed yes, with **Manage** opened first and the usage data switched off.

## Driving it

```bash
scripts/android-emulator.sh boot
```

A boot is a heavy job. The script refuses while the Mac's 1-minute load is over 20, and a session asks any thread driving the iOS Simulator before it boots. It returns when Android is up, with Chrome's debugging port forwarded.

| To | Run |
|---|---|
| Open a page | `scripts/android-emulator.sh open https://clicktooling.com/sign-in` |
| Look | `scripts/android-emulator.sh shot /path/shot.png` writes the picture and a half-size copy. Read the small one. A point in it times 2 is the tap point. |
| Know what is in front | `scripts/android-emulator.sh front` |
| Tap, swipe | `scripts/android-emulator.sh tap 540 700`, `swipe 540 1600 540 900` |
| Type, press keys | `scripts/android-emulator.sh text 'zz test'`, `key MOVE_END DEL BACK` |
| Rotate, dark mode | `scripts/android-emulator.sh rotate landscape`, `dark on` |
| Slow the network | `scripts/android-emulator.sh net slow`, and `net full` to restore |
| Read the page | `scripts/android-emulator.sh cdp eval 'location.pathname'`, `cdp text`, `cdp tabs` |
| Read the console | `scripts/android-emulator.sh cdp console 8 --reload` |
| Stop | `scripts/android-emulator.sh stop` |

Things that cost a session a wrong tap:

- **Run `front` before every tap.** Switching an overlay restarts the system bars and can send Chrome to the back, and the tap then lands on the launcher.
- **`open` can add a tab.** The page reader takes the tab that is on screen. `cdp --tab <part of the address>` narrows it.
- **`key BACK` on a tab that `open` made closes that tab.**
- **A wait inside a command** is `adb shell 'sleep 2'` where the harness blocks a plain `sleep`.
- **The keyboard covers half the screen.** With it up the page's layout height stays and its visual viewport shrinks.

**The home-screen app.** Chrome's menu, scrolled down, has **Add to Home screen**, then **Install**. The icon opens the site with no address bar, and `display-mode: standalone` reads true. With no Google account on the emulator this is a home-screen shortcut. A real phone gets a full installed app.

## Signing in

```bash
scripts/android-emulator.sh signin /settings
```

It mints one single-use link with `scripts/dev-pane-login.mjs`, hands it to the emulator and forgets it. The link is never printed. The rules are the ones in `AGENTS.md` → *Logging in as an agent*: it is a real account on prod, so a look reads, a test row carries the ZZ Test name, and the link is minted only on the owner's own typed yes in the session that acts.

The emulator's Chrome stays signed in across boots, in the tab and in the home-screen app.

## What only a real phone proves

- Samsung Internet, the Samsung keyboard and One UI's bars.
- The phone's own Chrome. The image ships one version and, with no Google account in its Play Store, stays on it. Read it with `scripts/android-emulator.sh info` and say it in the report.
- The full install to the home screen, and push notifications under Samsung's battery rules.
- The real chip, camera and radio. `net slow` is a throttle, not a carrier.

The road for those is the phone itself on a USB cable: Developer options and USB debugging switched on, the phone shown by `adb devices`, and the same `adb` calls then drive it.
