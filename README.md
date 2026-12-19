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

Caption and tags are optional. Add the tag `ai` to videos made with AI, so people who turn on "Hide AI videos" don't see them. Commit, and the site updates in a minute or two.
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
- Points are hidden from viewers. To show the points button (points, what it thinks you like, reset), remove `hidden` from `brainBtn` in index.html.

## Likes, dislikes and comments
- Heart and thumbs-down buttons on each video. A like is a strong "more like this" for that viewer's algorithm,
  a dislike a strong "less like this" (and skips to the next video). Tapping again takes it back. Posting a comment also counts as interest.
- Totals and comments are shared through Firebase (free). Until it's set up, likes and dislikes still teach each
  viewer's algorithm, but the totals stay on their device and comments say they aren't switched on.
- When set up, the overall like/dislike ratio also nudges what new viewers see first.

## Accounts, admin and moderation (needs Firebase)
- **Joining:** the first time someone visits, they sign in with Google and pick a name. The name is tied to
  their account and shows on their comments. They can change it in Settings.
- **Admin:** only `ahmetcakar@gmail.com` is the admin (set in `firestore.rules` and `ADMIN_EMAIL` in `links.js`).
  The admin sees a shield button on every video: **Block this video** (with a confirm screen) removes it from
  everyone's feed, and **Mark as AI video** tags it. Blocked videos can be unblocked on `admin.html` → Videos.
- **Comments:** signed-in people can comment and talk under each video, and report comments.
- **Swear and toxic filter:** comments with swearing, slurs or insults aren't posted. The admin gets an alert
  (a red bell in the feed and the Alerts tab on `admin.html`) showing who wrote what.
- **Bans:** from an alert or a person's page, ban for 1 hour, 1 day, 7 days or for good. Banned people can still
  watch but can't comment. The person's page shows their comments and alerts, and the admin can remove comments.
- **Settings:** the gear button. **Hide AI videos** hides AI-made videos: ones the finder detected (titles and captions that
  mention AI, or accounts listed as `ai channel:` in `finder.txt`), ones tagged `ai` in `links.txt`, and ones the admin marked.
  The admin's "Not an AI video" overrides the detection.

## Instagram
Instagram's player shows a profile header and a likes bar. The feed crops both off so only the video shows.
Instagram doesn't let other websites start its videos automatically or loop them, so Instagram videos need one tap to play
and show Instagram's own replay screen at the end.

## Sound
Videos play with sound, at full volume. Browsers block sound until the visitor taps the page once, so the very first video
can start muted with a "Tap for sound" button; after the first tap everything plays with sound. The sound button turns it off.

### Switch on Firebase (about 10 minutes)
1. Go to https://console.firebase.google.com and create a project (Google Analytics can be off).
2. Build → Firestore Database → Create database → choose a location → Start in **production mode**.
3. Open the **Rules** tab, paste everything from `firestore.rules`, and click **Publish**.
4. Build → Authentication → Get started → Sign-in method → **Google** → Enable → Save.
5. Authentication → Settings → Authorized domains → **Add domain** → `ekremfast.github.io`.
6. Project settings (gear icon) → General → Your apps → **Web** (`</>`), register an app (no hosting needed),
   and copy the `firebaseConfig` object into `firebase-config.js` as `window.FIREBASE_CONFIG = { ... };`.

Then everyone signs in on their first visit, and the admin adds videos on `admin.html` that show up for everyone
immediately. Videos in `links.txt` keep working alongside them.

The Firebase web config is meant to be public; the rules in `firestore.rules` are what protect the data.

## Finding new videos
A finder runs on GitHub once a day (`.github/workflows/find-videos.yml`). It searches YouTube Shorts for the words in
`finder.txt`, checks the channels of videos already in the feed for new Shorts, and saves what it found in
`candidates.json`. Run it any time from the **Actions** tab → **Find videos** → **Run workflow**.

The admin reviews them on `review.html` (linked from the admin page): a scrolling feed with **Approve**,
**Save for later** and **Reject** (keys A, S, R on a computer). Approved videos go straight into everyone's feed.
Before Firebase is set up, approvals are kept on that device and a button copies them as lines for `links.txt`.
Edit `finder.txt` to change what it looks for (`search:` words and `channel:` names). The review feed mixes channels
and searches, and hides likely-AI videos unless **Show likely AI** is on.
