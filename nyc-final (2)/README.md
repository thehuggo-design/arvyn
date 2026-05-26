# arvyn — Your local friend in NYC

A mobile-first NYC guide. Personalized picks, instant filtering, and an "Add to Home Screen" PWA that installs like a real app.

## What's in this folder

```
index.html          The app — single file, includes all CSS, JS, and a 287-entry database
manifest.json       PWA install metadata
sw.js               Service worker — caches the shell for offline use
icon-*.png          App icons (152, 167, 180, 192, 512, 512-maskable)
icon.svg            Editable source for the icon
netlify.toml        Netlify config (functions dir + headers)
netlify/functions/ai-picks.js   Server-side AI proxy (keeps API key safe)
```

## Quick start (local)

Open `index.html` in a browser. Everything works — database picks, distance, status, save list, copy list. The only thing requiring deployment is the AI enhancement layer.

**Note:** Service workers only register over HTTPS or `localhost`. The PWA install prompt won't appear if you just open the file via `file://`. For local PWA testing, use `python3 -m http.server 8000` and visit `http://localhost:8000`.

## Deploy

### Netlify (recommended)

1. Push this folder to a Git repo
2. Connect it to Netlify
3. Set `ANTHROPIC_API_KEY` in Site Settings → Environment Variables
4. Deploy. Visit the URL on iPhone Safari → tap Share → Add to Home Screen

### Static host (any)

The app is just static files. Drop the folder on any static host (Vercel, Cloudflare Pages, GitHub Pages). The AI feature requires the Netlify function — without it, the app still works using the local 287-entry field guide.

## Saved places

Users can save places by tapping the heart on any card. Saves persist in `localStorage` on the device. A "Saved" view shows everything they've kept, with export-to-clipboard.

This is intentionally pre-authentication: when real Supabase accounts get added later, these local saves can sync up to the user's account on first sign-in.

## Architecture

The script is structured for portability. All business logic (database, filtering, scoring, AI calls, saves) lives in pure functions that don't touch the DOM. These get exposed under `window.arvyn_CORE` for inspection and future use.

When the React Native port happens, the rendering layer (`S_*` screen builder functions + `render()`) gets rewritten in JSX, but `arvyn_CORE` ports directly.
