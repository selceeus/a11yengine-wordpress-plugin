const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { root, load, viewMarkup } = require('./ui-fixture.cjs');
const path = require('node:path');

test('admin CSS overrides only the A11yEngine menu icon', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.setContent('<style>#adminmenu .wp-menu-image img { opacity: 0.6; }</style><ul id="adminmenu"><li class="toplevel_page_a11yengine"><span class="wp-menu-image"><img alt="" /></span></li><li class="toplevel_page_other"><span class="wp-menu-image"><img alt="" /></span></li></ul>');
        await page.addStyleTag({ path: path.join(root, 'css', 'admin.css') });
        assert.equal(await page.locator('.toplevel_page_a11yengine img').evaluate(image => getComputedStyle(image).opacity), '1');
        assert.deepEqual(await page.locator('.toplevel_page_a11yengine img').evaluate(image => {
            const { width, height } = getComputedStyle(image);
            return { width, height };
        }), { width: '20px', height: '20px' });
        assert.equal(await page.locator('.toplevel_page_other img').evaluate(image => getComputedStyle(image).opacity), '0.6');
    } finally {
        await browser.close();
    }
});

const result = data => ({ data, error: null, staleError: null, fetchedAt: 1700000000 });
const issue = { id: 101, page_url: 'https://example.test/about/', rule_key: 'image-alt', severity: 'high', wcag_criteria: '1.1.1', status: 'open', description: '<img src=x onerror="window.injected=true">', first_detected_at: null, previewUrl: '/about/?a11ye_issue=101&a11ye_nonce=preview-nonce' };
const links = Object.fromEntries(['overview', 'issues', 'clusters', 'priorities', 'content', 'scans', 'settings'].map(name => [name, `https://example.test/wp-admin/admin.php?page=a11yengine${name === 'overview' ? '' : `-${name}`}`]));
const shared = {
    postUrl: 'https://example.test/wp-admin/admin-post.php', ajaxUrl: 'https://example.test/wp-admin/admin-ajax.php',
    logoUrl: 'https://example.test/wp-content/plugins/a11yengine-wordpress/logo.svg', propertySelected: true,
    forms: { connection: 'connection-nonce', property: 'property-nonce', refresh: 'refresh-nonce', scan: 'scan-nonce', generate: 'generate-nonce', status: 'status-nonce', webmcp: 'webmcp-nonce', placement: 'placement-nonce' },
    connection: { origin: 'https://a11yengine.local', hasKey: true, propertyId: '7', propertySlug: 'example' },
    siteUrl: 'https://example.test/', links, notice: { message: 'Connection saved.', error: false },
};
const overview = { ...shared, view: 'overview', risk: result({ risk_score: null, snapshot_date: null, issue_counts: { high: 3, total: 3 }, generated_at: 'now' }) };
const settings = { ...shared, view: 'settings', frontendPosition: 'right', properties: result({ data: [{ id: 7, name: 'Example', base_url: 'https://example.test' }], generated_at: 'now' }) };
const pageView = { view: 'page', published: true, postId: 42, allUrl: links.issues, result: result({ data: [issue], meta: { total: 1 }, generated_at: 'now' }), priorities: null, clusters: null, content: null, freshness: null, rescan: null };
const cors = { 'Access-Control-Allow-Origin': '*' };

test('editor filters the loaded issues without presenting partial counts as totals', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const second = { ...issue, id: 102, rule_key: 'keyboard-trap', severity: 'critical' };
        await load(page, [['a11ye-page-42', {
            ...pageView, editor: 'classic',
            result: result({ data: [issue, second], meta: { total: 55 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 55, critical: 1, high: 54, medium: 0, low: 0 } }], generated_at: 'now' }),
        }]]);
        await page.getByText('Showing the first 2 of 55 issues. Filters apply only to those shown.').waitFor();
        await page.getByText('Classic editor content cannot be located to an element.', { exact: false }).first().waitFor();
        assert.deepEqual(await page.getByRole('button', { name: 'Critical 1', exact: true }).evaluate(button => {
            const style = getComputedStyle(button);
            return { borderStyle: style.borderStyle, borderWidth: style.borderWidth, borderRadius: style.borderRadius };
        }), { borderStyle: 'solid', borderWidth: '1px', borderRadius: '8px' });
        await page.getByRole('button', { name: 'Critical 1', exact: true }).click();
        assert.equal(await page.getByRole('button', { name: /keyboard-trap/ }).count(), 1);
        assert.equal(await page.getByRole('button', { name: /image-alt/ }).count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Critical 1' }).getAttribute('aria-pressed'), 'true');
        await page.getByRole('button', { name: 'Low 0', exact: true }).click();
        await page.getByText('No shown issues match this severity.').waitFor();
        assert.equal(await page.locator('#a11ye-page-42').evaluate(host => {
            const panel = host.shadowRoot.querySelector('.a11ye-editor');
            return panel.scrollWidth <= panel.clientWidth;
        }), true);
        await assertAccessible(page, '#a11ye-page-42');
    } finally {
        await browser.close();
    }
});

test('editor issue filters and details work with the keyboard at 320px', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const critical = { ...issue, id: 102, rule_key: 'keyboard-trap', severity: 'critical' };
        await load(page, [['a11ye-page-42', {
            ...pageView,
            result: result({ data: [issue, critical], meta: { total: 2 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 2, critical: 1, high: 1, medium: 0, low: 0 } }], generated_at: 'now' }),
        }]]);
        const active = () => page.locator('#a11ye-page-42').evaluate(host => host.shadowRoot.activeElement?.textContent.trim());
        await page.getByRole('button', { name: 'All 2' }).waitFor();
        await page.keyboard.press('Tab');
        assert.equal(await active(), 'All 2');
        await page.keyboard.press('Tab');
        assert.equal(await active(), 'Critical 1');
        await page.keyboard.press('Space');
        assert.equal(await page.getByRole('button', { name: 'Critical 1' }).getAttribute('aria-pressed'), 'true');
        for (let i = 0; i < 4; i++) await page.keyboard.press('Tab');
        assert.match(await active(), /keyboard-trap/);
        await page.keyboard.press('Enter');
        assert.equal(await page.getByRole('button', { name: /keyboard-trap/ }).getAttribute('aria-expanded'), 'true');
        await page.keyboard.press('Tab');
        assert.match(await active(), /Preview locations/);
        assert.equal(await page.locator('#a11ye-page-42').evaluate(host => {
            const panel = host.shadowRoot.querySelector('.a11ye-editor');
            return panel.scrollWidth <= panel.clientWidth;
        }), true);
    } finally {
        await browser.close();
    }
});

test('block editor sidebar moves the existing shadow view and restores focus on Escape', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const data = { ...pageView, editor: 'block', logoUrl: '/favicon.svg' };
        await page.setContent(`<!doctype html><html lang="en"><head><title>Editor</title></head><body><button id="sidebar-trigger"><span data-a11ye-sidebar-icon></span>Sidebar</button><div id="a11ye-sidebar-storage" hidden>${viewMarkup('a11ye-page-42', data)}</div><div id="wp-panel"></div></body></html>`);
        await page.evaluate(() => {
            window.location.hash = '#a11yengine-page';
            window.sidebarActions = [];
            window.wp = {
                editPost: { PluginSidebar: function Sidebar() {} },
                plugins: { registerPlugin: (name, plugin) => { window.registeredSidebar = { name, ...plugin }; } },
                data: { dispatch: () => ({
                    openGeneralSidebar: name => window.sidebarActions.push(`open:${name}`),
                    closeGeneralSidebar: () => window.sidebarActions.push('close'),
                }) },
                domReady: callback => callback(),
                element: {
                    createElement: (type, props, ...children) => ({ type, props: { ...props, children } }),
                    useRef: () => ({ current: document.getElementById('wp-panel') }),
                    useState: initial => [initial, value => { window.updatedTotal = value; }],
                    useEffect: callback => { const cleanup = callback(); if (cleanup) window.sidebarCleanup = cleanup; },
                },
            };
        });
        await page.addScriptTag({ path: path.join(root, 'js', 'ui.js') });
        await page.addScriptTag({ path: path.join(root, 'js', 'editor-sidebar.js') });
        await page.evaluate(() => {
            const plugin = window.registeredSidebar.render();
            const panel = plugin.props.children[0].type();
            document.getElementById('wp-panel').addEventListener('keydown', panel.props.onKeyDown);
        });
        await page.getByRole('heading', { name: 'Page accessibility' }).waitFor();
        assert.equal(await page.locator('#wp-panel #a11ye-page-42').count(), 1);
        assert.deepEqual(await page.evaluate(() => window.sidebarActions), ['open:a11yengine/page']);
        await page.getByRole('button', { name: /image-alt/ }).focus();
        await page.keyboard.press('Escape');
        await page.waitForFunction(() => document.activeElement.id === 'sidebar-trigger');
        assert.equal(await page.evaluate(() => document.activeElement.id), 'sidebar-trigger');
        assert.deepEqual(await page.evaluate(() => window.sidebarActions), ['open:a11yengine/page', 'close']);
        await page.evaluate(() => window.sidebarCleanup());
        assert.equal(await page.locator('#a11ye-sidebar-storage #a11ye-page-42').count(), 1);
    } finally {
        await browser.close();
    }
});

test('launcher opens a private non-modal overlay from either trigger and paginates safely', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        const launcher = { view: 'frontend-launcher', postId: 42, nonce: 'page-nonce', ajaxUrl: shared.ajaxUrl, logoUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>', position: 'right' };
        const frontend = {
            issues: result({ data: [issue], meta: { page: 1, total: 51, last_page: 2 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 51, critical: 1, high: 48, medium: 2, low: 0 } }], generated_at: 'now' }),
            previousUrl: null, nextUrl: '/about/?page=2', closeUrl: '/about/', editorUrl: '/editor',
        };
        const requested = [];
        let unavailable = false;
        await page.route(shared.ajaxUrl, async route => {
            const body = route.request().postData();
            requested.push(body);
            if (unavailable) {
                await route.fulfill({ json: { success: true, data: { ...frontend, issues: { data: null, error: 'Issues unavailable.', staleError: null, fetchedAt: null } } }, headers: cors });
            } else if (body.includes('name="page"\r\n\r\n2') && requested.length === 2) {
                await route.fulfill({ status: 500, json: { success: false, data: { message: 'Temporary failure.' } }, headers: cors });
            } else {
                const second = body.includes('name="page"\r\n\r\n2');
                await route.fulfill({ json: { success: true, data: second ? { ...frontend, issues: result({ ...frontend.issues.data, meta: { page: 2, total: 51, last_page: 2 } }), previousUrl: '/about/?page=1', nextUrl: null } : frontend }, headers: cors });
            }
        });
        await load(page, [['a11ye-frontend-launcher', launcher]], '<main><h1>Page</h1><button id="under-panel" style="position:fixed;right:30px;bottom:120px">Page action</button></main>');
        const floating = page.getByRole('button', { name: 'Open A11yengine page issues' });
        await floating.waitFor();
        assert.equal(requested.length, 0);
        await page.evaluate(() => document.body.insertAdjacentHTML('beforeend', '<div id="wp-admin-bar-a11yengine-page-issues"><a href="/fallback">A11yengine</a></div>'));
        const toolbar = page.locator('#wp-admin-bar-a11yengine-page-issues a');
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a')?.getAttribute('aria-haspopup') === 'dialog');
        await toolbar.focus();
        await toolbar.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'A11yengine page issues' });
        await dialog.waitFor();
        await page.getByText('51 active issues: 1 critical, 48 high, 2 medium, 0 low.').waitFor();
        assert.match(requested[0], /name="_wpnonce"\r\n\r\npage-nonce/);
        assert.match(requested[0], /name="post_id"\r\n\r\n42/);
        assert.equal(await toolbar.getAttribute('aria-expanded'), 'true');
        const bounds = await dialog.boundingBox();
        assert.equal(bounds.width, 600);
        assert.equal(bounds.height, 400);
        await page.getByRole('button', { name: 'Next issues' }).click();
        await page.getByRole('alert').filter({ hasText: 'Temporary failure.' }).waitFor();
        await page.getByRole('button', { name: 'Try loading issues again' }).click();
        await page.getByText('Page 2 of 2; 51 active issues.').waitFor();
        assert.match(requested[2], /name="page"\r\n\r\n2/);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-frontend-launcher']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
        await page.locator('#under-panel').focus();
        assert.equal(await dialog.getAttribute('data-avoid-focus'), 'true');
        assert.equal(await page.locator('#under-panel').evaluate(element => document.activeElement === element), true);
        await dialog.getByRole('button', { name: 'Close', exact: true }).click();
        await page.waitForFunction(() => document.activeElement === document.querySelector('#wp-admin-bar-a11yengine-page-issues a'));
        assert.equal(await toolbar.evaluate(element => document.activeElement === element), true);
        await floating.focus();
        await floating.press('Enter');
        await dialog.waitFor();
        await dialog.press('Escape');
        await page.waitForFunction(() => {
            const root = document.querySelector('#a11ye-frontend-launcher').shadowRoot;
            return root.activeElement === root.querySelector('.a11ye-launcher');
        });
        assert.equal(await floating.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.waitForFunction(() => document.querySelector('#a11ye-frontend-launcher').shadowRoot.querySelector('.a11ye-launcher').getAttribute('aria-expanded') === 'false');
        assert.equal(await floating.getAttribute('aria-expanded'), 'false');
        await page.setViewportSize({ width: 320, height: 640 });
        unavailable = true;
        await floating.click();
        const mobile = await dialog.boundingBox();
        assert.ok(mobile.x >= 0 && mobile.x + mobile.width <= 320);
        assert.ok(mobile.height <= 320);
        await page.getByText('Issues unavailable.').waitFor();
        await page.getByText('Page issue details are unavailable.').waitFor();
    } finally {
        await browser.close();
    }
});

test('floating launcher follows each configured position', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1200, height: 800 } });
        for (const position of ['left', 'center', 'right']) {
            await load(page, [['a11ye-frontend-launcher', { view: 'frontend-launcher', postId: 42, nonce: 'page-nonce', ajaxUrl: shared.ajaxUrl, logoUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>', position }]]);
            const button = page.getByRole('button', { name: 'Open A11yengine page issues' });
            await button.waitFor();
            const box = await button.boundingBox();
            if (position === 'left') {
                assert.equal(box.x, 16);
                const style = await button.evaluate(element => {
                    const css = getComputedStyle(element);
                    return { position: css.position, zIndex: css.zIndex, bottom: css.bottom, background: css.backgroundColor, border: css.border, radius: css.borderRadius, display: css.display, placeItems: css.placeItems, shadow: css.boxShadow, width: css.width, height: css.height };
                });
                assert.deepEqual(style, { position: 'fixed', zIndex: '99998', bottom: '16px', background: 'rgb(255, 255, 255)', border: '2px solid rgb(255, 255, 255)', radius: '50%', display: 'grid', placeItems: 'center', shadow: 'rgba(0, 0, 0, 0.3) 1px 2px 4px 0px', width: '56px', height: '56px' });
                await page.keyboard.press('Tab');
                assert.equal(await button.evaluate(element => element.matches(':focus-visible')), true);
                assert.deepEqual(await button.evaluate(element => {
                    const css = getComputedStyle(element);
                    return { outlineWidth: css.outlineWidth, outlineColor: css.outlineColor, shadow: css.boxShadow };
                }), { outlineWidth: '2px', outlineColor: 'rgb(23, 23, 23)', shadow: 'rgb(23, 23, 23) 0px 0px 0px 6px' });
            }
            if (position === 'center') assert.equal(box.x + box.width / 2, 600);
            if (position === 'right') assert.equal(box.x + box.width, 1184);
        }
    } finally {
        await browser.close();
    }
});

test('launcher toggles the dialog accessibly by pointer and keyboard', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const frontend = {
            issues: result({ data: [], meta: { page: 1, total: 0, last_page: 1 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 0, critical: 0, high: 0, medium: 0, low: 0 } }], generated_at: 'now' }),
            previousUrl: null, nextUrl: null, closeUrl: '/about/', editorUrl: '/editor',
        };
        await page.route(shared.ajaxUrl, route => route.fulfill({ json: { success: true, data: frontend }, headers: cors }));
        await load(page, [['a11ye-frontend-launcher', { view: 'frontend-launcher', postId: 42, nonce: 'page-nonce', ajaxUrl: shared.ajaxUrl, logoUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>', position: 'right' }]], '<main><h1>Page</h1></main><div id="wp-admin-bar-a11yengine-page-issues"><a href="/fallback">A11yengine</a></div>');
        const open = page.getByRole('button', { name: 'Open A11yengine page issues' });
        const close = page.getByRole('button', { name: 'Close A11yengine page issues' });
        const toolbar = page.locator('#wp-admin-bar-a11yengine-page-issues a');
        await open.waitFor();
        assert.equal(await open.getAttribute('aria-expanded'), 'false');
        assert.equal(await open.locator('img').getAttribute('alt'), '');
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a')?.getAttribute('aria-haspopup') === 'dialog');
        await toolbar.click();
        const dialog = page.getByRole('dialog', { name: 'A11yengine page issues' });
        await dialog.waitFor();
        await close.waitFor();
        assert.equal(await close.getAttribute('aria-expanded'), 'true');
        assert.equal(await close.getAttribute('aria-controls'), 'a11ye-page-issues-dialog');
        await close.click();
        await open.waitFor();
        assert.equal(await dialog.count(), 0);
        assert.equal(await open.getAttribute('aria-expanded'), 'false');
        assert.equal(await open.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a').getAttribute('aria-expanded') === 'false');
        await open.press('Space');
        await close.waitFor();
        assert.equal(await close.getAttribute('aria-expanded'), 'true');
        assert.equal(await dialog.isVisible(), true);
        await close.focus();
        await close.press('Enter');
        await open.waitFor();
        assert.equal(await dialog.count(), 0);
        assert.equal(await open.evaluate(element => element.getRootNode().activeElement === element), true);
        await open.press('Enter');
        await dialog.waitFor();
        await dialog.press('Escape');
        await open.waitFor();
        assert.equal(await open.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-frontend-launcher']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
    } finally {
        await browser.close();
    }
});

test('toolbar toggles the dialog and synchronizes both launchers', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const frontend = {
            issues: result({ data: [], meta: { page: 1, total: 0, last_page: 1 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 0, critical: 0, high: 0, medium: 0, low: 0 } }], generated_at: 'now' }),
            previousUrl: null, nextUrl: null, closeUrl: '/about/', editorUrl: '/editor',
        };
        await page.route(shared.ajaxUrl, route => route.fulfill({ json: { success: true, data: frontend }, headers: cors }));
        await load(page, [['a11ye-frontend-launcher', { view: 'frontend-launcher', postId: 42, nonce: 'page-nonce', ajaxUrl: shared.ajaxUrl, logoUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>', position: 'right' }]], '<main><h1>Page</h1></main><div id="wp-admin-bar-a11yengine-page-issues"><a href="/fallback">A11yengine</a></div>');
        const toolbar = page.locator('#wp-admin-bar-a11yengine-page-issues a');
        const dialog = page.getByRole('dialog', { name: 'A11yengine page issues' });
        const floatingOpen = page.getByRole('button', { name: 'Open A11yengine page issues' });
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a')?.getAttribute('aria-expanded') === 'false');
        const originalUrl = page.url();

        await toolbar.click();
        await dialog.waitFor();
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a').getAttribute('aria-expanded') === 'true');
        assert.equal(await page.getByRole('button', { name: 'Close A11yengine page issues' }).getAttribute('aria-expanded'), 'true');
        await toolbar.click();
        await floatingOpen.waitFor();
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a').getAttribute('aria-expanded') === 'false');
        assert.equal(await dialog.count(), 0);
        assert.equal(await toolbar.evaluate(element => document.activeElement === element), true);

        await toolbar.press('Enter');
        await dialog.waitFor();
        await toolbar.focus();
        await toolbar.press('Enter');
        await floatingOpen.waitFor();
        assert.equal(await dialog.count(), 0);
        assert.equal(await toolbar.evaluate(element => document.activeElement === element), true);

        await floatingOpen.click();
        await dialog.waitFor();
        await toolbar.click();
        await floatingOpen.waitFor();
        await page.waitForFunction(() => document.querySelector('#wp-admin-bar-a11yengine-page-issues a').getAttribute('aria-expanded') === 'false');
        assert.equal(await toolbar.evaluate(element => document.activeElement === element), true);
        assert.equal(page.url(), originalUrl);
        assert.equal(await toolbar.getAttribute('href'), '/fallback');
    } finally {
        await browser.close();
    }
});

test('private issues links open the overlay with their existing results', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const initialIssues = {
            issues: result({ data: [issue], meta: { page: 2, total: 51, last_page: 2 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 51, critical: 1, high: 48, medium: 2, low: 0 } }], generated_at: 'now' }),
            previousUrl: '/about/?page=1', nextUrl: null, closeUrl: '/about/', editorUrl: '/editor',
        };
        let requests = 0;
        await page.route(shared.ajaxUrl, route => { requests++; return route.abort(); });
        await load(page, [['a11ye-frontend-launcher', { view: 'frontend-launcher', postId: 42, nonce: 'page-nonce', ajaxUrl: shared.ajaxUrl, logoUrl: 'data:image/svg+xml,<svg xmlns="http://www.w3.org/2000/svg"></svg>', position: 'right', initialIssues }]], '<main><h1>Page</h1></main>');
        const dialog = page.getByRole('dialog', { name: 'A11yengine page issues' });
        await dialog.waitFor();
        await dialog.getByText('Page 2 of 2; 51 active issues.').waitFor();
        assert.equal(requests, 0);
        await page.getByRole('button', { name: 'Close A11yengine page issues' }).press('Space');
        const launcher = page.getByRole('button', { name: 'Open A11yengine page issues' });
        await page.waitForFunction(() => {
            const root = document.querySelector('#a11ye-frontend-launcher').shadowRoot;
            return root.activeElement === root.querySelector('.a11ye-launcher');
        });
        assert.equal(await launcher.getAttribute('aria-expanded'), 'false');
    } finally {
        await browser.close();
    }
});

test('frontend toolbar icon uses the requested width', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [], '<div id="wpadminbar"><img class="a11ye-toolbar-icon" alt="" width="20" height="20"></div>');
        assert.equal(await page.locator('.a11ye-toolbar-icon').evaluate(element => getComputedStyle(element).width), '20px');
        await page.addStyleTag({ content: 'html { font-size: 20px; }' });
        assert.equal(await page.locator('.a11ye-toolbar-icon').evaluate(element => getComputedStyle(element).width), '25px');
    } finally {
        await browser.close();
    }
});

test('launcher placement settings require an explicit save', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-settings', { ...settings, notice: null }]]);
        const bottomRight = page.getByRole('radio', { name: 'Bottom right' });
        await bottomRight.waitFor();
        assert.equal(await bottomRight.isChecked(), true);
        let requests = 0;
        await page.route(shared.ajaxUrl, route => {
            requests++;
            return route.fulfill({ json: { success: true, data: { ...settings, frontendPosition: 'center', notice: { message: 'Launcher position saved.', error: false } } }, headers: cors });
        });
        await page.getByRole('radio', { name: 'Bottom center' }).check();
        assert.equal(requests, 0);
        const [request] = await Promise.all([page.waitForRequest(shared.ajaxUrl), page.getByRole('button', { name: 'Save launcher position' }).click()]);
        assert.match(request.postData(), /name="_wpnonce"\r\n\r\nplacement-nonce/);
        assert.match(request.postData(), /name="position"\r\n\r\ncenter/);
        await page.getByText('Launcher position saved.').waitFor();
    } finally {
        await browser.close();
    }
});

test('frontend issues panel presents paginated page-wide counts and errors accessibly', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
        const frontend = {
            view: 'frontend-issues',
            issues: result({ data: [issue], meta: { page: 1, total: 51, last_page: 2 }, generated_at: 'now' }),
            counts: result({ data: [{ counts: { total: 51, critical: 1, high: 48, medium: 2, low: 0 } }], generated_at: 'now' }),
            previousUrl: null, nextUrl: '/about/?page=2', closeUrl: '/about/', editorUrl: '/wp-admin/post.php?post=42',
        };
        await load(page, [['a11ye-frontend-issues', frontend]]);
        const heading = page.getByRole('heading', { name: 'Accessibility issues for this page' });
        await heading.waitFor();
        await heading.evaluate(element => new Promise(resolve => requestAnimationFrame(() => resolve())));
        assert.equal(await heading.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.getByText('51 active issues: 1 critical, 48 high, 2 medium, 0 low.').waitFor();
        assert.equal(await page.getByRole('link', { name: 'Next issues' }).getAttribute('href'), '/about/?page=2');
        assert.equal(await page.getByRole('link', { name: 'Preview locations for issue 101' }).getAttribute('href'), issue.previewUrl);
        assert.equal(await page.evaluate(() => window.injected), undefined);
        assert.equal(await page.locator('#a11ye-frontend-issues').evaluate(host => host.scrollWidth <= document.documentElement.clientWidth), true);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-frontend-issues']));
        assert.deepEqual(audit.violations, []);

        await load(page, [['a11ye-frontend-issues', {
            ...frontend,
            issues: { data: null, error: 'Issues unavailable.', staleError: null, fetchedAt: null },
            counts: { data: null, error: 'Counts unavailable.', staleError: null, fetchedAt: null },
        }]]);
        await page.getByText('Issues unavailable.').waitFor();
        await page.getByText('Counts unavailable.').waitFor();
        assert.equal(await page.getByText('No active issues matched this URL; coverage is unknown.').count(), 0);

        await load(page, [['a11ye-frontend-issues', {
            ...frontend,
            issues: result({ data: [], meta: { page: 3, total: 51, last_page: 2 }, generated_at: 'now' }),
            previousUrl: '/about/?page=2', nextUrl: null,
        }]]);
        await page.getByText('There are no issues on this results page.').waitFor();
        assert.equal(await page.getByRole('link', { name: 'Previous issues' }).getAttribute('href'), '/about/?page=2');
        assert.equal(await page.getByText('No active issues matched this URL; coverage is unknown.').count(), 0);
    } finally {
        await browser.close();
    }
});

const linked = { ...issue, editUrl: '/wp-admin/post.php?post=42&action=edit#a11yengine-page' };
const report = items => result({ attempt: { status: 'completed', requested_at: null }, report: { generated_at: '2026-12-01T00:00:00Z', truncated: false, ...items }, generated_at: 'now' });
const screens = {
    issues: { ...shared, view: 'issues', configured: true, formAction: 'https://example.test/wp-admin/admin.php', filters: { search: '', severity: 'high', status: '', page_url: '' }, prevUrl: null, nextUrl: `${links.issues}&paged=2`, result: result({ data: [linked], meta: { page: 1, per_page: 20, total: 21, last_page: 2 }, generated_at: 'now' }) },
    priorities: { ...shared, view: 'priorities', configured: true, result: report({ issues_analyzed: 3, items: [{ rank: 1, title: 'Add alt text', rule_key: 'image-alt', severity: 'high', effort: 'easy', quick_win: true, user_impact: 'high', compliance_importance: null, rationale: '<img src=x onerror="window.injected=true">', issue: linked, active_page_count: 1, pages: [{ url: linked.page_url, editUrl: linked.editUrl, postId: 42 }] }] }) },
    clusters: { ...shared, view: 'clusters', configured: true, result: report({ issues_analyzed: 3, items: [{ name: 'Images without alternatives', suspected_component: 'Gallery', recommended_fix: 'Require alt text.', severity: 'high', priority: null, wcag_criteria: ['1.1.1'], notes: null, active_issue_count: 1, resolved_issue_count: 0, missing_issue_count: 0, active_page_count: 1, issues: [linked], issues_truncated: false }] }) },
    content: { ...shared, view: 'content', configured: true, result: report({ pages_analyzed: 1, avg_reading_level: 'Grade 9', avg_reading_time_seconds: 60, reading_metrics: [{ page_url: linked.page_url, reading_level: 'Grade 9', reading_time: '1 min', word_count: 200 }], items: [{ page_url: linked.page_url, category: 'alt_text', issue_type: null, severity: 'high', wcag_criteria: '1.1.1', current_text: null, problem: 'Image lacks alt text.', suggestion: 'Describe the photo.', suggested_alt_text: 'Team at work', element_html: '<img src="team.jpg">', writer_note: null, developer_note: 'Add an alt attribute.', issue: linked, page: null }] }) },
};

test('issues table shows local dates without times and rescan outcomes without scan numbers', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ locale: 'en-US', timezoneId: 'America/Chicago' });
        const firstDetected = '2027-01-02T00:51:51Z';
        await load(page, [['a11ye-issues', {
            ...screens.issues,
            result: result({
                data: [
                    { ...linked, first_detected_at: firstDetected, last_check: { scan_id: 79, completed_at: null, detected: true } },
                    { ...linked, id: 102, first_detected_at: firstDetected, last_check: { scan_id: 80, completed_at: null, detected: false } },
                    { ...linked, id: 103 },
                ],
                meta: { page: 1, per_page: 20, total: 3, last_page: 1 },
                generated_at: 'now',
            }),
        }]]);
        const table = page.getByRole('table', { name: 'Matching issues' });
        const rows = table.locator('tbody tr');
        await rows.first().waitFor();
        for (const width of [320, 390, 768, 1240]) {
            await page.setViewportSize({ width, height: 800 });
            assert.equal(await rows.nth(0).getByRole('cell', { name: '1/1/2027', exact: true }).count(), 1);
            assert.equal(await rows.nth(1).getByRole('cell', { name: '1/1/2027', exact: true }).count(), 1);
            assert.equal(await rows.nth(0).getByRole('cell', { name: 'Still detected', exact: true }).count(), 1);
            assert.equal(await rows.nth(1).getByRole('cell', { name: 'Not detected', exact: true }).count(), 1);
            assert.equal(await rows.nth(2).getByRole('cell', { name: 'Not available', exact: true }).count(), 2);
            assert.doesNotMatch(await table.textContent(), /6:51:51|\bscan (79|80)\b/);
        }
        await page.getByText('"Not detected" may mean that scan used different checks. Verify the fix before closing an issue.').waitFor();
        assert.equal(await rows.nth(1).getByRole('cell', { name: 'Open', exact: true }).count(), 1);
        await assertAccessible(page, '#a11ye-issues');
    } finally {
        await browser.close();
    }
});

test('issues screen reflows, preserves filter pagination and does not infer a fix', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            requests.push(route.request().postData());
            return route.fulfill({ json: { success: true, data: { message: 'Status saved.' } }, headers: cors });
        });
        await load(page, [['a11ye-issues', {
            ...screens.issues,
            nextUrl: `${links.issues}&severity=high&paged=2`,
            statusAction: { ajaxUrl: shared.ajaxUrl, nonce: 'status-change-nonce' },
            result: result({ data: [{ ...linked, last_check: { scan_id: 9, completed_at: null, detected: false } }], meta: { page: 1, per_page: 20, total: 435, last_page: 22 }, generated_at: '2026-12-01T00:00:00Z' }),
        }]]);
        await page.getByText('435 matching issues. Page 1 of 22.').waitFor();
        await page.getByText('Not detected', { exact: true }).waitFor();
        await page.getByText('"Not detected" may mean that scan used different checks. Verify the fix before closing an issue.').waitFor();
        assert.match(await page.getByRole('link', { name: 'Page 22' }).getAttribute('href'), /severity=high.*paged=22/);
        assert.equal(await page.getByRole('link', { name: 'Preview locations for issue 101' }).getAttribute('href'), issue.previewUrl);
        const select = page.getByRole('combobox', { name: 'Status for issue 101' });
        await select.focus();
        await select.selectOption('in_progress');
        assert.equal(requests.length, 0);
        await page.getByRole('button', { name: 'Save status for issue 101' }).press('Enter');
        await page.getByRole('status').filter({ hasText: 'Status saved.' }).waitFor();
        assert.match(requests[0], /name="_wpnonce"\r\n\r\nstatus-change-nonce/);
        for (const width of [320, 390, 768, 1240]) {
            await page.setViewportSize({ width, height: 800 });
            assert.equal(await page.locator('#a11ye-issues').evaluate(host => {
                const content = host.shadowRoot.querySelector('.a11ye-content');
                return content.scrollWidth <= content.clientWidth;
            }), true, `reflow at ${width}px`);
            assert.equal(await page.locator('#a11ye-issues').evaluate(host => {
                const row = host.shadowRoot.querySelector('[data-slot="table-body"] tr');
                return getComputedStyle(row).display;
            }), width < 1000 ? 'block' : 'table-row');
            if (width < 1000) {
                assert.equal(await page.locator('#a11ye-issues').evaluate(host => {
                    const cells = [...host.shadowRoot.querySelectorAll('[data-slot="table-body"] tr:first-child > *')];
                    return cells.every((cell, index) => {
                        const bottom = cell.getBoundingClientRect().bottom;
                        const contentBottom = Math.max(...[...cell.children].map(child => child.getBoundingClientRect().bottom));
                        return contentBottom <= bottom + 0.1 && (!index || cells[index - 1].getBoundingClientRect().bottom <= cell.getBoundingClientRect().top + 0.1);
                    });
                }), true, `non-overlapping cards at ${width}px`);
            }
        }
        await page.setViewportSize({ width: 320, height: 800 });
        await assertAccessible(page, '#a11ye-issues');
        await load(page, [['a11ye-issues', {
            ...screens.issues,
            result: { data: null, error: 'Issues unavailable.', staleError: null, fetchedAt: null },
        }]]);
        await page.getByRole('alert').filter({ hasText: 'Issues unavailable.' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: 'Matching issues' }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('cluster drill-down preserves focus and labels incomplete issue lists', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const cluster = { ...screens.clusters.result.data.report.items[0], active_issue_count: 40, active_page_count: 21, issues_truncated: true };
        const other = { ...cluster, name: 'Another cluster', active_issue_count: 2, issues_truncated: false };
        await load(page, [['a11ye-clusters', {
            ...screens.clusters,
            statusAction: { ajaxUrl: shared.ajaxUrl, nonce: 'status-change-nonce' },
            result: report({ issues_analyzed: 50, items: [other, cluster] }),
        }]]);
        const largest = page.getByRole('heading', { name: 'Highest-risk cluster' }).locator('../..');
        assert.match(await largest.textContent(), /Images without alternatives/);
        await assertAccessible(page, '#a11ye-clusters');
        const trigger = page.getByRole('button', { name: 'View cluster Images without alternatives' });
        await trigger.focus();
        await trigger.press('Enter');
        const heading = page.getByRole('heading', { level: 1, name: 'Images without alternatives' });
        await heading.waitFor();
        assert.equal(await heading.evaluate(element => element.getRootNode().activeElement === element), true);
        const issuesButton = page.getByRole('button', { name: 'View active issues (40)' });
        await issuesButton.press('Enter');
        const issuesHeading = page.getByRole('heading', { level: 1, name: 'Active issues (1 of 40 shown)' });
        await issuesHeading.waitFor();
        assert.equal(await issuesHeading.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.getByText('Only the first 1 active issue is included in this report.').waitFor();
        assert.equal(await page.getByRole('link', { name: 'Preview locations for issue 101' }).getAttribute('href'), issue.previewUrl);
        assert.equal(await page.locator('#a11ye-clusters').evaluate(host => {
            const content = host.shadowRoot.querySelector('.a11ye-content');
            const table = host.shadowRoot.querySelector('[data-slot="table-container"]');
            return content.scrollWidth <= content.clientWidth && table.scrollWidth <= table.clientWidth;
        }), true);
        assert.ok(await page.locator('#a11ye-clusters').locator('caption').evaluate(caption => caption.getBoundingClientRect().width) > 100);
        assert.equal(await page.locator('#a11ye-clusters').evaluate(host =>
            [...host.shadowRoot.querySelectorAll('tbody th, tbody td')].every(cell => {
                const [label, value] = cell.children;
                return !label || !value || label.getBoundingClientRect().right <= value.getBoundingClientRect().left;
            })
        ), true);
        await assertAccessible(page, '#a11ye-clusters');
        await page.getByRole('button', { name: 'Back to cluster details' }).press('Enter');
        assert.equal(await issuesButton.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.getByRole('button', { name: 'Back to all clusters' }).press('Enter');
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
    } finally {
        await browser.close();
    }
});

test('refreshing an open cluster resets selection and missing details stay unavailable', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const item = { ...screens.clusters.result.data.report.items[0], owner: null, suspected_component: null, recommended_fix: null, active_issue_count: 0, issues: [], issues_truncated: false };
        const current = { ...screens.clusters, notice: null, result: report({ issues_analyzed: 3, items: [item] }) };
        const next = { ...current, notice: { message: 'Data refreshed.', error: false }, result: report({ issues_analyzed: 3, items: [{ ...item, name: 'New cluster' }] }) };
        await page.route(shared.ajaxUrl, route => route.fulfill({ json: { success: true, data: next }, headers: cors }));
        await load(page, [['a11ye-clusters', current]]);
        await page.getByRole('button', { name: 'View cluster Images without alternatives' }).click();
        assert.equal(await page.getByText('Not available', { exact: true }).count(), 3);
        await page.getByRole('button', { name: 'View active issues (0)' }).click();
        await page.getByText('No active issues were included for this cluster.').waitFor();
        await page.getByRole('button', { name: 'Refresh Data' }).click();
        await page.getByRole('heading', { level: 1, name: 'Issue Clusters' }).waitFor();
        await page.getByRole('button', { name: 'View cluster New cluster' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Back to cluster details' }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('ranked priorities drill down with keyboard focus and real report data', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const first = { ...screens.priorities.result.data.report.items[0], active_page_count: 12 };
        const second = { ...first, rank: 2, title: 'Review form labels', rule_key: null, issue: null, rationale: null, pages: [] };
        const data = { ...screens.priorities, statusAction: { ajaxUrl: shared.ajaxUrl, nonce: 'status-change-nonce' }, result: report({ issues_analyzed: 10, items: [second, first], truncated: true }) };
        await load(page, [['a11ye-priorities', data]]);
        const featured = page.locator('.a11ye-priorities-featured');
        assert.match(await featured.textContent(), /Rank 1/);
        assert.match(await page.getByText('Only the first 2 entries are shown.', { exact: false }).textContent(), /full report/);
        await assertAccessible(page, '#a11ye-priorities');
        const trigger = page.getByRole('button', { name: 'View recommendation 1: Add alt text' });
        await trigger.focus();
        await trigger.press('Enter');
        const heading = page.getByRole('heading', { level: 1, name: '1. Add alt text' });
        assert.equal(await heading.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.getByRole('heading', { name: 'Affected pages (first 1)' }).waitFor();
        assert.equal(await page.getByRole('link', { name: 'Preview locations for issue 101' }).getAttribute('href'), linked.previewUrl);
        assert.equal(await page.getByLabel('Status for issue 101').inputValue(), 'open');
        assert.equal(await page.locator('#a11ye-priorities').evaluate(host => {
            const content = host.shadowRoot.querySelector('.a11ye-content');
            return content.scrollWidth <= content.clientWidth;
        }), true);
        await assertAccessible(page, '#a11ye-priorities');
        await page.getByRole('button', { name: 'Back to all priorities' }).press('Enter');
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.getByRole('button', { name: 'View recommendation 2: Review form labels' }).click();
        await page.getByText('Not available: no rule was supplied.').waitFor();
        assert.equal(await page.getByRole('heading', { name: 'Example issue' }).locator('..').getByText('Not available').count(), 1);
    } finally {
        await browser.close();
    }
});

test('refreshing a priority detail does not show a different recommendation under the old selection', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const item = screens.priorities.result.data.report.items[0];
        const current = { ...screens.priorities, notice: null };
        const next = { ...current, notice: { message: 'Data refreshed.', error: false }, result: report({ issues_analyzed: 3, items: [{ ...item, title: 'Updated recommendation' }] }) };
        await page.route(shared.ajaxUrl, route => route.fulfill({ json: { success: true, data: next }, headers: cors }));
        await load(page, [['a11ye-priorities', current]]);
        await page.getByRole('button', { name: 'View recommendation 1: Add alt text' }).click();
        await page.getByRole('button', { name: 'Refresh Data' }).click();
        await page.getByRole('heading', { level: 1, name: 'Risk Priorities' }).waitFor();
        await page.getByRole('button', { name: 'View recommendation 1: Updated recommendation' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Back to all priorities' }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('content audit tabs and suggestion details work with keyboard focus', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await load(page, [['a11ye-content', screens.content]]);
        const suggestions = page.getByRole('tab', { name: 'Suggestions (1)' });
        const metrics = page.getByRole('tab', { name: 'Reading metrics (1 shown)' });
        await suggestions.focus();
        await suggestions.press('ArrowRight');
        await page.getByRole('tab', { name: 'Reading metrics (1 shown)', selected: true }).waitFor();
        assert.equal(await metrics.getAttribute('aria-selected'), 'true');
        await page.getByRole('table', { name: 'Reading metrics by page' }).waitFor();
        assert.equal(await page.locator('#a11ye-content').locator('caption').evaluate(element => element.getBoundingClientRect().width) > 100, true);
        await assertAccessible(page, '#a11ye-content');
        await metrics.press('ArrowLeft');
        const trigger = page.getByRole('button', { name: `Review suggestion Image alternative text 1 for ${linked.page_url}` });
        await trigger.press('Enter');
        const heading = page.getByRole('heading', { level: 1, name: 'Image alternative text 1' });
        assert.equal(await heading.evaluate(element => element.getRootNode().activeElement === element), true);
        const developer = page.getByRole('button', { name: 'Developer details for Image alternative text 1' });
        await developer.press('Enter');
        await page.getByText('Add an alt attribute.').waitFor();
        assert.equal(await page.locator('#a11ye-content').evaluate(host => {
            const content = host.shadowRoot.querySelector('.a11ye-content');
            return content.scrollWidth <= content.clientWidth;
        }), true);
        await assertAccessible(page, '#a11ye-content');
        await page.getByRole('button', { name: 'Back to content audit' }).press('Enter');
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
    } finally {
        await browser.close();
    }
});

test('content audit keeps reading metrics available when suggestions are empty', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const original = screens.content.result.data.report;
        await load(page, [['a11ye-content', { ...screens.content, result: report({ ...original, items: [] }) }]]);
        await page.getByText('This report has no suggestions. This does not confirm that the site is accessible.').waitFor();
        await page.getByRole('tab', { name: 'Reading metrics (1 shown)' }).click();
        await page.getByRole('table', { name: 'Reading metrics by page' }).waitFor();
        await page.getByText('Grade 9', { exact: true }).last().waitFor();
    } finally {
        await browser.close();
    }
});

test('refreshing a suggestion detail clears the old selection', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const current = { ...screens.content, notice: null };
        const original = current.result.data.report;
        const next = { ...current, notice: { message: 'Data refreshed.', error: false }, result: report({ ...original, items: [{ ...original.items[0], category: 'link_text' }] }) };
        await page.route(shared.ajaxUrl, route => route.fulfill({ json: { success: true, data: next }, headers: cors }));
        await load(page, [['a11ye-content', current]]);
        await page.getByRole('button', { name: `Review suggestion Image alternative text 1 for ${linked.page_url}` }).click();
        await page.getByRole('button', { name: 'Refresh Data' }).click();
        await page.getByRole('heading', { level: 1, name: 'Content Audit' }).waitFor();
        await page.getByRole('button', { name: `Review suggestion Link text 1 for ${linked.page_url}` }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Back to content audit' }).count(), 0);
    } finally {
        await browser.close();
    }
});

const adminDocument = (data, title = data.view) => `<!doctype html><html lang="en"><head><title>${title} | WordPress</title></head><body>${viewMarkup(`a11ye-${data.view}`, data)}</body></html>`;
const adminMenu = `<nav id="adminmenu" aria-label="WordPress"><ul><li class="toplevel_page_a11yengine"><ul class="wp-submenu">${Object.entries(links).map(([name, href]) => `<li><a href="${href}">${name}</a></li>`).join('')}</ul></li></ul></nav>`;

test('admin submenu navigation replaces only the plugin view and supports history and native links', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const requests = [];
        const payloads = { overview, settings, ...screens, scans: { ...shared, view: 'scans', scans: null, reports: [] } };
        await page.route('https://example.test/wp-admin/admin.php?*', route => {
            requests.push({ url: route.request().url(), navigation: route.request().isNavigationRequest() });
            const name = new URL(route.request().url()).searchParams.get('page').replace(/^a11yengine-?/, '') || 'overview';
            return route.fulfill({ contentType: 'text/html', body: adminDocument(payloads[name]) });
        });
        await page.goto(links.overview);
        await load(page, [['a11ye-overview', overview]], `${adminMenu}<main id="wordpress-content"></main>`);
        await page.getByRole('heading', { name: 'Accessibility overview', exact: true }).waitFor();
        await page.evaluate(() => { window.navigationSentinel = 42; });
        const submenu = page.locator('#adminmenu');
        await submenu.getByRole('link', { name: 'settings', exact: true }).press('Enter');
        await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
        assert.equal(page.url(), links.settings);
        assert.equal(await page.title(), 'settings | WordPress');
        assert.equal(await submenu.getByRole('link', { name: 'settings', exact: true }).getAttribute('aria-current'), 'page');
        assert.equal(await page.getByRole('heading', { name: 'Settings', exact: true }).evaluate(element => element.getRootNode().activeElement === element), true);
        await page.goBack();
        await page.getByRole('heading', { name: 'Accessibility overview', exact: true }).waitFor();
        assert.equal(page.url(), links.overview);
        await page.goForward();
        await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.navigationSentinel), 42);
        assert.equal(await page.locator('#wordpress-content').count(), 1);
        assert.equal(requests.filter(request => request.navigation).length, 1);
        assert.equal(await submenu.getByRole('link', { name: 'overview', exact: true }).getAttribute('aria-current'), null);
        const modifiedPrevented = await submenu.getByRole('link', { name: 'issues', exact: true }).evaluate(link => {
            const event = new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true });
            let prevented;
            document.addEventListener('click', e => { prevented = e.defaultPrevented; e.preventDefault(); }, { once: true });
            link.dispatchEvent(event);
            return prevented;
        });
        assert.equal(modifiedPrevented, false);
        assert.equal(requests.length, 4);
        for (const [name, title] of [['issues', 'Issues'], ['clusters', 'Issue Clusters'], ['priorities', 'Risk Priorities'], ['content', 'Content Audit'], ['scans', 'Scans']]) {
            await submenu.getByRole('link', { name, exact: true }).click();
            await page.getByRole('heading', { name: title, exact: true }).waitFor();
            assert.equal(page.url(), links[name]);
            assert.equal(await submenu.getByRole('link', { name, exact: true }).getAttribute('aria-current'), 'page');
            assert.equal(await page.evaluate(() => window.navigationSentinel), 42);
        }
        assert.equal(requests.filter(request => request.navigation).length, 1);
        await page.route('https://example.test/wp-admin/post.php', route => route.fulfill({ contentType: 'text/html', body: '<title>Other WordPress screen</title>' }));
        await page.evaluate(() => document.querySelector('#adminmenu').insertAdjacentHTML('beforeend', '<a href="https://example.test/wp-admin/post.php">Other screen</a>'));
        await Promise.all([page.waitForURL('https://example.test/wp-admin/post.php'), page.getByRole('link', { name: 'Other screen' }).click()]);
        assert.equal(await page.evaluate(() => window.navigationSentinel), undefined);
    } finally {
        await browser.close();
    }
});

test('admin links, filters and pagination update in place with fresh form state', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const requested = [];
        let documentRequests = 0;
        page.on('request', request => { if (request.isNavigationRequest()) documentRequests++; });
        await page.route('https://example.test/wp-admin/admin.php?*', route => {
            const url = new URL(route.request().url());
            requested.push(url);
            const name = url.searchParams.get('page');
            const data = name === 'a11yengine-settings' ? settings : {
                ...screens.issues,
                filters: { ...screens.issues.filters, search: url.searchParams.get('a11ye_search') || '', severity: url.searchParams.get('severity') || '' },
                result: result({ ...screens.issues.result.data, meta: { ...screens.issues.result.data.meta, page: Number(url.searchParams.get('paged') || 1) } }),
                prevUrl: url.searchParams.has('paged') ? links.issues : null,
                nextUrl: url.searchParams.has('paged') ? null : `${links.issues}&paged=2`,
            };
            return route.fulfill({ contentType: 'text/html', body: adminDocument(data) });
        });
        await page.goto(links.issues);
        await load(page, [['a11ye-issues', screens.issues]], adminMenu);
        await page.evaluate(() => {
            const host = document.querySelector('#a11ye-issues');
            const main = document.createElement('div');
            host.before(main);
            main.append(host);
        });
        await page.getByRole('heading', { name: 'Issues', exact: true }).waitFor();
        await page.getByRole('searchbox', { name: 'Search', exact: true }).fill('image');
        await page.getByRole('button', { name: 'Apply filters' }).click();
        await page.waitForFunction(() => new URL(location.href).searchParams.get('a11ye_search') === 'image');
        assert.equal(await page.getByRole('searchbox', { name: 'Search', exact: true }).inputValue(), 'image');
        assert.equal(requested.at(-1).searchParams.get('severity'), 'high');
        await page.getByRole('link', { name: 'Next page', exact: true }).click();
        await page.getByText('21 matching issues. Page 2 of 2.').waitFor();
        assert.equal(await page.getByRole('searchbox', { name: 'Search', exact: true }).inputValue(), '');
        await page.getByRole('link', { name: 'Previous page', exact: true }).click();
        await page.getByText('21 matching issues. Page 1 of 2.').waitFor();
        await page.evaluate(href => {
            const shadow = document.querySelector('#a11ye-issues').shadowRoot;
            const link = document.createElement('a');
            link.href = href;
            link.textContent = 'Plugin settings';
            shadow.append(link);
        }, links.settings);
        await page.getByRole('link', { name: 'Plugin settings' }).click();
        await page.getByRole('heading', { name: 'Settings', exact: true }).waitFor();
        await page.route(settings.ajaxUrl, route => route.fulfill({ json: { success: true, data: { ...settings, notice: { message: 'Launcher position saved.', error: false } } } }));
        await page.getByRole('button', { name: 'Save launcher position' }).click();
        await page.getByRole('status').filter({ hasText: 'Launcher position saved.' }).waitFor();
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-issues']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
        assert.equal(documentRequests, 1);
    } finally {
        await browser.close();
    }
});

test('failed and superseded admin navigation never replace the current screen', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.route(links.overview, route => route.fulfill({ contentType: 'text/html', body: adminDocument(overview) }));
        await page.goto(links.overview);
        await load(page, [['a11ye-overview', overview]], adminMenu);
        await page.getByRole('heading', { name: 'Accessibility overview', exact: true }).waitFor();
        for (const response of [
            { status: 500, contentType: 'text/html', body: '<title>Error</title>' },
            { contentType: 'text/html', body: '<title>Log in</title>' },
            { status: 302, headers: { Location: 'https://example.test/wp-login.php' } },
            { contentType: 'text/html', body: adminDocument({ ...settings, links: {} }) },
        ]) {
            await page.route(links.settings, route => route.fulfill(response));
            await page.locator('#adminmenu').getByRole('link', { name: 'settings', exact: true }).click();
            const error = page.getByRole('alert').filter({ hasText: 'Your previous screen has been kept.' });
            await error.waitFor();
            assert.equal(await error.evaluate(element => element.getRootNode().activeElement === element), true);
            assert.equal(page.url(), links.overview);
            assert.equal(await page.getByRole('heading', { name: 'Accessibility overview', exact: true }).count(), 1);
            assert.equal(await page.getByRole('link', { name: 'Open the requested screen with a full page load' }).getAttribute('href'), links.settings);
            await page.unroute(links.settings);
        }
        let release;
        const held = new Promise(resolve => { release = resolve; });
        await page.route(links.settings, async route => { await held; await route.fulfill({ contentType: 'text/html', body: adminDocument(settings) }); });
        await page.route(links.issues, route => route.fulfill({ contentType: 'text/html', body: `${adminDocument(screens.issues)}<script>window.untrustedScriptExecuted=true</script>` }));
        await page.locator('#adminmenu').getByRole('link', { name: 'settings', exact: true }).click();
        await page.locator('#adminmenu').getByRole('link', { name: 'issues', exact: true }).click();
        await page.getByRole('heading', { name: 'Issues', exact: true }).waitFor();
        release();
        await page.waitForLoadState('networkidle');
        assert.equal(page.url(), links.issues);
        assert.equal(await page.getByRole('heading', { name: 'Settings', exact: true }).count(), 0);
        assert.equal(await page.evaluate(() => window.untrustedScriptExecuted), undefined);
        assert.equal(await page.locator('#a11ye-overview').getAttribute('aria-busy'), null);
    } finally {
        await browser.close();
    }
});

test('permissions and status history explain the existing API key boundary', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const action = { ajaxUrl: shared.ajaxUrl, nonce: 'status-change-nonce' };
        await load(page, [
            ['a11ye-settings', settings],
            ['a11ye-issues', { ...screens.issues, statusAction: action }],
            ['a11ye-priorities', { ...screens.priorities, statusAction: action }],
            ['a11ye-page-42', pageView],
        ]);
        const permissions = page.locator('#a11ye-settings').locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Permissions and activity' }) });
        await permissions.waitFor();
        const text = await permissions.textContent();
        assert.match(text, /manage_options.*change issue statuses/);
        assert.match(text, /Rescanning a published page also requires edit_others_posts/);
        assert.match(text, /under the API key, not the individual WordPress user/);
        assert.match(text, /agency-wide API access independently of these WordPress permissions/);
        const notice = 'Status changes are logged in A11yEngine under the API key, not the individual WordPress user.';
        assert.equal(await page.locator('#a11ye-issues').getByText(notice).count(), 1);
        await page.locator('#a11ye-priorities').getByRole('button', { name: 'View recommendation 1: Add alt text' }).click();
        assert.equal(await page.locator('#a11ye-priorities').getByText(notice).count(), 1);
        assert.equal(await page.locator('#a11ye-page-42').getByText(notice).count(), 0);
        for (const host of ['#a11ye-issues', '#a11ye-priorities']) {
            const select = page.locator(host).getByRole('combobox', { name: 'Status for issue 101' });
            assert.equal(await select.evaluate(element => element.getRootNode().getElementById(element.getAttribute('aria-describedby'))?.textContent), notice);
        }
        await page.locator('#a11ye-page-42').getByText("Rescanning this page requires permission to edit it and to edit others' posts.").waitFor();
    } finally {
        await browser.close();
    }
});

test('settings summarize only available connection and page-matching diagnostics', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const diagnostics = { checks: [
            { label: 'Connection', ok: true, detail: 'The app responded and accepted the API key.' },
            { label: 'Page matching', ok: false, detail: '1 of the 2 highest-priority issues match a published page on this site.' },
        ], unmatched: ['https://example.test/a-very-long-unmatched-path/'] };
        await load(page, [['a11ye-settings', { ...settings, notice: null, diagnostics }]]);
        const summary = page.locator('.a11ye-settings-summary');
        await summary.getByText('Connected', { exact: true }).waitFor();
        await summary.getByText('Page matching needs attention').waitFor();
        assert.equal(await summary.getByText('Property: Example').count(), 1);
        assert.equal(await page.getByLabel('API key', { exact: true }).inputValue(), '');
        assert.deepEqual(await page.getByLabel('API key', { exact: true }).evaluate(input => {
            const style = getComputedStyle(input);
            return { borderStyle: style.borderStyle, borderWidth: style.borderWidth, borderColor: style.borderColor };
        }), { borderStyle: 'solid', borderWidth: '1px', borderColor: 'rgb(115, 115, 115)' });
        await assertAccessible(page, '#a11ye-settings');
        await load(page, [['a11ye-settings', { ...settings, notice: null, diagnostics: { checks: [{ label: 'Connection', ok: false, detail: 'Connection failed.' }], unmatched: [] } }]]);
        await page.locator('.a11ye-settings-summary').getByText('Needs attention', { exact: true }).waitFor();
        await page.getByText('Page matching information is not available.').waitFor();
        assert.equal(await page.locator('.a11ye-settings-summary').getByText('Connected', { exact: true }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('WebMCP setting is keyboard operable and saves with its nonce', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-settings', { ...settings, webmcpEnabled: false, notice: null }]]);
        const checkbox = page.getByRole('checkbox', { name: 'Enable WebMCP for editors' });
        await checkbox.focus();
        await checkbox.press('Space');
        assert.equal(await checkbox.isChecked(), true);
        await page.route(settings.ajaxUrl, route => route.fulfill({
            json: { success: true, data: { ...settings, webmcpEnabled: true, notice: { message: 'WebMCP enabled.', error: false } } },
            headers: cors,
        }));
        await page.keyboard.press('Tab');
        const save = page.getByRole('button', { name: 'Save WebMCP setting' });
        assert.equal(await save.evaluate(button => button.getRootNode().activeElement === button), true);
        const [request] = await Promise.all([
            page.waitForRequest(settings.ajaxUrl),
            page.keyboard.press('Enter'),
        ]);
        assert.match(request.postData(), /name="_wpnonce"\r\n\r\nwebmcp-nonce/);
        assert.match(request.postData(), /name="enabled"\r\n\r\n1/);
        await page.getByRole('status').filter({ hasText: 'WebMCP enabled.' }).waitFor();
        assert.equal(await page.locator('[data-admin-action-notice]').evaluate(notice => notice.getRootNode().activeElement === notice), true);
        assert.equal(await checkbox.isChecked(), true);
    } finally {
        await browser.close();
    }
});

test('enabled WebMCP degrades gracefully when the browser lacks the API', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.evaluate(() => Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true }));
        const errors = [];
        page.on('pageerror', error => errors.push(error.message));
        await load(page, [['a11ye-page-42', { ...pageView, webmcp: { ajaxUrl: shared.ajaxUrl, nonce: 'page-nonce' } }]]);
        await page.getByRole('heading', { name: 'Page accessibility' }).waitFor();
        assert.deepEqual(errors, []);
    } finally {
        await browser.close();
    }
});

test('WebMCP exposes page-scoped read-only tools only when configured', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.evaluate(() => Object.defineProperty(window, 'isSecureContext', { value: true, configurable: true }));
        const mock = `<script>
            window.registeredTools = {};
            document.modelContext = {
                registerTool(tool, options) {
                    window.registeredTools[tool.name] = { tool, signal: options.signal };
                    return Promise.resolve();
                }
            };
        </script>`;
        await load(page, [['a11ye-page-42', { ...pageView, webmcp: null }]], mock);
        await page.getByRole('heading', { name: 'Page accessibility' }).waitFor();
        assert.equal(await page.evaluate(() => Object.keys(window.registeredTools).length), 0);
        await load(page, [['a11ye-page-42', { ...pageView, webmcp: { ajaxUrl: shared.ajaxUrl, nonce: 'page-nonce' } }]], mock);
        await page.waitForFunction(() => Object.keys(window.registeredTools).length === 2);
        const metadata = await page.evaluate(() => Object.values(window.registeredTools).map(({ tool, signal }) => ({
            name: tool.name, annotations: tool.annotations, schema: tool.inputSchema, aborted: signal.aborted,
        })));
        assert.deepEqual(metadata.map(item => item.name).sort(), ['a11yengine_get_issue_findings', 'a11yengine_get_page_issues']);
        assert.ok(metadata.every(item => item.annotations.readOnlyHint && item.annotations.untrustedContentHint && !item.aborted));
        assert.deepEqual(metadata.find(item => item.name.endsWith('findings')).schema.required, ['issueId']);
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            requests.push(route.request().postData());
            return route.fulfill({ json: { success: true, data: { issues: [], coverage: 'unknown' } }, headers: cors });
        });
        const invoke = (name, args) => page.evaluate(async ({ name, args }) => {
            const result = await window.registeredTools[name].tool.execute(args, { signal: new AbortController().signal });
            return JSON.parse(result.content[0].text);
        }, { name, args });
        assert.match((await invoke('a11yengine_get_issue_findings', { issueId: -1 })).error, /positive integer/);
        assert.equal(requests.length, 0);
        assert.equal((await invoke('a11yengine_get_page_issues', {})).data.coverage, 'unknown');
        assert.match(requests[0], /name="post_id"\r\n\r\n42/);
        assert.match(requests[0], /name="_wpnonce"\r\n\r\npage-nonce/);
        await invoke('a11yengine_get_issue_findings', { issueId: 101 });
        assert.match(requests[1], /name="issue_id"\r\n\r\n101/);
        await page.unroute(shared.ajaxUrl);
        await page.route(shared.ajaxUrl, route => route.fulfill({ status: 403, json: { success: false, data: { message: 'Permission denied.' } }, headers: cors }));
        assert.equal((await invoke('a11yengine_get_page_issues', {})).error, 'Permission denied.');
        assert.equal(await page.evaluate(async () => {
            const controller = new AbortController();
            controller.abort();
            try {
                await window.registeredTools.a11yengine_get_page_issues.tool.execute({}, { signal: controller.signal });
                return false;
            } catch {
                return true;
            }
        }), true);
    } finally {
        await browser.close();
    }
});

test('admin controls follow the handoff styling and navigation icons', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
        await load(page, [['a11ye-overview', { ...overview, priorities: screens.priorities.result, clusters: screens.clusters.result }]]);
        const styles = locator => locator.evaluate(element => {
            const style = getComputedStyle(element);
            return { height: element.getBoundingClientRect().height, radius: style.borderRadius, border: style.borderTopWidth, background: style.backgroundColor, color: style.color };
        });
        const settle = locator => locator.evaluate(async element => {
            getComputedStyle(element).backgroundColor;
            await Promise.all(element.getAnimations().map(animation => animation.finished));
        });
        const outline = { height: 44, radius: '8px', border: '1px', background: 'rgb(255, 255, 255)', color: 'rgb(10, 10, 10)' };
        const primary = { height: 44, radius: '8px', border: '1px', background: 'rgb(15, 23, 42)', color: 'rgb(255, 255, 255)' };
        const refresh = page.getByRole('button', { name: 'Refresh Data' });
        const queue = page.getByRole('button', { name: 'Queue Scan' });
        const preview = page.getByRole('link', { name: 'Preview locations' });
        const priorities = page.getByRole('link', { name: 'View priorities' });
        const cluster = page.locator('.a11ye-overview-card').getByRole('link', { name: 'View clusters' }).last();
        await preview.waitFor();
        for (const width of [390, 768, 1240]) {
            await page.setViewportSize({ width, height: 800 });
            for (const control of [refresh, priorities]) assert.deepEqual(await styles(control), outline);
            for (const control of [queue, preview, cluster]) assert.deepEqual(await styles(control), primary);
            if (width < 1000) assert.deepEqual(await styles(page.getByRole('button', { name: /Menu.*Overview/ })), outline);
        }
        await refresh.hover();
        await settle(refresh);
        assert.equal((await styles(refresh)).background, 'rgb(241, 245, 249)');
        await queue.hover();
        await settle(queue);
        assert.equal((await styles(queue)).background, 'rgb(30, 41, 59)');
        await page.mouse.move(0, 0);
        const command = page.getByRole('button', { name: 'Command', exact: true });
        assert.equal((await styles(command)).background, 'rgba(0, 0, 0, 0)');
        await command.click();
        await settle(command);
        assert.equal((await styles(command)).background, 'rgb(241, 245, 249)');
        await page.keyboard.press('Escape');
        await queue.click();
        const dialog = page.getByRole('dialog', { name: 'Queue a property scan?' });
        assert.deepEqual(await styles(dialog.getByRole('button', { name: 'Cancel' })), outline);
        assert.deepEqual(await styles(dialog.getByRole('button', { name: 'Confirm and queue scan' })), primary);
        await page.keyboard.press('Escape');
        const navigation = page.getByRole('navigation', { name: 'A11yEngine' });
        for (const [name, selector] of [['Overview', '.lucide-square-menu'], ['Issues', '.lucide-circle-alert'], ['Issue Clusters', 'svg svg'], ['Risk Priorities', '.lucide-shield-check'], ['Content Audit', '.lucide-square-check'], ['Scans', '.lucide-scan circle'], ['Settings', 'svg circle']]) {
            assert.ok(await navigation.getByRole('link', { name, exact: true }).locator(selector).count(), `${name} icon`);
            assert.equal(await navigation.getByRole('link', { name, exact: true }).locator('svg').first().getAttribute('aria-hidden'), 'true');
        }
        await load(page, [['a11ye-clusters', screens.clusters]]);
        const viewCluster = page.getByRole('button', { name: 'View cluster' });
        await viewCluster.hover();
        await settle(viewCluster);
        assert.equal((await styles(viewCluster)).background, 'rgb(241, 245, 249)');
    } finally {
        await browser.close();
    }
});

test('overview uses the shared navigation and screen heading', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
        await load(page, [['a11ye-overview', overview]]);
        await page.getByRole('heading', { name: 'Accessibility overview', exact: true }).waitFor();
        assert.equal(await page.getByRole('link', { name: 'A11yEngine overview' }).count(), 1);
        const menu = page.getByRole('button', { name: /Menu.*Overview/ });
        const navigation = page.getByRole('navigation', { name: 'A11yEngine' });
        const actions = page.locator('.a11ye-admin-actions');
        for (const width of [390, 768, 1240, 320]) {
            await page.setViewportSize({ width, height: 800 });
            assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true, `header overflows at ${width}px`);
            assert.equal(await menu.isVisible(), width < 1000, `menu visibility at ${width}px`);
            assert.equal(await navigation.isVisible(), width >= 1000, `navigation visibility at ${width}px`);
            assert.ok(await navigation.locator('a').evaluateAll(links => links.every(link => getComputedStyle(link).borderRadius === '0px')), `navigation link corners at ${width}px`);
            const { menuTop, navigationTop, actionsTop, logoWidth } = await page.evaluate(() => {
                const root = document.querySelector('#a11ye-overview').shadowRoot;
                const menu = root.querySelector('.a11ye-admin-menu-trigger');
                const navigation = root.querySelector('.a11ye-admin-navigation');
                const actions = root.querySelector('.a11ye-admin-actions');
                return {
                    menuTop: menu.getBoundingClientRect().top,
                    navigationTop: navigation.getBoundingClientRect().top,
                    actionsTop: actions.getBoundingClientRect().top,
                    logoWidth: root.querySelector('.a11ye-admin-brand img').getBoundingClientRect().width,
                };
            });
            const alignedTop = width >= 1000 ? navigationTop : menuTop;
            assert.equal(width === 390 || width === 320 ? actionsTop > menuTop : Math.abs(actionsTop - alignedTop) < 1, true, `action row placement at ${width}px`);
            assert.equal(logoWidth, width < 700 ? 144 : 192, `logo width at ${width}px`);
        }
        await page.setViewportSize({ width: 390, height: 800 });
        await menu.focus();
        await menu.press('Enter');
        const overviewLink = navigation.getByRole('link', { name: 'Overview' });
        assert.equal(await overviewLink.getAttribute('aria-current'), 'page');
        assert.equal(await menu.getAttribute('aria-expanded'), 'true');
        const navPositions = await navigation.locator('a').evaluateAll(elements => elements.map(element => {
            const { top, height } = element.getBoundingClientRect();
            return { top, height };
        }));
        assert.ok(navPositions.every((item, index) => item.height === 44 && (index === 0 || item.top === navPositions[index - 1].top + 44)));
        await overviewLink.press('Escape');
        assert.equal(await menu.getAttribute('aria-expanded'), 'false');
        assert.equal(await menu.evaluate(element => element.getRootNode().activeElement === element), true);
        const queue = page.getByRole('button', { name: 'Queue Scan' });
        await queue.focus();
        await queue.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Queue a property scan?' });
        await dialog.waitFor();
        await page.keyboard.press('Escape');
        assert.equal(await dialog.count(), 0);
        assert.equal(await queue.evaluate(element => element.getRootNode().activeElement === element), true);
        assert.equal(await page.getByText('Job Management').count(), 0);
    } finally {
        await browser.close();
    }
});

test('command panel supports keyboard navigation, typed commands and scan confirmation', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await page.evaluate(() => {
            Object.defineProperty(window, 'SpeechRecognition', { value: undefined, configurable: true });
            Object.defineProperty(window, 'webkitSpeechRecognition', { value: undefined, configurable: true });
        });
        await load(page, [['a11ye-overview', overview]]);
        const trigger = page.getByRole('button', { name: 'Command' });
        await trigger.focus();
        await trigger.press('Enter');
        const dialog = page.getByRole('dialog', { name: 'Voice command' });
        await dialog.waitFor();
        assert.equal(await dialog.getByRole('heading', { name: 'Voice command' }).evaluate(element => element.getRootNode().activeElement === element), true);
        await dialog.getByText('Voice recognition is not available in this browser.', { exact: false }).waitFor();
        assert.equal(await dialog.getByRole('link', { name: 'Go to Issues' }).getAttribute('href'), links.issues);
        for (const name of ['Close', 'Go to Issues', 'Open Issue Clusters', 'Open Content Audit', 'Start a scan']) {
            await page.keyboard.press('Tab');
            assert.equal(await dialog.evaluate(element => element.getRootNode().activeElement.textContent.trim()), name);
        }
        await page.keyboard.press('Tab');
        await page.keyboard.type('open issues');
        await page.keyboard.press('Tab');
        await page.keyboard.press('Enter');
        assert.equal(await dialog.getByRole('link', { name: 'Open Issues', exact: true }).getAttribute('href'), links.issues);
        await dialog.getByLabel('Or type a command').fill('Open Content Audit!');
        await dialog.getByRole('button', { name: 'Run command' }).click();
        assert.equal(await dialog.getByRole('link', { name: 'Open Content Audit', exact: true }).last().getAttribute('href'), links.content);
        await dialog.getByLabel('Or type a command').fill('show highest-risk cluster');
        await dialog.getByRole('button', { name: 'Run command' }).click();
        await dialog.getByRole('status').getByText('Command not recognized.', { exact: false }).waitFor();
        assert.equal(await dialog.getByRole('link', { name: 'Open Content Audit', exact: true }).count(), 1);
        await assertAccessible(page, '#a11ye-overview');
        assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true);
        assert.equal(await dialog.evaluate(element => element.scrollWidth <= element.clientWidth), true);
        await page.keyboard.press('Escape');
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
        await trigger.press('Enter');
        const queue = page.getByRole('button', { name: 'Queue Scan' });
        await queue.focus();
        assert.equal(await dialog.count(), 0);
        assert.equal(await queue.evaluate(element => element.getRootNode().activeElement === element), true);
        await trigger.press('Enter');
        await dialog.getByLabel('Or type a command').fill('start a scan');
        await dialog.getByRole('button', { name: 'Run command' }).click();
        const scanDialog = page.getByRole('dialog', { name: 'Queue a property scan?' });
        await scanDialog.waitFor();
        assert.equal(await scanDialog.getByRole('checkbox').isChecked(), false);
        await page.keyboard.press('Escape');
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
    } finally {
        await browser.close();
    }
});

test('scan commands remain unavailable without a selected property', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', { ...overview, propertySelected: false }]]);
        await page.getByRole('button', { name: 'Command' }).click();
        const dialog = page.getByRole('dialog', { name: 'Voice command' });
        assert.equal(await dialog.getByRole('button', { name: 'Start a scan' }).isDisabled(), true);
        await dialog.getByLabel('Or type a command').fill('queue scan');
        await dialog.getByRole('button', { name: 'Run command' }).click();
        await dialog.getByRole('status').getByText('A scan cannot be queued now.', { exact: false }).waitFor();
        assert.equal(await page.getByRole('dialog', { name: 'Queue a property scan?' }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('voice recognition requires consent, reviews speech and stops when the panel closes', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.route('https://example.test/wp-admin/admin.php?*', route => {
            const data = route.request().url() === links.issues ? screens.issues : overview;
            return route.fulfill({ contentType: 'text/html', body: adminDocument(data) });
        });
        await page.goto(links.overview);
        await page.evaluate(() => {
            window.speechInstances = [];
            window.SpeechRecognition = class {
                constructor() { window.speechInstances.push(this); this.aborted = false; this.started = false; }
                start() { this.started = true; }
                abort() { this.aborted = true; }
            };
        });
        await load(page, [['a11ye-overview', overview]]);
        const trigger = page.getByRole('button', { name: 'Command' });
        await trigger.click();
        const dialog = page.getByRole('dialog', { name: 'Voice command' });
        const start = dialog.getByRole('button', { name: 'Start listening' });
        assert.equal(await start.isDisabled(), true);
        assert.match(await dialog.textContent(), /Audio may be sent to the browser provider/);
        await dialog.getByRole('checkbox').check();
        await start.click();
        assert.equal(await page.evaluate(() => window.speechInstances[0].started), true);
        await page.evaluate(() => window.speechInstances[0].onresult({ results: [[{ transcript: 'open issues' }]] }));
        await page.waitForFunction(() => document.querySelector('#a11ye-overview').shadowRoot.querySelector('.a11ye-command-panel form input').value === 'open issues');
        assert.equal(await dialog.getByLabel('Or type a command').inputValue(), 'open issues');
        assert.equal(await dialog.getByRole('link', { name: 'Open Issues', exact: true }).count(), 0);
        await dialog.getByRole('button', { name: 'Run command' }).click();
        assert.equal(await dialog.getByRole('link', { name: 'Open Issues', exact: true }).getAttribute('href'), links.issues);
        await page.keyboard.press('Escape');
        assert.equal(await page.evaluate(() => window.speechInstances[0].aborted), true);
        assert.equal(await trigger.evaluate(element => element.getRootNode().activeElement === element), true);
        await trigger.click();
        assert.equal(await dialog.getByRole('checkbox').isChecked(), false);
        await dialog.getByRole('checkbox').check();
        await start.click();
        await page.evaluate(() => {
            window.speechInstances[1].onerror({ error: 'not-allowed' });
        });
        await dialog.getByRole('status').getByText('Speech recognition failed (not-allowed).', { exact: false }).waitFor();
        assert.equal(await page.evaluate(() => window.speechInstances[1].aborted), true);
        assert.equal(await start.isEnabled(), true);
        await start.click();
        await dialog.getByRole('link', { name: 'Go to Issues' }).click();
        await page.getByRole('heading', { name: 'Issues', exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.speechInstances[2].aborted), true);
    } finally {
        await browser.close();
    }
});

for (const riskScore of [109425, null]) {
    test(`overview shows severity counts without a risk score or snapshot (${riskScore})`, async () => {
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage();
            await load(page, [['a11ye-overview', {
                ...overview,
                risk: result({ ...overview.risk.data, risk_score: riskScore, snapshot_date: riskScore === null ? null : '2026-12-29' }),
            }]]);
            const summary = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Active issues', exact: true }) });
            await summary.waitFor();
            assert.deepEqual(await summary.locator('dl > div').evaluateAll(items => Object.fromEntries(items.map(item => [
                item.querySelector('dt').textContent.trim(),
                item.querySelector('dd').textContent.trim(),
            ]))), { Critical: '—Not available', High: '3 high issues', Medium: '—Not available', Low: '—Not available' });
            assert.doesNotMatch(await page.locator('#a11ye-overview').evaluate(host => host.shadowRoot.textContent), /Risk score|risk snapshot|snapshot date|109425|2026-12-29/i);
            assert.match(await summary.textContent(), /current when generated/);
        } finally {
            await browser.close();
        }
    });
}

test('shadcn views retain secure form contracts, escape remote text, and isolate styling', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await load(page, [
            ['a11ye-overview', overview],
            ['a11ye-settings', settings],
            ['a11ye-page-42', pageView],
            ['a11ye-column-42', { view: 'column', message: '1 active issue: 1 high. Coverage unknown.', total: 1, editorUrl: '/editor' }],
        ], '<div><h1>WordPress</h1><button id="sentinel" style="color:rgb(0,128,0)">WordPress button</button></div><style>button { background: red !important; } input { width: 2000px !important; }</style>');
        const connection = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save connection' }) });
        await connection.waitFor();
        const controls = await connection.evaluate(form => {
            const values = new FormData(form);
            return { action: form.getAttribute('action'), nonce: values.get('_wpnonce'), operation: values.get('action'), key: values.get('api_key') };
        });
        assert.deepEqual(controls, { action: settings.postUrl, nonce: 'connection-nonce', operation: 'a11yengine_connection', key: '' });
        assert.equal(await page.getByLabel('API key', { exact: true }).getAttribute('required'), null);
        assert.equal(await page.locator('[data-slot="card"]').count() > 0, true);
        assert.equal(await page.locator('#a11ye-page-42 .a11ye-editor-issue').count(), 1);
        assert.equal(await page.locator('[data-slot="badge"]').count() > 0, true);
        assert.equal(await page.evaluate(() => window.injected), undefined);
        assert.equal(await page.locator('#sentinel').evaluate(el => getComputedStyle(el).color), 'rgb(0, 128, 0)');
        assert.notEqual(await page.getByRole('button', { name: 'Save connection' }).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 0, 0)');
        assert.equal(await page.locator('#a11ye-overview').getByRole('button', { name: 'Queue Scan' }).count(), 1);
        assert.equal(await page.getByRole('heading', { name: 'Active issues', exact: true }).count(), 1);
        assert.equal(await page.locator('#a11ye-overview').evaluate(host => {
            const root = host.shadowRoot;
            const box = root.querySelector('.a11ye-content');
            return box.scrollWidth <= box.clientWidth;
        }), true);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audits = await page.evaluate(async () => {
            const results = [];
            for (const selector of ['#a11ye-overview', '#a11ye-settings', '#a11ye-page-42', '#a11ye-column-42']) {
                results.push(await window.axe.run([selector], { rules: {
                    'landmark-no-duplicate-banner': { enabled: false },
                    'landmark-no-duplicate-main': { enabled: false },
                } }));
            }
            return results;
        });
        assert.deepEqual(audits.flatMap(audit => audit.violations.map(item => item.id)), []);
        await page.route(overview.ajaxUrl, route => route.fulfill({ json: { success: true, data: settings }, headers: cors }));
        const [submitted] = await Promise.all([
            page.waitForRequest(overview.ajaxUrl),
            page.getByRole('button', { name: 'Save connection' }).click(),
        ]);
        assert.equal(submitted.method(), 'POST');
        assert.match(submitted.postData(), /name="action"\r\n\r\na11yengine_connection/);
        assert.match(submitted.postData(), /name="_wpnonce"\r\n\r\nconnection-nonce/);
        assert.match(submitted.postData(), /name="api_key"\r\n\r\n\r\n/);
        await page.locator('#a11ye-settings').getByRole('status').filter({ hasText: 'Connection saved.' }).waitFor();
    } finally {
        await browser.close();
    }
});

test('overview actions update React state without navigation, block duplicate requests, and retain the mounted view', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', { ...overview, notice: null }], ['a11ye-settings', { ...settings, notice: null }]]);
        const overviewHost = page.locator('#a11ye-overview');
        const settingsHost = page.locator('#a11ye-settings');
        const refreshButton = overviewHost.getByRole('button', { name: 'Refresh Data' });
        await refreshButton.waitFor();
        await page.evaluate(() => { window.mountSentinel = document.querySelector('#a11ye-overview').shadowRoot.querySelector('form'); });
        const originalUrl = page.url();
        let navigations = 0;
        page.on('framenavigated', () => { navigations++; });
        const submitted = [];
        let release;
        const held = new Promise(resolve => { release = resolve; });
        const changes = {
            forms: { ...shared.forms, connection: 'next-connection', property: 'next-property', refresh: 'next-refresh', scan: 'next-scan' },
            notice: { message: 'Data refreshed.', error: false },
        };
        const next = { ...overview, ...changes, risk: result({ ...overview.risk.data, risk_score: 42, issue_counts: { high: 4, total: 4 } }) };
        const nextSettings = { ...settings, ...changes };
        await page.route(overview.ajaxUrl, async route => {
            submitted.push(route.request().postData());
            if (submitted.length === 1) await held;
            const action = submitted.at(-1);
            const data = action.includes('a11yengine_scan')
                ? { ...next, notice: { message: 'Scan 123 queued (pending).', error: false } }
                : action.includes('a11yengine_property')
                    ? { ...nextSettings, notice: { message: 'Property selected.', error: false } }
                    : action.includes('a11yengine_connection')
                        ? { ...nextSettings, notice: { message: 'Connection saved.', error: false } }
                        : next;
            await route.fulfill({ json: { success: true, data }, headers: cors });
        });
        await refreshButton.focus();
        await refreshButton.press('Enter');
        await page.getByRole('status').filter({ hasText: 'Refreshing data...' }).waitFor();
        assert.equal(await overviewHost.getByRole('button', { name: 'Queue Scan' }).isDisabled(), true);
        await overviewHost.locator('form').first().evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
        assert.equal(submitted.length, 1);
        release();
        const summary = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Active issues', exact: true }) });
        await summary.getByRole('link', { name: '4 high issues' }).waitFor();
        assert.equal(await page.getByText('Risk score: 42', { exact: true }).count(), 0);
        await page.getByRole('status').filter({ hasText: 'Data refreshed.' }).waitFor();
        assert.equal(await page.evaluate(() => document.querySelector('#a11ye-overview').shadowRoot.activeElement?.textContent), 'Data refreshed.');
        assert.equal(await page.evaluate(() => window.mountSentinel === document.querySelector('#a11ye-overview').shadowRoot.querySelector('form')), true);
        await settingsHost.getByRole('button', { name: 'Confirm property' }).click();
        await page.getByRole('status').filter({ hasText: 'Property selected.' }).waitFor();
        assert.match(submitted[1], /name="_wpnonce"\r\n\r\nproperty-nonce/);
        await settingsHost.getByLabel('API key', { exact: true }).fill('new-test-key');
        await settingsHost.getByRole('button', { name: 'Save connection' }).click();
        await page.getByRole('status').filter({ hasText: 'Connection saved.' }).waitFor();
        assert.match(submitted[2], /name="_wpnonce"\r\n\r\nnext-connection/);
        assert.equal(await settingsHost.getByLabel('API key', { exact: true }).inputValue(), '');
        await overviewHost.getByRole('button', { name: 'Queue Scan' }).click();
        const scanDialog = page.getByRole('dialog', { name: 'Queue a property scan?' });
        await scanDialog.getByRole('checkbox').check();
        await scanDialog.getByRole('button', { name: 'Confirm and queue scan' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 123 queued (pending).' }).waitFor();
        assert.match(submitted[3], /name="confirm_scan"\r\n\r\n1/);
        assert.equal(await overviewHost.locator('dialog input[name="confirm_scan"]').isChecked(), false);
        assert.equal(submitted.length, 4);
        assert.equal(page.url(), originalUrl);
        assert.equal(navigations, 0);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audits = await page.evaluate(async () => {
            const results = [];
            for (const selector of ['#a11ye-overview', '#a11ye-settings']) {
                results.push(await window.axe.run([selector], { rules: {
                    'landmark-no-duplicate-banner': { enabled: false },
                    'landmark-no-duplicate-main': { enabled: false },
                } }));
            }
            return results;
        });
        assert.deepEqual(audits.flatMap(audit => audit.violations.map(item => item.id)), []);
    } finally {
        await browser.close();
    }
});

test('asynchronous errors are visible and focused without losing form entries or retrying scans', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', { ...overview, notice: null }], ['a11ye-settings', { ...settings, notice: null }]]);
        const overviewHost = page.locator('#a11ye-overview');
        const settingsHost = page.locator('#a11ye-settings');
        await settingsHost.getByLabel('API key', { exact: true }).fill('keep-unsubmitted-key');
        let requests = 0;
        await page.route(overview.ajaxUrl, async route => {
            requests++;
            if (requests === 1) {
                await route.fulfill({ status: 403, json: { success: false, data: { message: 'Your session has expired. Reload the page before trying again.' } }, headers: cors });
            } else if (requests === 2) {
                await route.fulfill({ status: 400, json: { success: false, data: { ...settings, notice: { message: 'Select a property from the available list.', error: true } } }, headers: cors });
            } else if (requests === 3) {
                await route.fulfill({ contentType: 'text/html', body: '<p>Login required</p>', headers: cors });
            } else {
                await route.abort('failed');
            }
        });
        await settingsHost.getByRole('button', { name: 'Save connection' }).click();
        await page.getByRole('alert').filter({ hasText: 'Your session has expired.' }).waitFor();
        assert.match(await page.evaluate(() => document.querySelector('#a11ye-settings').shadowRoot.activeElement?.textContent), /Your session has expired/);
        assert.equal(await settingsHost.getByLabel('API key', { exact: true }).inputValue(), 'keep-unsubmitted-key');
        await settingsHost.getByRole('button', { name: 'Confirm property' }).click();
        await page.getByRole('alert').filter({ hasText: 'Select a property from the available list.' }).waitFor();
        await overviewHost.getByRole('button', { name: 'Refresh Data' }).click();
        await page.getByRole('alert').filter({ hasText: 'Your changes may have been saved.' }).waitFor();
        await overviewHost.getByRole('button', { name: 'Queue Scan' }).click();
        const scanDialog = page.getByRole('dialog', { name: 'Queue a property scan?' });
        await scanDialog.getByRole('checkbox').check();
        await scanDialog.getByRole('button', { name: 'Confirm and queue scan' }).click();
        await page.getByRole('alert').filter({ hasText: 'The scan may nevertheless have been queued' }).waitFor();
        assert.equal(await overviewHost.locator('dialog input[name="confirm_scan"]').isChecked(), true);
        assert.equal(await overviewHost.getByRole('button', { name: 'Queue Scan' }).isEnabled(), true);
        assert.equal(requests, 4);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audits = await page.evaluate(async () => {
            const results = [];
            for (const selector of ['#a11ye-overview', '#a11ye-settings']) {
                results.push(await window.axe.run([selector], { rules: {
                    'landmark-no-duplicate-banner': { enabled: false },
                    'landmark-no-duplicate-main': { enabled: false },
                } }));
            }
            return results;
        });
        assert.deepEqual(audits.flatMap(audit => audit.violations.map(item => item.id)), []);
    } finally {
        await browser.close();
    }
});

for (const [name, data] of Object.entries(screens)) {
    test(`${name} screen is accessible, reflows at 320px and escapes remote text`, async () => {
        const browser = await chromium.launch();
        try {
            const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
            await load(page, [['a11ye-screen', data]]);
            await page.getByRole('heading', { level: 1 }).waitFor();
            if (name === 'clusters') {
                await page.getByRole('button', { name: 'View cluster Images without alternatives' }).click();
                await page.getByRole('button', { name: 'View active issues (1)' }).click();
            } else if (name === 'priorities') {
                await page.getByRole('button', { name: 'View recommendation 1: Add alt text' }).click();
            } else if (name === 'content') {
                await page.getByRole('button', { name: `Review suggestion Image alternative text 1 for ${linked.page_url}` }).click();
            }
            for (const trigger of await page.locator('[data-slot="collapsible-trigger"]').all()) {
                await trigger.click();
                assert.equal(await trigger.getAttribute('aria-expanded'), 'true');
            }
            assert.equal(await page.locator(`a[href="${linked.editUrl}"]`).count() > 0, true);
            assert.equal(await page.evaluate(() => window.injected), undefined);
            assert.equal(await page.locator('#a11ye-screen').evaluate(host => {
                const box = host.shadowRoot.querySelector('.a11ye-content');
                return box.scrollWidth <= box.clientWidth;
            }), true);
            await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
            const audit = await page.evaluate(() => window.axe.run(['#a11ye-screen']));
            assert.deepEqual(audit.violations.map(item => item.id), []);
        } finally {
            await browser.close();
        }
    });
}

const scanItem = overrides => ({ id: 12, status: 'pending', active: true, stalled: false, scope: 'site', target_url: null, pages_scanned: null, pages_discovered: null, total_violations: null, created_at: '2026-12-01T00:00:00Z', started_at: null, completed_at: null, ...overrides });
const history = items => result({ data: items, generated_at: 'now' });
const analysis = (resource, label, overrides) => ({ resource, label, attempt: null, generatedAt: null, hasReport: false, error: null, ...overrides });
const scansView = {
    ...shared, notice: null, view: 'scans', scans: history([scanItem()]),
    reports: [analysis('issue-clusters', 'Issue clusters', { attempt: { status: 'pending', requested_at: null } }), analysis('content-audit', 'Content audit')],
};

async function assertAccessible(page, id) {
    assert.equal(await page.locator(id).evaluate(host => {
        const box = host.shadowRoot.querySelector('.a11ye-content');
        return box.scrollWidth <= box.clientWidth;
    }), true);
    await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
    const audit = await page.evaluate(selector => window.axe.run([selector]), id);
    assert.deepEqual(audit.violations.map(item => item.id), []);
}

test('designed data tables preserve padding and vertically center cells at every viewport', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
        const completed = scanItem({ status: 'completed', active: false, total_violations: 2, pages_scanned: 3, completed_at: '2026-12-01T00:00:00Z' });
        await load(page, [
            ['a11ye-issues', screens.issues],
            ['a11ye-clusters', screens.clusters],
            ['a11ye-content', screens.content],
            ['a11ye-scans', { ...scansView, scans: history([completed]) }],
            ['a11ye-overview', { ...overview, notice: null, scans: history([completed]) }],
        ]);
        const cluster = page.locator('#a11ye-clusters');
        await cluster.getByRole('button', { name: 'View cluster Images without alternatives' }).click();
        await cluster.getByRole('button', { name: 'View active issues (1)' }).click();
        await page.locator('#a11ye-content').getByRole('tab', { name: 'Reading metrics (1 shown)' }).click();
        await page.locator('#a11ye-overview').getByText('View as table').click();

        for (const width of [1240, 768, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            for (const id of ['a11ye-issues', 'a11ye-clusters', 'a11ye-content', 'a11ye-scans', 'a11ye-overview']) {
                const table = page.locator(`#${id}`).locator(width < 700 && id === 'a11ye-overview' ? '.a11ye-overview-history-narrow table' : 'table').first();
                const layout = await table.evaluate(element => {
                    const row = element.querySelector('tbody tr');
                    const head = element.querySelector('thead th');
                    const cells = [...row.children];
                    return {
                        headPadding: getComputedStyle(head).padding,
                        headAlignment: getComputedStyle(head).verticalAlign,
                        rowPadding: getComputedStyle(row).padding,
                        cells: cells.map(cell => {
                            const style = getComputedStyle(cell);
                            const [label, value] = [...cell.children].map(child => child.getBoundingClientRect());
                            return {
                                padding: style.padding, gap: style.columnGap, labelWidth: label?.width,
                                verticalAlignment: style.verticalAlign, gridAlignment: style.alignItems,
                                centerDifference: label && value ? Math.abs(label.y + label.height / 2 - value.y - value.height / 2) : null,
                            };
                        }),
                    };
                });
                assert.equal(layout.headPadding, '9px 8px', `${id} header padding at ${width}px`);
                assert.equal(layout.headAlignment, 'middle', `${id} header alignment at ${width}px`);
                for (const cell of layout.cells) assert.equal(cell.verticalAlignment, 'middle', `${id} cell alignment at ${width}px`);
                if (width < 1000 && id !== 'a11ye-overview') {
                    assert.equal(layout.rowPadding, '4px 12px', `${id} card padding at ${width}px`);
                    for (const cell of layout.cells) {
                        assert.equal(cell.padding, '8px 0px', `${id} card cell padding at ${width}px`);
                        assert.equal(cell.gap, '8px', `${id} card column gap at ${width}px`);
                        assert.equal(cell.labelWidth, width <= 419 ? 88 : 120, `${id} label width at ${width}px`);
                        assert.equal(cell.gridAlignment, 'center', `${id} stacked cell alignment at ${width}px`);
                        assert.ok(cell.centerDifference !== null && cell.centerDifference <= 1, `${id} label and value centers at ${width}px differ by ${cell.centerDifference}px`);
                    }
                } else {
                    for (const cell of layout.cells) assert.equal(cell.padding, '9px 8px', `${id} cell padding at ${width}px`);
                }
            }
        }
    } finally {
        await browser.close();
    }
});

test('overview surfaces scan history, priority, cluster and reading summaries', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await load(page, [['a11ye-overview', {
            ...overview, notice: null,
            scans: history([scanItem({ status: 'completed', active: false, pages_scanned: 8, completed_at: '2026-12-01T00:00:00Z' })]),
            priorities: screens.priorities.result, clusters: screens.clusters.result, content: screens.content.result,
        }]]);
        for (const name of ['Scan history', 'Fix first', 'Highest-risk cluster', 'Reading level', 'Scans and reports']) {
            await page.getByRole('heading', { name }).waitFor();
        }
        await page.getByText('8 pages scanned', { exact: true }).waitFor();
        await page.getByRole('heading', { name: 'Add alt text' }).waitFor();
        await page.getByText('1 active issue across 1 page in the report.').waitFor();
        await page.getByText('Grade 9', { exact: true }).waitFor();
        assert.equal(await page.evaluate(() => window.injected), undefined);
        await assertAccessible(page, '#a11ye-overview');
    } finally {
        await browser.close();
    }
});

test('overview distinguishes historical scans and incomplete or stale reports', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
        const clusterResult = screens.clusters.result;
        await load(page, [['a11ye-overview', {
            ...overview, notice: null,
            scans: history([
                scanItem({ id: 20 }),
                scanItem({ id: 19, status: 'completed', active: false, total_violations: 2, completed_at: '2026-12-03T00:00:00Z' }),
                scanItem({ id: 18, status: 'completed', active: false, total_violations: null, completed_at: '2026-12-02T00:00:00Z' }),
                scanItem({ id: 17, status: 'completed', active: false, total_violations: 5, completed_at: '2026-12-01T00:00:00Z' }),
            ]),
            priorities: { data: null, error: 'Priorities unavailable.', staleError: null, fetchedAt: null },
            clusters: { ...clusterResult, staleError: 'Network failed.', data: { ...clusterResult.data, report: { ...clusterResult.data.report, truncated: true } } },
            content: result({ attempt: { status: 'failed' }, report: null }),
        }]]);
        await page.getByText('1 scan queued or running').waitFor();
        await page.getByText('At least 1 listed cluster').waitFor();
        assert.ok(await page.getByRole('alert').filter({ hasText: 'Refresh failed: Network failed.' }).count() > 0);
        await page.getByRole('alert').filter({ hasText: 'Priorities unavailable.' }).waitFor();
        await page.getByRole('alert').filter({ hasText: 'The latest report generation failed.' }).waitFor();
        await page.getByText('A lower count does not mean issues are fixed.', { exact: false }).waitFor();
        assert.equal(await page.locator('.a11ye-overview-chart svg line').count(), 5);
        assert.equal(await page.locator('.a11ye-overview-chart-bar').count(), 3);
        await page.getByText('View as table').focus();
        await page.keyboard.press('Enter');
        const table = page.getByRole('table', { name: 'Recent completed property scans' });
        assert.equal(await table.getByRole('rowheader', { name: '20' }).count(), 0);
        assert.equal(await table.getByRole('rowheader', { name: '18' }).count(), 1);
        await table.getByText('Not available').first().waitFor();
        assert.equal(await page.getByRole('link', { name: '3 high issues' }).getAttribute('href'), `${links.issues}&severity=high`);
        await assertAccessible(page, '#a11ye-overview');
    } finally {
        await browser.close();
    }
});

test('overview does not infer a latest scan when completion dates are missing', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', {
            ...overview, notice: null,
            scans: history([
                scanItem({ id: 1, status: 'completed', active: false, total_violations: 4, completed_at: null }),
                scanItem({ id: 2, status: 'completed', active: false, total_violations: 2, completed_at: '2026-12-01T00:00:00Z' }),
            ]),
        }]]);
        await page.getByText('Some completion dates are unavailable, so the latest scan cannot be determined.').waitFor();
        await page.getByText('Scans without valid completion dates are omitted from the chart.').waitFor();
        assert.equal(await page.locator('.a11ye-overview-chart .a11ye-chart-point').count(), 1);
        assert.equal(await page.getByRole('heading', { name: 'Found in scan 2' }).count(), 0);
    } finally {
        await browser.close();
    }
});

test('reading charts use recognized included metrics and show exact counts at every viewport', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
        const levels = ['Grade 3 (Flesch-Kincaid)', 'Grade 7', 'Grade 8', 'Grade 9', 'Grade 10', 'Grade 11', 'Grade 12', 'Grade 15', null, 'Advanced'];
        const metrics = levels.map((reading_level, index) => ({ page_url: `https://example.test/page-${index}`, reading_level, reading_time: null, word_count: null }));
        const content = report({ ...screens.content.result.data.report, pages_analyzed: 50, reading_metrics: metrics });
        await load(page, [['a11ye-content', { ...screens.content, result: content }]]);
        const distribution = page.locator('.a11ye-reading-distribution');
        await distribution.getByText('Reading-level distribution for 8 included page metrics.').waitFor();
        for (const [label, count] of [['Grade 1 to 6', 1], ['Grade 7 to 8', 2], ['Grade 9 to 10', 2], ['Grade 11 to 12', 2], ['Grade 13 and up', 1]]) {
            assert.equal(await distribution.getByRole('listitem').filter({ hasText: `${label}: ${count}` }).count(), 1);
        }
        await distribution.getByText('2 included metrics have an unavailable or unrecognized reading level and are excluded.').waitFor();
        assert.deepEqual(await distribution.locator('.a11ye-reading-distribution-bar > span').evaluateAll(spans => spans.map(span => Number(span.style.flexGrow))), [1, 2, 2, 2, 1]);
        const metricsTab = page.getByRole('tab', { name: 'Reading metrics (10 shown)' });
        await metricsTab.focus();
        await page.keyboard.press('Enter');
        await metricsTab.hover();
        await page.waitForFunction(() => {
            const tab = document.querySelector('#a11ye-content').shadowRoot.querySelector('[role="tab"][aria-selected="true"]');
            return getComputedStyle(tab).backgroundColor === 'rgb(15, 23, 42)' && getComputedStyle(tab).color === 'rgb(255, 255, 255)';
        });
        assert.deepEqual(await metricsTab.evaluate(el => ({ color: getComputedStyle(el).color, background: getComputedStyle(el).backgroundColor })), { color: 'rgb(255, 255, 255)', background: 'rgb(15, 23, 42)' });
        const table = page.getByRole('table', { name: 'Reading metrics by page' });
        const rows = table.getByRole('row');
        assert.equal(await rows.nth(1).locator('.a11ye-reading-level-track > span').evaluate(el => el.style.width), '20%');
        assert.equal(await rows.nth(8).locator('.a11ye-reading-level-track > span').evaluate(el => el.style.width), '100%');
        assert.equal(await rows.nth(9).locator('.a11ye-reading-level-track').count(), 0);
        assert.equal(await rows.nth(10).locator('.a11ye-reading-level-track').count(), 0);
        for (const width of [320, 390, 768, 1240]) {
            await page.setViewportSize({ width, height: 800 });
            await assertAccessible(page, '#a11ye-content');
        }

        await load(page, [['a11ye-overview', { ...overview, notice: null, content }]]);
        await page.locator('.a11ye-reading-distribution').getByText('Reading-level distribution for 8 included page metrics.').waitFor();
        assert.equal(await page.locator('.a11ye-reading-distribution li').count(), 5);
    } finally {
        await browser.close();
    }
});

test('reading and cluster charts do not invent unavailable values', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const metrics = [{ page_url: 'https://example.test/', reading_level: 'Unknown', reading_time: null, word_count: null }];
        const content = report({ ...screens.content.result.data.report, reading_metrics: metrics });
        await load(page, [['a11ye-content', { ...screens.content, result: content }]]);
        await page.getByText('Reading-level distribution is unavailable for the included metrics.').waitFor();
        assert.equal(await page.locator('.a11ye-reading-distribution-bar').count(), 0);
        await load(page, [['a11ye-clusters', screens.clusters]]);
        await page.getByText('Cluster share is unavailable:', { exact: false }).waitFor();
        assert.equal(await page.locator('.a11ye-cluster-share-track').count(), 0);
    } finally {
        await browser.close();
    }
});

test('non-overview views omit routine timestamps without hiding refresh errors or changing overview', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 390, height: 800 } });
        for (const name of ['clusters', 'priorities', 'content']) {
            const data = screens[name];
            const current = { ...data, result: { ...data.result, data: { ...data.result.data, generated_at: '2027-01-02T12:12:45.472020Z', report: { ...data.result.data.report, generated_at: '2027-01-01T22:25:22Z' } } } };
            await load(page, [['a11ye-screen', current]]);
            const fetched = page.getByText('Fetched:', { exact: false });
            const generated = page.getByText('Report generated:', { exact: false });
            assert.equal(await fetched.count(), 0);
            assert.equal(await generated.count(), 0);
            assert.equal(await page.getByText('Data details', { exact: true }).count(), 0);
            for (const width of [1240, 768, 390, 320]) {
                await page.setViewportSize({ width, height: 800 });
                await assertAccessible(page, '#a11ye-screen');
            }
            await load(page, [['a11ye-screen', { ...current, result: { ...current.result, staleError: 'Network failed.' } }]]);
            assert.equal(await page.getByRole('alert').filter({ hasText: 'Refresh failed: Network failed.' }).isVisible(), true);
            assert.equal(await page.getByText('Fetched:', { exact: false }).count(), 0);
        }
        const completed = scanItem({ status: 'completed', active: false, completed_at: '2027-01-01T22:25:22Z' });
        for (const current of [screens.issues, { ...scansView, scans: history([completed]) }, settings, pageView]) {
            await load(page, [['a11ye-screen', current]]);
            await page.locator('#a11ye-screen').locator('.a11ye-content').waitFor();
            assert.equal(await page.getByText('Fetched:', { exact: false }).count(), 0, current.view);
            assert.equal(await page.getByText('API generated:', { exact: false }).count(), 0, current.view);
            assert.equal(await page.getByText('Report generated:', { exact: false }).count(), 0, current.view);
        }
        await load(page, [['a11ye-overview', { ...overview, risk: { ...overview.risk, data: null }, scans: history([completed]) }]]);
        assert.equal(await page.getByText('Fetched:', { exact: false }).isVisible(), true);
        assert.equal(await page.getByText('API generated:', { exact: false }).isVisible(), true);
    } finally {
        await browser.close();
    }
});

test('overview report pills show actual states and the page matching icon matches the handoff', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const completed = scanItem({ status: 'completed', active: false, total_violations: 3, completed_at: '2027-01-01T22:25:22Z' });
        const ready = { ...overview, notice: null, scans: history([completed]), clusters: screens.clusters.result, priorities: screens.priorities.result, content: screens.content.result };
        const variants = [
            [ready, ['Done', 'Ready', 'Ready', 'Ready']],
            [{ ...ready, scans: history([scanItem()]), clusters: { ...ready.clusters, data: { ...ready.clusters.data, attempt: { status: 'pending' } } }, priorities: { ...ready.priorities, data: { ...ready.priorities.data, attempt: { status: 'failed' } } }, content: { ...ready.content, data: { ...ready.content.data, attempt: { status: 'processing' } } } }, ['In progress', 'Queued', 'Failed', 'Generating']],
            [{ ...ready, scans: { ...ready.scans, staleError: 'Network failed.' }, clusters: { ...ready.clusters, staleError: 'Network failed.' }, priorities: null, content: { ...ready.content, data: { ...ready.content.data, report: null } } }, ['Stale', 'Stale', 'Unavailable', 'No report']],
        ];
        for (const [data, expected] of variants) {
            await load(page, [['a11ye-overview', data]]);
            assert.deepEqual(await page.locator('.a11ye-overview-reports .a11ye-overview-pill').allTextContents(), expected);
            assert.equal(await page.locator('.a11ye-overview-warning-icon').getAttribute('aria-hidden'), 'true');
            assert.equal(await page.locator('.a11ye-overview-warning-icon').textContent(), '!');
            assert.equal(await page.locator('.a11ye-overview-warning-icon').evaluate(icon => icon.getBoundingClientRect().left < icon.nextElementSibling.getBoundingClientRect().left), true);
        }
        await load(page, [['a11ye-overview', ready]]);
        assert.equal(await page.locator('.a11ye-overview-pill-ready svg').count(), 4);
        for (const width of [1240, 768, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            await assertAccessible(page, '#a11ye-overview');
        }
    } finally {
        await browser.close();
    }
});

test('highest risk cluster bars use current totals and retain honest unavailable states and focus', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const original = screens.clusters.result.data.report.items[0];
        const critical = { ...original, name: 'Critical gallery', severity: 'critical', priority: 'high', active_issue_count: 2 };
        const larger = { ...original, name: 'Larger low risk cluster', severity: 'low', active_issue_count: 100 };
        const clusters = report({ issues_analyzed: 999, items: [larger, { ...critical, name: 'Lower priority gallery', priority: 'low' }, critical] });
        const risk = result({ issue_counts: { total: 200 }, generated_at: 'now' });
        await load(page, [['a11ye-clusters', { ...screens.clusters, result: clusters, risk }]]);
        await page.locator('.a11ye-clusters-summary').getByRole('heading', { name: 'Critical gallery' }).waitFor();
        assert.equal(await page.locator('.a11ye-cluster-share-track > span').evaluate(bar => bar.style.width), '1%');
        await page.getByText('2 of 200 current active issues across 1 page.').waitFor();
        for (const width of [1240, 768, 390, 320]) {
            await page.setViewportSize({ width, height: 800 });
            await assertAccessible(page, '#a11ye-clusters');
        }
        await page.getByRole('button', { name: 'View cluster Critical gallery', exact: true }).press('Enter');
        assert.equal(await page.getByRole('heading', { level: 1 }).evaluate(heading => heading === heading.getRootNode().activeElement), true);
        assert.equal(await page.locator('.a11ye-cluster-share-track > span').evaluate(bar => bar.style.width), '1%');
        await page.getByRole('button', { name: 'Back to all clusters', exact: true }).press('Enter');
        assert.equal(await page.getByRole('button', { name: 'View cluster Critical gallery', exact: true }).evaluate(button => button === button.getRootNode().activeElement), true);
        await load(page, [['a11ye-overview', { ...overview, clusters, risk }]]);
        await page.getByRole('heading', { name: 'Critical gallery' }).waitFor();
        assert.equal(await page.locator('.a11ye-cluster-share-track > span').evaluate(bar => bar.style.width), '1%');
        for (const badRisk of [null, { ...risk, staleError: 'Network failed.' }, { ...risk, data: null, error: 'Read failed.' }, result({ issue_counts: { total: 0 }, generated_at: 'now' }), result({ issue_counts: { total: 1 }, generated_at: 'now' })]) {
            await load(page, [['a11ye-clusters', { ...screens.clusters, result: clusters, risk: badRisk }]]);
            assert.equal(await page.locator('.a11ye-cluster-share-track').count(), 0);
            assert.equal(await page.getByText('Cluster share is unavailable:', { exact: false }).isVisible(), true);
        }
        await load(page, [['a11ye-clusters', { ...screens.clusters, result: { ...clusters, staleError: 'Old cluster data.' }, risk }]]);
        assert.equal(await page.locator('.a11ye-cluster-share-track').count(), 0);
        await load(page, [['a11ye-clusters', { ...screens.clusters, result: report({ issues_analyzed: 999, items: [{ ...critical, active_issue_count: 0 }] }), risk }]]);
        assert.equal(await page.locator('.a11ye-cluster-share-track > span').evaluate(bar => bar.style.width), '0%');
    } finally {
        await browser.close();
    }
});

test('scan chart plots one real zero and keeps missing values as gaps', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 1240, height: 800 } });
        await load(page, [['a11ye-overview', {
            ...overview, notice: null,
            scans: history([
                scanItem({ id: 3, status: 'completed', active: false, total_violations: 0, pages_scanned: 0, completed_at: '2026-12-03T00:00:00Z' }),
                scanItem({ id: 2, status: 'completed', active: false, total_violations: null, completed_at: '2026-12-02T00:00:00Z' }),
                scanItem({ id: 1, status: 'completed', active: false, total_violations: 4, completed_at: '2026-12-01T00:00:00Z' }),
            ]),
        }]]);
        assert.equal(await page.locator('.a11ye-overview-chart .a11ye-chart-point').count(), 2);
        assert.equal(await page.locator('.a11ye-overview-chart .a11ye-chart-point').last().evaluate(point => point.style.top), '90%');
        assert.equal(await page.locator('.a11ye-overview-chart svg polygon').count(), 0);
        assert.equal(await page.locator('.a11ye-overview-chart-bar').last().evaluate(bar => bar.style.height), '0px');
        await page.getByText('View as table').press('Enter');
        await page.getByRole('table', { name: 'Recent completed property scans' }).getByText('Not available').first().waitFor();
    } finally {
        await browser.close();
    }
});

test('scans view keeps queued work distinct from completed work and polls until it finishes', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await page.clock.install();
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            requests.push(route.request().postData());
            return route.fulfill({ json: { success: true, data: {
                ...scansView,
                scans: history([scanItem({ status: 'completed', active: false })]),
                reports: [analysis('issue-clusters', 'Issue clusters', { hasReport: true, generatedAt: '2026-12-01T00:00:00Z' }), scansView.reports[1]],
            } }, headers: cors });
        });
        await load(page, [['a11ye-scans', scansView]]);
        const status = page.getByRole('row').filter({ has: page.getByRole('rowheader', { name: '12' }) }).getByRole('cell').nth(1).locator('span:last-child');
        assert.equal(await status.textContent(), 'Queued');
        await page.getByText('In progress: 1 scan, 1 analysis.').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Generate Issue clusters' }).isDisabled(), true);
        assert.equal(await page.getByRole('button', { name: 'Generate Content audit' }).isEnabled(), true);
        await assertAccessible(page, '#a11ye-scans');
        const pause = page.getByRole('button', { name: 'Pause automatic updates' });
        await pause.click();
        await page.clock.runFor(31000);
        assert.equal(requests.length, 0);
        await pause.click();
        await page.clock.runFor(16000);
        await page.getByText('No scans or analyses are in progress.').waitFor();
        assert.equal(await status.textContent(), 'Completed');
        assert.match(requests[0], /name="action"\r\n\r\na11yengine_status/);
        assert.match(requests[0], /name="_wpnonce"\r\n\r\nstatus-nonce/);
        await page.clock.runFor(31000);
        assert.equal(requests.length, 1);
    } finally {
        await browser.close();
    }
});

test('scans use real latest data and require confirmation before queuing', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            requests.push(route.request().postData());
            return route.fulfill({ json: { success: true, data: { ...scansView, notice: { message: 'Scan queued.', error: false } } }, headers: cors });
        });
        await load(page, [['a11ye-scans', {
            ...scansView,
            scans: history([
                scanItem({ id: 8, created_at: '2026-11-01T00:00:00Z' }),
                scanItem({ id: 9, status: 'completed', active: false, created_at: '2026-12-01T00:00:00Z', pages_scanned: 0, total_violations: 0 }),
            ]),
            reports: [analysis('issue-clusters', 'Issue clusters', { hasReport: true, generatedAt: '2026-12-01T00:00:00Z' })],
        }]]);
        const lastScan = page.locator('.a11ye-scans-summary section').first();
        await lastScan.getByText('Scan 9', { exact: false }).waitFor();
        assert.equal(await lastScan.getByText('Completed').count(), 1);
        assert.equal(await lastScan.locator('dd').nth(0).textContent(), '0');
        assert.equal(await page.getByRole('link', { name: 'View report Issue clusters' }).getAttribute('href'), links.clusters);
        const queue = page.getByRole('button', { name: 'Queue property scan' });
        await queue.click();
        assert.equal(requests.length, 0);
        const confirm = page.getByRole('checkbox', { name: /I understand this queues/ });
        await confirm.focus();
        await page.keyboard.press('Space');
        await page.keyboard.press('Tab');
        assert.equal(await queue.evaluate(button => button.getRootNode().activeElement === button), true);
        await page.keyboard.press('Enter');
        await page.getByText('Scan queued.').waitFor();
        assert.equal(await page.locator('[data-admin-action-notice]').evaluate(notice => notice.getRootNode().activeElement === notice), true);
        assert.match(requests[0], /name="confirm_scan"\r\n\r\n1/);
        assert.match(requests[0], /name="_wpnonce"\r\n\r\nscan-nonce/);
        await assertAccessible(page, '#a11ye-scans');
    } finally {
        await browser.close();
    }
});

test('scans do not invent latest scans or progress when data is unavailable', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-scans', { ...scansView, scans: history([scanItem({ created_at: '' })]), reports: [] }]]);
        await page.getByText('The latest scan cannot be determined because a request date is unavailable.').waitFor();
        await load(page, [['a11ye-scans', { ...scansView, scans: { data: null, error: 'History unavailable.', staleError: null, fetchedAt: null }, reports: [] }]]);
        await page.getByText('Scan status unavailable.').waitFor();
        assert.equal(await page.getByText('No scans or analyses are in progress.').count(), 0);
    } finally {
        await browser.close();
    }
});

test('page rescan tracks completion, pauses updates and refreshes the issue list', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await page.clock.install();
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            const body = route.request().postData();
            requests.push(body);
            if (body.includes('a11yengine_page_scan_status')) {
                const statusCalls = requests.filter(request => request.includes('a11yengine_page_scan_status')).length;
                return route.fulfill({ json: { success: true, data: statusCalls === 1
                    ? { scanId: 12, status: 'running', stalled: false }
                    : { scanId: 12, status: 'completed', stalled: false, result: result({ data: [], meta: { total: 0 }, generated_at: 'now' }), freshness: { lastScanAt: null, edited: false, active: false }, refreshError: null } }, headers: cors });
            }
            return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'pending', message: 'Scan 12 queued.' } }, headers: cors });
        });
        await load(page, [['a11ye-page-42', { ...pageView, freshness: { lastScanAt: null, edited: true, active: false }, rescan: { ajaxUrl: shared.ajaxUrl, nonce: 'rescan-nonce' } }]]);
        await page.getByText('Edited since the last scan; results may be outdated.').waitFor();
        const button = page.getByRole('button', { name: 'Rescan this page' });
        await button.click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 is running.' }).waitFor();
        assert.equal(await button.getAttribute('aria-disabled'), 'true');
        await button.click({ force: true });
        assert.equal(requests.length, 2);
        assert.match(requests[0], /name="post_id"\r\n\r\n42/);
        assert.match(requests[0], /name="_wpnonce"\r\n\r\nrescan-nonce/);
        assert.match(requests[1], /name="scan_id"\r\n\r\n12/);
        assert.equal(await page.getByRole('heading', { name: '1 active issue', exact: true }).count(), 1);
        await assertAccessible(page, '#a11ye-page-42');
        const pause = page.getByRole('button', { name: 'Pause automatic updates' });
        await pause.click();
        await page.clock.runFor(31000);
        assert.equal(requests.length, 2);
        await page.getByRole('button', { name: 'Resume automatic updates' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 completed and the latest issues were refreshed.' }).waitFor();
        await page.getByText('No active issues matched this URL; coverage unknown.').waitFor();
        assert.equal(await page.getByRole('heading', { name: '1 active issue', exact: true }).count(), 0);
        assert.equal(await page.getByRole('button', { name: 'Automatic updates stopped' }).getAttribute('aria-disabled'), 'true');
        assert.equal(await page.getByRole('button', { name: 'Automatic updates stopped' }).evaluate(node => node.getRootNode().activeElement === node), true);
        await page.clock.runFor(31000);
        assert.equal(requests.length, 3);
        await assertAccessible(page, '#a11ye-page-42');
    } finally {
        await browser.close();
    }
});

test('page rescan preserves old issues and retries a failed result refresh without another scan', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const requests = [];
        await page.route(shared.ajaxUrl, route => {
            const body = route.request().postData();
            requests.push(body);
            if (!body.includes('a11yengine_page_scan_status')) {
                return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'pending', message: 'Scan 12 queued.' } }, headers: cors });
            }
            const retry = requests.filter(request => request.includes('a11yengine_page_scan_status')).length > 1;
            return route.fulfill({ json: { success: true, data: {
                scanId: 12, status: 'completed', stalled: false,
                result: retry ? result({ data: [{ ...issue, last_check: { scan_id: 12, completed_at: null, detected: false } }], meta: { total: 1 }, generated_at: 'now' }) : null,
                freshness: null, refreshError: retry ? null : 'Connection unavailable.',
            } }, headers: cors });
        });
        await load(page, [['a11ye-page-42', { ...pageView, rescan: { ajaxUrl: shared.ajaxUrl, nonce: 'rescan-nonce' } }]]);
        await page.getByRole('button', { name: 'Rescan this page' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 completed, but results could not be refreshed.' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: '1 active issue', exact: true }).count(), 1);
        await page.getByRole('button', { name: 'Check scan status again' }).click();
        await page.getByText('Not detected in scan 12').waitFor();
        await page.getByText(/"Not detected" may mean/).waitFor();
        assert.equal(requests.filter(request => !request.includes('a11yengine_page_scan_status')).length, 1);
        assert.equal(await page.getByRole('button', { name: 'Check scan status again' }).evaluate(node => node.getRootNode().activeElement === node), true);
    } finally {
        await browser.close();
    }
});

test('page rescan reports stalled and failed scans without replacing the results', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        let checks = 0;
        await page.route(shared.ajaxUrl, route => {
            if (!route.request().postData().includes('a11yengine_page_scan_status')) {
                return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'pending' } }, headers: cors });
            }
            checks++;
            return route.fulfill({ json: { success: true, data: { scanId: 12, status: checks === 1 ? 'running' : 'failed', stalled: checks === 1 } }, headers: cors });
        });
        await load(page, [['a11ye-page-42', { ...pageView, rescan: { ajaxUrl: shared.ajaxUrl, nonce: 'rescan-nonce' } }]]);
        await page.getByRole('button', { name: 'Rescan this page' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 appears stalled.' }).waitFor();
        await page.getByRole('button', { name: 'Check scan status again' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 failed.' }).waitFor();
        assert.equal(await page.getByRole('heading', { name: '1 active issue', exact: true }).count(), 1);
        assert.equal(await page.getByRole('button', { name: 'Rescan this page' }).getAttribute('aria-disabled'), 'false');
    } finally {
        await browser.close();
    }
});

test('page rescan stops on a status error and can retry the same scan', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.clock.install();
        let checks = 0;
        await page.route(shared.ajaxUrl, route => {
            if (!route.request().postData().includes('a11yengine_page_scan_status')) {
                return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'pending' } }, headers: cors });
            }
            checks++;
            return checks === 1
                ? route.fulfill({ status: 403, json: { success: false, data: { message: 'Your session has expired.' } }, headers: cors })
                : route.fulfill({ json: { success: true, data: { scanId: 12, status: 'failed', stalled: false } }, headers: cors });
        });
        await load(page, [['a11ye-page-42', { ...pageView, rescan: { ajaxUrl: shared.ajaxUrl, nonce: 'rescan-nonce' } }]]);
        await page.getByRole('button', { name: 'Rescan this page' }).click();
        await page.getByRole('status').filter({ hasText: 'Your session has expired.' }).waitFor();
        await page.clock.runFor(31000);
        assert.equal(checks, 1);
        await page.getByRole('button', { name: 'Check scan status again' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 failed.' }).waitFor();
        assert.equal(checks, 2);
    } finally {
        await browser.close();
    }
});

test('page rescan suspends polling while the tab is hidden', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await page.clock.install();
        let checks = 0;
        let resume;
        const resumed = new Promise(resolve => { resume = resolve; });
        await page.route(shared.ajaxUrl, route => {
            if (!route.request().postData().includes('a11yengine_page_scan_status')) {
                return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'pending' } }, headers: cors });
            }
            checks++;
            if (checks === 2) resume();
            return route.fulfill({ json: { success: true, data: { scanId: 12, status: 'running', stalled: false } }, headers: cors });
        });
        await load(page, [['a11ye-page-42', { ...pageView, rescan: { ajaxUrl: shared.ajaxUrl, nonce: 'rescan-nonce' } }]]);
        await page.getByRole('button', { name: 'Rescan this page' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 12 is running.' }).waitFor();
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: true, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.clock.runFor(31000);
        assert.equal(checks, 1);
        await page.evaluate(() => {
            Object.defineProperty(document, 'hidden', { value: false, configurable: true });
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await resumed;
        assert.equal(checks, 2);
    } finally {
        await browser.close();
    }
});

test('issue status saves only on request and reports the outcome', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        const requests = [];
        const replies = [
            { status: 502, json: { success: false, data: { message: 'Status was not confirmed: try again.' } } },
            { status: 200, json: { success: true, data: { message: 'Issue 101 saved as Resolved.' } } },
        ];
        await page.route(shared.ajaxUrl, route => {
            requests.push(route.request().postData());
            return route.fulfill({ ...replies.shift(), headers: cors });
        });
        await load(page, [['a11ye-page-42', {
            ...pageView,
            result: result({ data: [{ ...issue, last_check: { scan_id: 9, completed_at: null, detected: true } }], meta: { total: 1 }, generated_at: 'now' }),
            statusAction: { ajaxUrl: shared.ajaxUrl, nonce: 'status-change-nonce' },
        }]]);
        await page.getByText('Latest page scan: 1 still detected, 0 not detected.').waitFor();
        const select = page.getByRole('combobox', { name: 'Status for issue 101' });
        const save = page.getByRole('button', { name: 'Save status for issue 101' });
        assert.equal(await save.getAttribute('aria-disabled'), 'true');
        await select.selectOption('resolved');
        assert.equal(requests.length, 0);
        await save.click();
        await page.getByRole('alert').filter({ hasText: 'Status was not confirmed' }).waitFor();
        assert.equal(await select.inputValue(), 'resolved');
        await save.click();
        await page.getByRole('status').filter({ hasText: 'Issue 101 saved as Resolved.' }).waitFor();
        assert.equal(await save.getAttribute('aria-disabled'), 'true');
        assert.match(requests[1], /name="action"\r\n\r\na11yengine_issue_status/);
        assert.match(requests[1], /name="status"\r\n\r\nresolved/);
        assert.match(requests[1], /name="_wpnonce"\r\n\r\nstatus-change-nonce/);
        await assertAccessible(page, '#a11ye-page-42');
    } finally {
        await browser.close();
    }
});

test('copying a content suggestion reports success and failure', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-content', screens.content]]);
        await page.getByRole('button', { name: `Review suggestion Image alternative text 1 for ${linked.page_url}` }).click();
        await page.evaluate(() => {
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText: async text => { window.copied = text; } } });
        });
        const button = page.getByRole('button', { name: /^Copy alt text/ });
        await button.click();
        await page.getByRole('status').filter({ hasText: 'Copied' }).waitFor();
        assert.equal(await page.evaluate(() => window.copied), 'Team at work');
        await page.evaluate(() => { navigator.clipboard.writeText = () => Promise.reject(new Error('denied')); });
        await button.click();
        await page.getByRole('status').filter({ hasText: 'Copy failed' }).waitFor();
    } finally {
        await browser.close();
    }
});

test('a failed regeneration keeps the previous report, and a missing report is not shown as a clean result', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const failed = { ...screens.clusters, result: result({ ...screens.clusters.result.data, attempt: { status: 'failed', requested_at: null } }) };
        const missing = { ...screens.priorities, result: result({ attempt: null, report: null, generated_at: 'now' }) };
        await load(page, [['a11ye-clusters', failed], ['a11ye-priorities', missing]]);
        await page.getByText(/latest issue clusters generation failed/).waitFor();
        await page.getByRole('heading', { level: 2, name: 'Images without alternatives' }).waitFor();
        await page.getByText(/No risk priorities report has been generated yet/).waitFor();
    } finally {
        await browser.close();
    }
});

test('stale data, preview error and malformed bootstrap are visible, not empty successes', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [
            ['a11ye-settings', { ...settings, properties: { ...settings.properties, staleError: 'Network unavailable.' } }],
            ['a11ye-preview', { view: 'preview', editorUrl: '/editor', error: 'The issue does not match this page.', preview: null }],
        ]);
        await page.getByText('Refresh failed: Network unavailable. Showing stale cached data.').waitFor();
        assert.equal(await page.getByRole('button', { name: 'Confirm property' }).isDisabled(), true);
        await page.getByText('The issue does not match this page.').waitFor();
        assert.equal(await page.getByRole('button', { name: /Highlight possible/ }).count(), 0);
        await load(page, [['bad', { view: 'invalid' }]]);
        await page.getByRole('alert').filter({ hasText: /could not be loaded/ }).waitFor();
    } finally {
        await browser.close();
    }
});

test('journey previews cannot highlight and collapse when focus moves back to the page', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-preview', { view: 'preview', editorUrl: '/editor', error: null, preview: { scan: { id: 12, completed_at: null, is_journey: true }, truncated: true, data: [{ id: 33, message: 'Example', element_identifier: '#target' }] } }]], '<main><h1>Page</h1><button id="outside" style="position:fixed;bottom:20px;right:20px">Page control</button></main>');
        const finding = page.getByRole('button', { name: /Journey finding · cannot be highlighted/ });
        await finding.click();
        await page.getByRole('heading', { name: 'Cannot be highlighted' }).waitFor();
        assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
        await page.locator('#outside').focus();
        await page.getByRole('button', { name: 'Expand', exact: true }).waitFor();
        const panel = await page.getByRole('complementary').boundingBox();
        const control = await page.locator('#outside').boundingBox();
        assert.ok(panel.y + panel.height <= control.y, 'The collapsed preview must not obscure the focused page control.');
    } finally {
        await browser.close();
    }
});
