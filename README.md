# An-Nur – scrolling video feed

A TikTok / Shorts style feed. Visitors swipe through videos one at a time. Only admins add videos,
by putting links in `links.txt`. YouTube, TikTok, Instagram, Facebook, Vimeo and .mp4 links all mix in one feed.

Runs on GitHub Pages: no server needed.

## Turn it on
Settings → Pages → Source: **Deploy from a branch** → Branch: **main**, folder **/ (root)** → Save.
After a minute the site is at `https://<your-username>.github.io/<repo-name>/`.

## Add videos
Edit `links.txt` on GitHub (pencil icon), one video per line:

```
https://www.youtube.com/shorts/VIDEO_ID | Caption | tag1, tag2
```

Caption and tags are optional. Commit, and the site updates in a minute or two.
The `admin.html` page helps format lines and links straight to the editor.

Use full TikTok links (`tiktok.com/@user/video/123...`). Short `vm.tiktok.com` links can't play inside the feed,
so they show an "Open video" button instead.

## Backgrounds
Backgrounds change on their own: a new picture every minute, with related pictures in a row (all the rain
ones, then the café ones, and so on), and gentle motion drawn on top. The colours and optional ambient
sound follow the current set. Each visit starts on a random set.

- **Rain:** the bird-in-the-rain loop, a rainy forest, rainy city nights, with rain streaks and puddle ripples.
- **Café:** cozy rooms and warm light, with dust drifting in the sunbeams (and falling leaves on the autumn café).
- **Nature:** lakes, forests and a campsite, with fireflies.
- **Sunset:** pink and purple skies, with shooting stars.

Pictures are in `backgrounds/` and the sets are listed at the top of `theme.js` (`SETS`): add a file there
and its name to a set to include it. Ambient sound for each mood is generated in the browser.

## The For You algorithm
Each viewer gets their own learning agent, saved in their browser.
- It times how long each video stays on screen. Watching longer earns the agent points; swiping past in
  under 2 seconds loses points. Opening or sharing counts as a strong like.
- It learns what that viewer likes (platform, tags, TikTok creator, the video itself) and picks the next
  video it expects them to watch longest. About 1 in 8 picks is random so it keeps discovering.
- Unseen videos come first. When everything has been seen, the feed keeps going and brings back the
  least-watched videos first ("You might have missed this").
- Points are hidden from viewers. To show the 🧠 button (points, what it thinks you like, reset), remove `hidden` from `brainBtn` in index.html.

## Likes, dislikes and comments
- ♥ and 👎 on each video. A like is a strong "more like this" for that viewer's algorithm, a dislike a strong
  "less like this" (and skips to the next video). Tapping again takes it back. Posting a comment also counts as interest.
- Totals and comments are shared through Firebase (free). Until it's set up, likes and dislikes still teach each
  viewer's algorithm, but the totals stay on their device and comments say they aren't switched on.
- When set up, the overall like/dislike ratio also nudges what new viewers see first.

### Switch on Firebase: shared likes, comments and admin sign-in (about 10 minutes)
1. Go to https://console.firebase.google.com and create a project (Google Analytics can be off).
2. Build → Firestore Database → Create database → choose a location → Start in **production mode**.
3. Open the **Rules** tab, paste everything from `firestore.rules`, and click **Publish**.
4. Build → Authentication → Get started → Sign-in method → **Google** → Enable → Save.
5. Authentication → Settings → Authorized domains → **Add domain** → `ekremfast.github.io`.
6. Firestore → **Start collection** → ID `admins` → first document ID = your Google email
   (exactly, e.g. `you@gmail.com`), add any field (e.g. `role` = `owner`) → Save. Repeat for each admin.
7. Project settings (gear icon) → General → Your apps → **Web** (`</>`), register an app (no hosting needed),
   and copy the `firebaseConfig` object into `firebase-config.js` as `window.FIREBASE_CONFIG = { ... };`.

Then admins sign in on `admin.html` with Google and add videos that show up for everyone immediately.
Videos in `links.txt` keep working alongside them.

The Firebase web config is meant to be public; the rules in `firestore.rules` are what protect the data.
Delete unwanted comments in the Firebase console under Firestore → videos → (video) → comments. Remove an admin by deleting their document in `admins`.
