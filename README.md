# Sync Util

A static Slate & Teal playback experiment. The original single-file player stays outside the published site. There is no build step.

## Run locally

From the repository root, run `python3 -m http.server 8000 --bind 127.0.0.1 --directory docs` and open http://127.0.0.1:8000/ in a browser. Use HTTPS on phones. File URLs and plain HTTP LAN addresses won't provide the required service worker context.

For the automated test on Linux with Python Playwright and Chromium installed, run these commands from the repository root. Run the last command in a second terminal.

```sh
site=$(mktemp -d)
ln -s "$PWD/docs" "$site/sync-util-pwa"
python3 -m http.server 8040 --bind 127.0.0.1 --directory "$site"
python3 tests/check.py
```

## Publish and install

1. Merge the PR into main. Open [Pages settings](https://github.com/kimibaldez/sync-util-pwa/settings/pages).
2. Under Build and deployment choose **Deploy from a branch** as Source. Select **main** and **/docs**, then **Save**.
3. Wait for **Actions → pages build and deployment** to succeed. Visit https://kimibaldez.github.io/sync-util-pwa/ online. Do not append docs. For future shell changes bump the cache version in docs/sw.js and close existing app windows after updating.
4. On Android open the URL in Chrome, then **⋮ → Add to Home screen → Install** (or **Install app**). On iPhone XR running iOS 18 open in Safari, then **Share → Add to Home Screen → Add**. Open each icon online before testing offline.

## Drive and privacy

Use a separate test key restricted to Google Drive API and your Pages website referrer (https://kimibaldez.github.io/*). Enable Google Drive API in the key's Google Cloud project. Use only already accessible folders. A key cannot grant private access. Do not change sharing permissions. Private access would need Google sign-in.

Enter the key and one or more folder links or IDs and tap **Load / refresh**. Pause the demo first or choose **View saved queue** afterwards. The queue follows recursive folder order. Re-enter the key after reopening to stream and trigger a background refresh. Manual refresh reads the folder field. An incomplete, failed or empty scan keeps the last index. Clear sources removes the saved index and session key.

Resume depends on seekable media. In desktop Chromium a mock full-file response without byte ranges failed the position check. With byte ranges enabled, the mock restored the saved position. Check the actual Drive endpoint on each phone.

Local storage holds unencrypted IDs, names, queue order, current selection and position, subject to browser quotas and eviction. Other scripts on the same origin can access storage. No credentials are saved by the app. The masked key remains visible to browser tools and Google through request URLs. Avoid saving it in autofill or sharing logs. Only the shell and generated demos are cached by the service worker. Drive playback needs connectivity and browser media buffering may vary.

## Device test sheet

Repeat on **each installed app**. Record phone, OS build, browser version and date. Use a separate copy of the table per device. Mark each boundary automatic, stalled, or skipped, with timing and any manual recovery.

1. Launch from the icon. Tap Play once and lock within 10 seconds. Leave locked for at least 45 seconds. Listen for Pulse (two beats per second), Low Tide (slow lower tone), then Shimmer (rapid high tone), 15 seconds each.
2. Tap Replay demo and switch to another app before the first boundary. Keep it in front. Test lock-screen title, play, pause, previous and next separately so manual actions cannot mask transition failures.
3. Repeat both runs with accessible Drive MP3 → MP4 → MP3 files. Seek near the end and check resume. When remote inspection is available check Range and HTTP 206 with Content-Range. Redact keys and IDs. Record buffering, errors and delays.
4. In foreground check moving MP4, fullscreen and PiP separately where offered. Close midway through a track, relaunch offline and check saved folders, queue, selection and position without autoplay. Reconnect, re-enter the key and resume without remounting.

| Source | Condition | MP3 → MP4 | MP4 → MP3 | Controls / seek / notes |
|---|---|---|---|---|
| Demo | Locked | | | |
| Demo | Other app | | | |
| Drive | Locked | | | |
| Drive | Other app | | | |

Foreground success does not establish locked playback. Record XR results specifically on iOS 18. If boundaries repeatedly stall there, evaluate native iOS background playback and installation cost before expanding. Encrypted unlock, search, queue editing, Song Directory integration and additional themes remain future work.
