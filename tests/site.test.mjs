// Checks for the static SyncAddis prototype. No packages needed:
//   node --test tests/
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const css = readFileSync(new URL('../index.css', import.meta.url), 'utf8');
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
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
    for (const [, id] of html.matchAll(/getElementById\('([^'+]+)'\)/g)) assert.ok(has.has(id), id);
    for (const [, p] of html.matchAll(/showPage\('([^']+)'/g)) assert.ok(has.has(`${p}-page`), p);
    for (const [, s] of html.matchAll(/showAdminSection\('([^']+)'/g)) assert.ok(has.has(`admin-${s}-section`), s);
    for (const [, f] of html.matchAll(/<label[^>]*\sfor="([^"]+)"/g)) assert.ok(has.has(f), `label for ${f}`);
});

test('no links lead nowhere and nothing claims to be official', () => {
    for (const [, href] of html.matchAll(/<a\s[^>]*href="([^"]*)"/g)) assert.equal(href, '#');
    for (const tag of html.matchAll(/<a\s[^>]*href="#"[^>]*>/g)) assert.match(tag[0], /preventDefault\(\)/);
    assert.doesNotMatch(html, /the official e-government platform|Trusted by/i);
    assert.match(html, /not an official Addis Ababa City Administration service/);
});

test('css braces balance', () => {
    assert.equal((css.match(/{/g) || []).length, (css.match(/}/g) || []).length);
});

// A tiny stand-in for the DOM, just enough to run the page script.
function makeDom() {
    const doc = { activeElement: null };
    const byId = new Map();
    const el = (name) => {
        const classes = new Set();
        const attrs = new Map();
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
            appendChild() {}, insertBefore() {}, remove() {},
            cloneNode: () => el(`${name}-clone`),
            contains: () => true,
            querySelector: sel => el(`${name} ${sel}`),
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
        addEventListener() {},
        createElement: tag => el(tag),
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
    vm.runInContext(`${script}\n;globalThis.__state = () => ({ activeUser });`, ctx);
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
