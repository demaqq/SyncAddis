# SyncAddis
Integrated E-government system

**Status: prototype for demonstration only.** SyncAddis is not an official
Addis Ababa City Administration service. The forms do not send or store
anything, sign-in accepts any details, and the admin figures are sample data.

## View it

It is a static site: `index.html` and `index.css`, no build step.
Open `index.html` in a browser, or serve the folder with any static server,
for example `python3 -m http.server 8000` and visit http://localhost:8000.

## Host it

GitHub Pages: in the repository go to Settings > Pages, choose
"Deploy from a branch", pick `main` and `/ (root)`, and save. The site is
then served at `https://<owner>.github.io/SyncAddis/`. Any static host
(Netlify, Cloudflare Pages, Vercel) works the same way with no build command
and the repository root as the output folder.

## Notes

- Chart.js (pinned to 4.4.1, jsDelivr) and Font Awesome 6.4.0 (cdnjs) load
  from CDNs. Before a public launch, add `integrity="sha384-..."` hashes to
  both tags, or copy the files into the repository.
- A Content-Security-Policy in `index.html` blocks any network request or
  form post, so the demo cannot send what people type. Connecting a real
  back end means changing `connect-src` and `form-action` there.
