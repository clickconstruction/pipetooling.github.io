---
title: fix the app when it won't load
category: Getting Started
roles: dev, master_technician, assistant, controller, estimator, helpers, subcontractor
keywords: loading, stuck, black screen, white screen, blank, crash, cache, fix, offline, reload
order: 3
---
If the app opens to a stuck Loading… screen or a blank page, work down this list. Each step fixes a different cause.

## 1. Close and reopen

Fully close the app, or the browser tab. Open it again. On phones, swipe it away from the app switcher first. This clears most one-off hangs.

## 2. Wait a few seconds on the Loading screen

If loading is slow, the screen offers a **Taking too long? Fix the app** link after a few seconds. After about 8 seconds the app stops waiting. If the app already knows you are signed in, it opens. If not, it shows the sign-in screen. If the whole office is stuck at the same time, the server is likely having trouble. That usually resolves within minutes. Your data is safe. Try again shortly.

## 3. Run the repair page

Go to **clicktooling.com/fix** in your phone or computer browser and tap {{button:blue|Fix app}}. It clears the app's cached files, the copies it keeps on your device, and its storage. The next load then starts fresh. Then reload and sign in again.

:::example Nothing at /fix?
If that address doesn't open the repair page on your device, use the long form: **clicktooling.com/fix-cache.html** — it works everywhere.
:::

## Notes

- Is the app slow, not stuck? Do not run the repair page. Read [check your connection](/help/know-what-to-do-when-the-app-is-slow#check-your-connection) instead.
- The repair page never touches job data. Everything lives on the server. You only re-enter your sign-in.
- Still stuck after all three steps? Tell the office or dev team **what you see and the time it happened**. That makes it fast to find in the server logs.
