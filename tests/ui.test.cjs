const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { load } = require('./ui-fixture.cjs');

const result = data => ({ data, error: null, staleError: null, fetchedAt: 1700000000 });
const issue = { id: 101, page_url: 'https://example.test/about/', rule_key: 'image-alt', severity: 'high', wcag_criteria: '1.1.1', status: 'open', description: '<img src=x onerror="window.injected=true">', first_detected_at: null, previewUrl: '/about/?a11ye_issue=101&a11ye_nonce=preview-nonce' };
const overview = {
    view: 'overview', postUrl: 'https://example.test/wp-admin/admin-post.php',
    forms: { connection: 'connection-nonce', property: 'property-nonce', refresh: 'refresh-nonce', scan: 'scan-nonce' },
    connection: { origin: 'https://a11yengine.local', hasKey: true, propertyId: '7', propertySlug: 'example' },
    siteUrl: 'https://example.test/', notice: { message: 'Connection saved.', error: false },
    properties: result({ data: [{ id: 7, name: 'Example', base_url: 'https://example.test' }], generated_at: 'now' }),
    risk: result({ risk_score: null, snapshot_date: null, issue_counts: { high: 3, total: 3 }, generated_at: 'now' }),
    issues: result({ data: [issue], generated_at: 'now', priorityCount: 3 }),
};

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
        assert.equal(await page.getByText('No risk snapshot', { exact: true }).count(), 1);
        assert.equal(await page.locator('#a11ye-overview').evaluate(host => {
            const root = host.shadowRoot;
            const box = root.querySelector('.a11ye-content');
            return box.scrollWidth <= box.clientWidth;
        }), true);
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const audit = await page.evaluate(() => window.axe.run(['#a11ye-overview', '#a11ye-page-42', '#a11ye-column-42']));
        assert.deepEqual(audit.violations.map(item => item.id), []);
        await page.route(overview.postUrl, route => route.fulfill({ contentType: 'text/html', body: '<p>Saved</p>' }));
        const [submitted] = await Promise.all([
            page.waitForRequest(overview.postUrl),
            page.getByRole('button', { name: 'Save connection' }).click(),
        ]);
        assert.equal(submitted.method(), 'POST');
        const submittedValues = new URLSearchParams(submitted.postData());
        assert.equal(submittedValues.get('action'), 'a11yengine_connection');
        assert.equal(submittedValues.get('_wpnonce'), 'connection-nonce');
        assert.equal(submittedValues.get('api_key'), '');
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
