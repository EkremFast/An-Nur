# An-Nur – scrolling video feed

Visitors swipe or scroll through videos one at a time, like TikTok or Shorts.
Only admins add content, by pasting links. Links from different platforms mix in one feed.

Supported links: YouTube (Shorts and normal videos), TikTok (including vm.tiktok.com short links),
Instagram Reels and posts, Facebook videos, Vimeo, and direct .mp4/.webm files.

## Run it on your computer
1. Install Node.js 18 or newer from https://nodejs.org
2. In this folder run:
   - Mac/Linux: `ADMIN_PASSWORD=yourpassword npm start`
   - Windows (PowerShell): `$env:ADMIN_PASSWORD="yourpassword"; npm start`
3. Open http://localhost:3000 for the feed and http://localhost:3000/admin to add links.

No packages to install. Videos are saved in `data/videos.json`.

## Put it online (free option: Render)
1. Put this folder in a GitHub repository.
2. On render.com create a new **Web Service** from that repo.
   Build command: (leave empty) · Start command: `npm start`
3. Add environment variables: `ADMIN_PASSWORD` (required), `SITE_NAME` (optional, default "An-Nur").
4. Add a **Disk** mounted at `/data` and set `DATA_DIR=/data` so your links survive restarts.

Any host that runs Node works (Railway, Fly.io, a VPS).

## Settings
| Variable | Default | What it does |
|---|---|---|
| `ADMIN_PASSWORD` | `changeme` | Password for /admin. Always set this. |
| `SITE_NAME` | `An-Nur` | Name shown at the top |
| `PORT` | `3000` | Port to listen on |
| `DATA_DIR` | `./data` | Where videos.json is stored |

## The For You algorithm
Every viewer gets their own learning agent, saved in their browser (no account needed).
- It times how long each video stays on screen. Watching longer earns the agent points,
  swiping past in under 2 seconds loses points. Opening or sharing a video counts as a strong like.
- After each video it updates what it thinks that viewer likes: platform, tags, TikTok creator,
  and the video itself. Then it picks the next video it expects to be watched the longest.
- About 1 in 8 picks is random, and it gives extra chances to things it knows little about,
  so it keeps discovering new tastes.
- Unseen videos come first. When a viewer has seen everything the feed doesn't stop: the
  least-watched videos come back ("You might have missed this"), leaning towards what they enjoy.
- Tap the 🧠 points button to see the agent's points and what it thinks you like, or reset it.
- Anonymous totals (views, average watch time, skip rate) are shown per video on the admin page
  and used as a popularity hint for new viewers. Saved in `data/stats.json`.

Add tags when you add links (e.g. `quran, reminder, nasheed`). The more tagged videos, the better it learns.

## Using the feed
- Scroll, swipe, or use the arrow keys to move between videos.
- 🔇 button turns sound on (browsers start videos muted until you tap).
- ↗ opens the video on its original site; ⤴ shares a link to that exact video.

## Admin page
- Paste one or many links (one per line) and an optional caption, then "Add to feed".
- Edit captions and tags in place, remove with ✕. Each video shows its views, average watch time and skip rate.
