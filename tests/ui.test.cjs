const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { root, load } = require('./ui-fixture.cjs');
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
const overview = {
    view: 'overview', postUrl: 'https://example.test/wp-admin/admin-post.php', ajaxUrl: 'https://example.test/wp-admin/admin-ajax.php',
    forms: { connection: 'connection-nonce', property: 'property-nonce', refresh: 'refresh-nonce', scan: 'scan-nonce' },
    connection: { origin: 'https://a11yengine.local', hasKey: true, propertyId: '7', propertySlug: 'example' },
    siteUrl: 'https://example.test/', notice: { message: 'Connection saved.', error: false },
    properties: result({ data: [{ id: 7, name: 'Example', base_url: 'https://example.test' }], generated_at: 'now' }),
    risk: result({ risk_score: null, snapshot_date: null, issue_counts: { high: 3, total: 3 }, generated_at: 'now' }),
    issues: result({ data: [issue], generated_at: 'now', priorityCount: 3 }),
};

test('overview retains its branding without the example dashboard header', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage({ viewport: { width: 375, height: 800 } });
        await load(page, [['a11ye-overview', overview]]);
        await page.getByRole('heading', { name: 'A11yEngine for WordPress' }).waitFor();
        assert.equal(await page.getByRole('img', { name: 'A11yEngine for WordPress' }).count(), 1);
        assert.equal(await page.getByText('Job Management').count(), 0);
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
            const summary = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Active issues by severity' }) });
            await summary.waitFor();
            assert.deepEqual(await summary.locator('dl > div').evaluateAll(items => Object.fromEntries(items.map(item => [
                item.querySelector('dt').textContent.trim(),
                item.querySelector('dd').textContent.trim(),
            ]))), { high: '3', total: '3' });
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
            ['a11ye-page-42', { view: 'page', published: true, result: result({ data: [issue], generated_at: 'now' }) }],
            ['a11ye-column-42', { view: 'column', message: '1 high. Coverage unknown.', editorUrl: '/editor' }],
        ], '<main><h1>WordPress</h1><button id="sentinel" style="color:rgb(0,128,0)">WordPress button</button></main><style>button { background: red !important; } input { width: 2000px !important; }</style>');
        const connection = page.locator('form').filter({ has: page.getByRole('button', { name: 'Save connection' }) });
        await connection.waitFor();
        const controls = await connection.evaluate(form => {
            const values = new FormData(form);
            return { action: form.getAttribute('action'), nonce: values.get('_wpnonce'), operation: values.get('action'), key: values.get('api_key') };
        });
        assert.deepEqual(controls, { action: overview.postUrl, nonce: 'connection-nonce', operation: 'a11yengine_connection', key: '' });
        assert.equal(await page.getByLabel('API key', { exact: true }).getAttribute('required'), null);
        assert.equal(await page.locator('[data-slot="card"]').count() > 0, true);
        assert.equal(await page.locator('[data-slot="table"]').count(), 2);
        assert.equal(await page.locator('[data-slot="badge"]').count() > 0, true);
        assert.equal(await page.evaluate(() => window.injected), undefined);
        assert.equal(await page.locator('#sentinel').evaluate(el => getComputedStyle(el).color), 'rgb(0, 128, 0)');
        assert.notEqual(await page.getByRole('button', { name: 'Save connection' }).evaluate(el => getComputedStyle(el).backgroundColor), 'rgb(255, 0, 0)');
        const scan = page.locator('form').filter({ has: page.getByRole('button', { name: 'Queue property scan' }) });
        assert.equal(await scan.evaluate(form => form.checkValidity()), false);
        await scan.getByRole('checkbox').check();
        assert.equal(await scan.evaluate(form => form.checkValidity()), true);
        assert.equal(await page.getByRole('heading', { name: 'Active issues by severity' }).count(), 1);
        assert.equal(await page.locator('#a11ye-overview').evaluate(host => {
            const root = host.shadowRoot;
            const box = root.querySelector('.a11ye-content');
            return box.scrollWidth <= box.clientWidth;
        }), true);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-overview', '#a11ye-page-42', '#a11ye-column-42']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
        await page.route(overview.ajaxUrl, route => route.fulfill({ json: { success: true, data: overview }, headers: { 'Access-Control-Allow-Origin': '*' } }));
        const [submitted] = await Promise.all([
            page.waitForRequest(overview.ajaxUrl),
            page.getByRole('button', { name: 'Save connection' }).click(),
        ]);
        assert.equal(submitted.method(), 'POST');
        assert.match(submitted.postData(), /name="action"\r\n\r\na11yengine_connection/);
        assert.match(submitted.postData(), /name="_wpnonce"\r\n\r\nconnection-nonce/);
        assert.match(submitted.postData(), /name="api_key"\r\n\r\n\r\n/);
        await page.getByRole('status').filter({ hasText: 'Connection saved.' }).waitFor();
    } finally {
        await browser.close();
    }
});

test('overview actions update React state without navigation, block duplicate requests, and retain the mounted view', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', overview]]);
        await page.getByRole('button', { name: 'Refresh data' }).waitFor();
        await page.evaluate(() => { window.mountSentinel = document.querySelector('#a11ye-overview').shadowRoot.querySelector('form'); });
        const originalUrl = page.url();
        let navigations = 0;
        page.on('framenavigated', () => { navigations++; });
        const submitted = [];
        let release;
        const held = new Promise(resolve => { release = resolve; });
        const next = {
            ...overview,
            forms: { connection: 'next-connection', property: 'next-property', refresh: 'next-refresh', scan: 'next-scan' },
            notice: { message: 'Data refreshed.', error: false },
            risk: result({ ...overview.risk.data, risk_score: 42, issue_counts: { high: 4, total: 4 } }),
        };
        await page.route(overview.ajaxUrl, async route => {
            submitted.push(route.request().postData());
            if (submitted.length === 1) await held;
            const action = submitted.at(-1);
            const data = action.includes('a11yengine_scan')
                ? { ...next, notice: { message: 'Scan 123 queued (pending).', error: false } }
                : action.includes('a11yengine_property')
                    ? { ...next, connection: { ...next.connection, propertySlug: 'selected-example' }, notice: { message: 'Property selected.', error: false } }
                    : action.includes('a11yengine_connection')
                        ? { ...next, notice: { message: 'Connection saved.', error: false } }
                        : next;
            await route.fulfill({ json: { success: true, data }, headers: { 'Access-Control-Allow-Origin': '*' } });
        });
        await page.getByRole('button', { name: 'Refresh data' }).focus();
        await page.getByRole('button', { name: 'Refresh data' }).press('Enter');
        await page.getByRole('status').filter({ hasText: 'Refreshing data...' }).waitFor();
        assert.equal(await page.getByRole('button', { name: 'Queue property scan' }).isDisabled(), true);
        await page.locator('form').first().evaluate(form => form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
        assert.equal(submitted.length, 1);
        release();
        const summary = page.locator('[data-slot="card"]').filter({ has: page.getByRole('heading', { name: 'Active issues by severity' }) });
        await summary.locator('dd').filter({ hasText: /^4$/ }).first().waitFor();
        assert.equal(await page.getByText('Risk score: 42', { exact: true }).count(), 0);
        await page.getByRole('status').filter({ hasText: 'Data refreshed.' }).waitFor();
        assert.equal(await page.evaluate(() => document.querySelector('#a11ye-overview').shadowRoot.activeElement?.textContent), 'Data refreshed.');
        assert.equal(await page.evaluate(() => window.mountSentinel === document.querySelector('#a11ye-overview').shadowRoot.querySelector('form')), true);
        await page.getByRole('button', { name: 'Confirm property' }).click();
        await page.getByText('selected-example', { exact: true }).waitFor();
        assert.match(submitted[1], /name="_wpnonce"\r\n\r\nnext-property/);
        await page.getByLabel('API key', { exact: true }).fill('new-test-key');
        await page.getByRole('button', { name: 'Save connection' }).click();
        await page.getByRole('status').filter({ hasText: 'Connection saved.' }).waitFor();
        assert.equal(await page.getByLabel('API key', { exact: true }).inputValue(), '');
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: 'Queue property scan' }).click();
        await page.getByRole('status').filter({ hasText: 'Scan 123 queued (pending).' }).waitFor();
        assert.match(submitted[3], /name="confirm_scan"\r\n\r\n1/);
        assert.equal(await page.getByRole('checkbox').isChecked(), false);
        assert.equal(submitted.length, 4);
        assert.equal(page.url(), originalUrl);
        assert.equal(navigations, 0);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-overview']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
    } finally {
        await browser.close();
    }
});

test('asynchronous errors are visible and focused without losing form entries or retrying scans', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-overview', overview]]);
        await page.getByLabel('API key', { exact: true }).fill('keep-unsubmitted-key');
        let requests = 0;
        await page.route(overview.ajaxUrl, async route => {
            requests++;
            if (requests === 1) {
                await route.fulfill({ status: 403, json: { success: false, data: { message: 'Your session has expired. Reload the page before trying again.' } }, headers: { 'Access-Control-Allow-Origin': '*' } });
            } else if (requests === 2) {
                await route.fulfill({ status: 400, json: { success: false, data: { ...overview, notice: { message: 'Select a property from the available list.', error: true } } }, headers: { 'Access-Control-Allow-Origin': '*' } });
            } else if (requests === 3) {
                await route.fulfill({ contentType: 'text/html', body: '<p>Login required</p>', headers: { 'Access-Control-Allow-Origin': '*' } });
            } else {
                await route.abort('failed');
            }
        });
        await page.getByRole('button', { name: 'Save connection' }).click();
        await page.getByRole('alert').filter({ hasText: 'Your session has expired.' }).waitFor();
        assert.match(await page.evaluate(() => document.querySelector('#a11ye-overview').shadowRoot.activeElement?.textContent), /Your session has expired/);
        assert.equal(await page.getByLabel('API key', { exact: true }).inputValue(), 'keep-unsubmitted-key');
        await page.getByRole('button', { name: 'Confirm property' }).click();
        await page.getByRole('alert').filter({ hasText: 'Select a property from the available list.' }).waitFor();
        await page.getByRole('button', { name: 'Refresh data' }).click();
        await page.getByRole('alert').filter({ hasText: 'Your changes may have been saved.' }).waitFor();
        await page.getByRole('checkbox').check();
        await page.getByRole('button', { name: 'Queue property scan' }).click();
        await page.getByRole('alert').filter({ hasText: 'The scan may nevertheless have been queued' }).waitFor();
        assert.equal(await page.getByRole('checkbox').isChecked(), true);
        assert.equal(await page.getByRole('button', { name: 'Queue property scan' }).isEnabled(), true);
        assert.equal(requests, 4);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-overview']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
    } finally {
        await browser.close();
    }
});

test('stale data, preview error and malformed bootstrap are visible, not empty successes', async () => {
    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        await load(page, [
            ['a11ye-overview', { ...overview, properties: { ...overview.properties, staleError: 'Network unavailable.' } }],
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
        await page.getByText(/highlighting is unavailable/).waitFor();
        assert.equal(await page.getByRole('button', { name: /Highlight possible/ }).count(), 0);
        await page.locator('#outside').focus();
        await page.getByRole('button', { name: 'Expand preview' }).waitFor();
        const panel = await page.getByRole('complementary').boundingBox();
        const control = await page.locator('#outside').boundingBox();
        assert.ok(panel.y + panel.height <= control.y, 'The collapsed preview must not obscure the focused page control.');
    } finally {
        await browser.close();
    }
});
