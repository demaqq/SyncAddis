# SyncAddis
Integrated E-government system

**Status: prototype for demonstration only.** SyncAddis is not an official
Addis Ababa City Administration service. The forms do not send or store
anything, sign-in accepts any details, and the admin figures are sample data.

## View it

It is a static site: `index.html`, `index.css` and `app.js` (plus `favicon.svg`,
`robots.txt` and `sitemap.xml`), no build step.
Open `index.html` in a browser, or serve the folder with any static server,
for example `python3 -m http.server 8000` and visit http://localhost:8000.

## Host it

GitHub Pages: in the repository go to Settings > Pages, choose
"Deploy from a branch", pick `main` and `/ (root)`, and save. The site is
then served at `https://<owner>.github.io/SyncAddis/`. Any static host
(Netlify, Cloudflare Pages, Vercel) works the same way with no build command
and the repository root as the output folder.

## Notes

- Font Awesome 6.4.0 and Chart.js 4.4.1 load from jsDelivr with
  `integrity` hashes, so a changed file is refused. Chart.js loads only when
  someone opens the admin demo (see `CHART_JS_SRI` in `app.js`). To change a
  version, change the address and its hash together.
- A Content-Security-Policy in `index.html` allows no inline script and
  blocks any network request or form post, so the demo cannot send what
  people type. Connecting a real back end means changing `connect-src` and
  `form-action` there. Buttons and links say what they do in `data-page`,
  `data-section` and `data-action` attributes that `app.js` handles.
- `https://syncaddis.example/` in `index.html`, `robots.txt` and
  `sitemap.xml` is a placeholder. Replace it with the real address before
  launch. `robots.txt` only counts at the root of a domain, so on a GitHub
  Pages project address (`/SyncAddis/`) search engines ignore it.

## Test it

`node --test` (Node 18 or newer, no packages to install). The tests
check that every id, page and label the script points to exists, that the
page has no inline script and pinned CDN files, the SEO tags, and run
the page script against a small stand-in DOM for sign-in, log out, the
application IDs and keyboard focus.
