# Just Us

A private movie-date site for Jyoti, made by Vishal. Two pages: **Princess Cinema** and **Open When Letters**.
Plain HTML, CSS and JavaScript. No framework, no backend, no accounts. Works on GitHub Pages, Netlify, Vercel, or by opening `index.html`.

## 1. Movie posters

Posters load automatically from Wikipedia when the site opens. There is no API key and nothing to set up.
Each result is only accepted if the Wikipedia article is that film (not a disambiguation page, and the intro mentions the release year). Otherwise that card keeps a clean title card instead of a wrong poster.
Resolved posters are cached in the browser for 7 days, so later visits are instant. Wikipedia has no widescreen backdrops, so the banner uses a blurred version of the poster.

Optional: `scripts/generate-catalogue.mjs` can bake TMDB posters, backdrops and runtimes into `data/movies.json` instead (needs a free TMDB key). The site is built so it works either way.

## 2. Customize the letters

Edit `data/letters-content.js`. Each letter has an icon, a title and paragraphs. The "Always yours, Vishal." sign-off is added automatically.
The letters are written as drafts: swap in real memories, nicknames and in-jokes.

## 3. Deploy

Upload the folder as-is to any static host. Nothing to build.

## Files

```
index.html, letters.html
css/styles.css
js/common.js   shared helpers (icons, safe storage, dialogs)
js/cinema.js   banner, collections, search, movie sheet, date form
js/posters.js  posters and descriptions from Wikipedia
js/ticket.js   ticket drawn on a canvas, PNG download, share
js/letters.js  letters page
data/movies.json + movies.js   catalogue (same data; .js lets the site work from file://)
data/letters-content.js
scripts/generate-catalogue.mjs
```

## Ticket sharing

"Send to My Boyfriend" opens the phone's share sheet with the ticket image when the browser supports file sharing. Otherwise it offers a WhatsApp message with the details plus a separate download. The site cannot know whether a message was actually sent, so it never says "delivered".

## Attribution

Posters and short descriptions come from Wikipedia. Posters belong to their respective studios.
