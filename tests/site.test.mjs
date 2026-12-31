// Checks for the static SyncAddis prototype. No packages needed:
//   node --test
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const script = readFileSync(new URL('../app.js', import.meta.url), 'utf8');
const robots = readFileSync(new URL('../robots.txt', import.meta.url), 'utf8');
const sitemap = readFileSync(new URL('../sitemap.xml', import.meta.url), 'utf8');
const ids = [...html.matchAll(/\sid="([^"]+)"/g)].map(m => m[1]);

test('every id is unique', () => {
    const seen = new Set();
    for (const id of ids) {
        assert.ok(!seen.has(id), `duplicate id ${id}`);
        seen.add(id);
    }
});

test('every page, section, element and label the code points to exists', () => {
    const has = new Set(ids);
    for (const [, id] of script.matchAll(/getElementById\('([^'+]+)'\)/g)) assert.ok(has.has(id), id);
    for (const [, p] of (html + script).matchAll(/(?:showPage\('|data-page=")([\w-]+)/g)) assert.ok(has.has(`${p}-page`), p);
    for (const [, s] of (html + script).matchAll(/(?:showAdminSection\('|data-section=")([\w-]+)/g)) assert.ok(has.has(`admin-${s}-section`), s);
    for (const [, f] of html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) assert.ok(has.has(f), `label for ${f}`);
});

test('no links lead nowhere and nothing claims to be official', () => {
    for (const [, href] of html.matchAll(/<a\s[^>]*href="([^"]*)"/g)) assert.equal(href, '#');
    for (const tag of html.matchAll(/<a\s[^>]*href="#"[^>]*>/g)) assert.match(tag[0], /data-(page|section|action)="/);
    assert.doesNotMatch(html, /the official e-government platform|Trusted by/i);
    assert.match(html, /not an official Addis Ababa City Administration service/);
});

test('no inline script or handlers, and every CDN file is pinned by hash', () => {
    assert.doesNotMatch(html, /\son[a-z]+="/i, 'inline event handler');
    for (const [, attrs, body] of html.matchAll(/<script([^>]*)>([\s\S]*?)<\/script>/g)) {
        // Only data blocks (JSON-LD) may sit inline; they never run.
        if (body.trim()) assert.match(attrs, /type="application\/ld\+json"/);
    }
    const csp = html.match(/http-equiv="Content-Security-Policy" content="([^"]+)"/)[1];
    const scriptSrc = csp.split(';').find(d => d.trim().startsWith('script-src'));
    assert.doesNotMatch(scriptSrc, /unsafe-inline|unsafe-eval/);
    assert.match(csp, /connect-src 'none'/);
    assert.match(csp, /form-action 'none'/);
    for (const [tag] of html.matchAll(/<(?:script|link)\s[^>]*(?:src|href)="https:[^>]*>/g)) {
        if (/rel="canonical"/.test(tag)) continue;
        assert.match(tag, /integrity="sha(256|384|512)-[A-Za-z0-9+/=]+"/, tag);
        assert.match(tag, /crossorigin="anonymous"/, tag);
    }
    assert.match(script, /CHART_JS_SRI = 'sha384-[A-Za-z0-9+/=]{64}'/);
    for (const [, action] of html.matchAll(/data-action="([^"]+)"/g)) {
        assert.ok(script.includes(`'${action}':`) || script.includes(`${action}:`), `no handler for ${action}`);
    }
});

test('demo sign-in forms hold no password', () => {
    for (const [tag] of html.matchAll(/<input[^>]*type="password"[^>]*>/g)) {
        assert.doesNotMatch(tag, /\svalue=/, tag);
        assert.doesNotMatch(tag, /\srequired/, tag);
    }
});

test('SEO tags are present and never claim to be official', () => {
    assert.match(html, /<html lang="en">/);
    assert.equal((html.match(/<h1[\s>]/g) || []).length, 1, 'exactly one h1');
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    assert.match(title, /prototype/i);
    const desc = html.match(/<meta name="description" content="([^"]+)"/)[1];
    assert.ok(desc.length >= 70 && desc.length <= 300, `description length ${desc.length}`);
    assert.match(desc, /Not an official/);
    for (const p of ['og:title', 'og:description', 'og:url', 'og:type']) assert.match(html, new RegExp(`property="${p}" content="[^"]+"`), p);
    assert.match(html, /name="twitter:card" content="summary"/);
    // JSON-LD must parse and must not present the site as a government body.
    const ld = JSON.parse(html.match(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/)[1]);
    assert.equal(ld['@type'], 'WebSite');
    assert.doesNotMatch(JSON.stringify(ld), /GovernmentOrganization|GovernmentService/);
    assert.match(ld.description, /Not an official/);
    // One domain everywhere, so replacing the placeholder is one search.
    const canonical = html.match(/rel="canonical" href="([^"]+)"/)[1];
    assert.match(html, new RegExp(`property="og:url" content="${canonical}"`));
    assert.equal(ld.url, canonical);
    assert.ok(sitemap.includes(`<loc>${canonical}</loc>`));
    assert.ok(robots.includes(`Sitemap: ${canonical}sitemap.xml`));
});

test('css braces balance', () => {
    assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length);
});

// A tiny stand-in for the DOM, just enough to run the page script.
function makeDom() {
    const doc = { activeElement: null, readyState: 'complete', listeners: {}, inserted: [] };
    const byId = new Map();
    const el = (name) => {
        const classes = new Set();
        const attrs = new Map();
        const kids = new Map();
        const e = {
            name, style: {}, dataset: {}, innerText: '', textContent: '',
            isConnected: true, offsetParent: {}, parentNode: { appendChild() {} },
            classList: {
                add: c => classes.add(c), remove: c => classes.delete(c),
                contains: c => classes.has(c),
                toggle: (c, on) => (on ? classes.add(c) : classes.delete(c)),
            },
            setAttribute: (k, v) => attrs.set(k, String(v)),
            removeAttribute: k => attrs.delete(k),
            getAttribute: k => (attrs.has(k) ? attrs.get(k) : null),
            focus() { doc.activeElement = e; },
            addEventListener() {}, scrollIntoView() {}, reset() {},
            appendChild(child) { doc.inserted.push(child); }, insertBefore(child) { doc.inserted.push(child); },
            remove() { e.removed = true; },
            closest: () => e,
            cloneNode: () => el(`${name}-clone`),
            contains: () => true,
            querySelector: sel => {
                if (!kids.has(sel)) kids.set(sel, el(`${name} ${sel}`));
                return kids.get(sel);
            },
            querySelectorAll: () => [],
        };
        return e;
    };
    Object.assign(doc, {
        getElementById(id) {
            if (!byId.has(id)) byId.set(id, el(`#${id}`));
            return byId.get(id);
        },
        querySelector(sel) {
            const key = `q:${sel}`;
            if (!byId.has(key)) byId.set(key, el(sel));
            return byId.get(key);
        },
        querySelectorAll: () => [],
        addEventListener(type, fn) { doc.listeners[type] = fn; },
        createElement: tag => el(tag),
        head: el('head'),
        documentElement: el('html'),
    });
    return doc;
}

function loadPage() {
    const document = makeDom();
    const timers = new Map();
    let next = 1;
    const ctx = {
        document,
        window: { scrollTo() {}, matchMedia: () => ({ matches: false }) },
        getComputedStyle: () => ({ getPropertyValue: () => '#000' }),
        setTimeout: (fn) => { const id = next++; timers.set(id, fn); return id; },
        clearTimeout: id => timers.delete(id),
        runTimers() { for (const [id, fn] of [...timers]) { timers.delete(id); fn(); } },
    };
    vm.createContext(ctx);
    vm.runInContext(`${script}\n;globalThis.__state = () => ({ activeUser, chartLibLoading });`, ctx);
    return ctx;
}

test('application IDs use the sample card prefixes and never repeat', () => {
    const page = loadPage();
    const always123 = () => 0.026; // floor(0.026 * 900) + 100 = 123
    assert.equal(page.makeAppId('birth', 2026, new Set(), always123), 'BC-2026-123');
    assert.equal(page.makeAppId('marriage', 2026, new Set(), always123), 'MC-2026-123');
    assert.equal(page.makeAppId('business', 2026, new Set(), always123), 'BP-2026-123');
    const taken = new Set(['BC-2026-123', 'BC-2026-1000']);
    assert.equal(page.makeAppId('birth', 2026, taken, always123), 'BC-2026-1001');
});

test('logging out during the sign-in delay keeps you signed out', () => {
    const page = loadPage();
    page.login('citizen');
    page.logout();
    page.runTimers();
    assert.equal(page.__state().activeUser, null);
    const btn = page.document.querySelector('#login-page .btn-login-submit');
    assert.equal(btn.disabled, false);
});

test('a second sign-in replaces the first one still waiting', () => {
    const page = loadPage();
    page.login('citizen');
    page.login('admin');
    page.runTimers();
    assert.equal(page.__state().activeUser.type, 'admin');
    assert.equal(page.document.getElementById('citizenWelcome').innerText, '');
});

test('log out resets the citizen welcome', () => {
    const page = loadPage();
    page.login('citizen');
    page.runTimers();
    assert.match(page.document.getElementById('citizenWelcome').innerText, /Welcome back/);
    page.logout();
    assert.equal(page.document.getElementById('citizenWelcome').innerText, 'Welcome to SyncAddis Citizen Portal');
});

test('closing the dialog gives focus back to the submit button', () => {
    const page = loadPage();
    const submit = page.document.querySelector('#apply-birth-page .btn-submit-application');
    submit.focus();
    page.submitApplication('birth');
    assert.notEqual(page.document.activeElement, submit);
    page.closeModal();
    assert.equal(page.document.activeElement, submit);
});

test('opening a page moves focus to its heading', () => {
    const page = loadPage();
    page.showPage('apply-business');
    const heading = page.document.activeElement;
    assert.ok(heading);
    assert.equal(heading.getAttribute('tabindex'), '-1');
});

test('buttons and links work through their data- attributes', () => {
    const page = loadPage();
    const link = page.document.createElement('a');
    link.tagName = 'A';
    link.dataset.page = 'apply-marriage';
    let prevented = false;
    page.document.listeners.click({ target: link, preventDefault() { prevented = true; } });
    assert.ok(prevented, 'a link with href="#" must not jump');
    assert.ok(page.document.getElementById('apply-marriage-page').classList.contains('active'));

    const form = page.document.createElement('form');
    form.dataset.login = 'citizen';
    let sent = true;
    page.document.listeners.submit({ target: form, preventDefault() { sent = false; } });
    assert.equal(sent, false, 'forms are never really submitted');
    page.runTimers();
    assert.equal(page.__state().activeUser.type, 'citizen');
});

test('a new application card says Submitted in the submitted colour', () => {
    const page = loadPage();
    page.addApplicationCard('Birth Certificate', 'BC-2026-123', 'Jan 1, 2026');
    const card = page.document.inserted.at(-1);
    const badge = card.querySelector('.status-badge');
    assert.ok(badge.classList.contains('status-pending'));
    assert.ok(!badge.classList.contains('status-processing'));
});

test('Chart.js loads only for the admin, pinned by hash, and can retry after a failure', async () => {
    const page = loadPage();
    page.login('citizen');
    page.runTimers();
    assert.equal(page.document.inserted.filter(n => n.name === 'script').length, 0);

    page.login('admin');
    page.runTimers();
    const tags = () => page.document.inserted.filter(n => n.name === 'script');
    assert.equal(tags().length, 1);
    const tag = tags()[0];
    assert.match(tag.src, /^https:\/\/cdn\.jsdelivr\.net\/npm\/chart\.js@4\.4\.1\//);
    assert.match(tag.integrity, /^sha384-/);
    assert.equal(tag.crossOrigin, 'anonymous');

    tag.onerror();
    await new Promise(r => setImmediate(r));
    assert.equal(page.document.getElementById('applicationsChart').dataset.fallback, '1');
    assert.equal(page.__state().chartLibLoading, null);

    page.logout();
    page.login('admin');
    page.runTimers();
    assert.equal(tags().length, 2, 'a later admin sign-in tries again');
});
