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

## The For You algorithm
Each viewer gets their own learning agent, saved in their browser.
- It times how long each video stays on screen. Watching longer earns the agent points; swiping past in
  under 2 seconds loses points. Opening or sharing counts as a strong like.
- It learns what that viewer likes (platform, tags, TikTok creator, the video itself) and picks the next
  video it expects them to watch longest. About 1 in 8 picks is random so it keeps discovering.
- Unseen videos come first. When everything has been seen, the feed keeps going and brings back the
  least-watched videos first ("You might have missed this").
- Points are hidden from viewers. To show the 🧠 button (points, what it thinks you like, reset), remove `hidden` from `brainBtn` in index.html.
