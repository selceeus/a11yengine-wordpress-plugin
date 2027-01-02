'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { load } = require('./ui-fixture.cjs');

test('preview highlights a selected visible match and reports failures', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await load(page, [['a11ye-preview', {
            view: 'preview', editorUrl: '/editor', error: null,
            preview: {
                scan: { id: 12, completed_at: '2026-01-01', is_journey: false },
                truncated: false,
                data: [
                    { id: 1, element_identifier: '#target', message: 'Example' },
                    { id: 2, element_identifier: '.duplicate', message: 'Duplicate' },
                    { id: 3, element_identifier: '[', message: 'Invalid' },
                    { id: 4, element_identifier: '#hidden', message: 'Hidden' },
                ],
            },
        }]], '<main><h1>Page</h1><p id="target">Example</p><p class="duplicate">One</p><p class="duplicate">Two</p><p id="hidden" hidden>Hidden</p></main>');
        const first = page.getByRole('button', { name: /1\. Example.*One visible element matches/ });
        await first.waitFor();
        assert.equal(await page.evaluate(() => document.getElementById('a11ye-preview').shadowRoot.activeElement.id), 'a11ye-preview-heading');
        await first.focus();
        await first.press('Enter');
        assert.equal(await page.locator('#target').evaluate(element => element.classList.contains('a11ye-highlighted-element')), true);
        assert.equal(await first.evaluate(element => element === element.getRootNode().activeElement), true);
        await page.getByRole('status').filter({ hasText: /possible location.*finding 1/i }).waitFor();
        await page.getByRole('button', { name: /2\. Duplicate.*2 possible visible matches/ }).click();
        assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
        assert.equal(await page.getByRole('link', { name: /for finding 2/ }).count(), 0);
        await page.waitForFunction(() => document.getElementById('a11ye-preview').shadowRoot.querySelectorAll('.a11ye-preview-marker').length === 2);
        assert.deepEqual(await page.locator('.a11ye-preview-marker span').allTextContents(), ['1', '2']);
        await page.getByRole('button', { name: 'Match 2' }).click();
        assert.equal(await page.locator('.duplicate').nth(1).evaluate(element => element.classList.contains('a11ye-highlighted-element')), true);
        assert.equal(await page.locator('.a11ye-preview-marker').nth(1).getAttribute('data-selected'), 'true');
        await page.locator('.duplicate').nth(1).evaluate(element => element.remove());
        await page.getByRole('status').filter({ hasText: 'matching elements changed' }).waitFor();
        assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
        assert.equal(await page.getByRole('link', { name: /for finding 2/ }).count(), 0);
        await page.getByRole('button', { name: /3\. Invalid.*Selector not supported/ }).click();
        await page.getByRole('status').filter({ hasText: /selector not supported/i }).waitFor();
        await page.getByRole('button', { name: /4\. Hidden.*No visible element matches/ }).click();
        await page.getByRole('status').filter({ hasText: /No visible element matches/i }).waitFor();
        await page.getByText('This does not mean the issue is fixed.', { exact: false }).waitFor();
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const accessibility = await page.evaluate(() => window.axe.run('#a11ye-preview'));
        assert.deepEqual(accessibility.violations.map(violation => violation.id), []);
    } finally {
        await browser.close();
    }
});

test('preview identifies the block, module or widget to edit', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage();
        const selectors = ['#block', '#acf', '#divi', '#theme', '#widget', '#template'];
        await load(page, [['a11ye-preview', {
            view: 'preview', editorUrl: '/editor', error: null,
            elements: {
                blocks: { '0': { name: 'core/group', title: 'Group' }, '0.1': { name: 'core/heading', title: 'Heading' }, '1': { name: 'acf/hero', title: 'Hero' } },
                blockEditUrl: 'https://wordpress.example/wp-admin/post.php?post=42&action=edit', selectsBlocks: true,
                diviLabels: { et_pb_text: ['Intro', 'Body copy'] },
                visualBuilderUrl: 'https://wordpress.example/about/?et_fb=1',
                themeBuilderUrl: 'https://wordpress.example/wp-admin/admin.php?page=et_theme_builder',
                postEditUrl: 'https://wordpress.example/wp-admin/post.php',
            },
            preview: {
                scan: { id: 12, completed_at: '2026-01-01', is_journey: false },
                truncated: false,
                data: selectors.map((selector, index) => ({ id: index + 1, element_identifier: selector, message: 'Example' })),
            },
        }]], `<main><h1>Page</h1>
            <!--a11ye-block:0--><div><!--a11ye-block:0.0--><p>One</p><!--/a11ye-block:0.0--><!--a11ye-block:0.1--><h2 id="block">Two</h2><!--/a11ye-block:0.1--></div><!--/a11ye-block:0-->
            <!--a11ye-block:1--><section><a id="acf" href="#">Hero</a></section><!--/a11ye-block:1-->
            <div class="et_pb_column et_pb_column_1_2"><div class="et_pb_module et_pb_text et_pb_text_1"><p>Intro</p></div><div class="et_pb_module et_pb_text et_pb_text_3"><p id="divi">Body</p></div></div>
            <div class="et_pb_text_0_tb_footer"><p id="theme">Footer</p></div>
            <div data-elementor-id="77"><div class="elementor-element" data-id="abc123" data-widget_type="image-box.default"><span id="widget">Box</span></div></div>
            <p id="template">Template</p></main>`);
        const identify = async id => {
            await page.getByRole('button', { name: new RegExp(`^${id}\\. Example`) }).click();
            await page.getByRole('status').filter({ hasText: new RegExp(`finding ${id} is highlighted`) }).waitFor();
        };
        const link = id => page.getByRole('link', { name: new RegExp(`for finding ${id}$`) });
        await identify(1);
        assert.equal(await link(1).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=42&action=edit&a11ye_block=0.1');
        await page.getByText('Gutenberg block: Heading (position 1 > 2', { exact: false }).waitFor();
        await identify(2);
        assert.equal(await link(2).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=42&action=edit&a11ye_block=1');
        await page.getByText('ACF block: Hero', { exact: false }).waitFor();
        await identify(3);
        assert.equal(await link(3).getAttribute('href'), 'https://wordpress.example/about/?et_fb=1');
        await page.getByText('Divi Text "Body copy" (number 2 of its kind)', { exact: false }).waitFor();
        await identify(4);
        assert.equal(await link(4).getAttribute('href'), 'https://wordpress.example/wp-admin/admin.php?page=et_theme_builder');
        await page.getByText('in a Theme Builder layout', { exact: false }).waitFor();
        await identify(5);
        assert.equal(await link(5).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=77&action=elementor&a11ye_element=abc123');
        await page.getByText('Elementor widget: Image box', { exact: false }).waitFor();
        await identify(6);
        assert.equal(await link(6).count(), 0);
        await page.getByText('The source could not be identified', { exact: false }).waitFor();
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const accessibility = await page.evaluate(() => window.axe.run('#a11ye-preview'));
        assert.deepEqual(accessibility.violations.map(violation => violation.id), []);
    } finally {
        await browser.close();
    }
});

test('preview rechecks multiple matches and returns focus when collapsed with Escape', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage({ viewport: { width: 320, height: 800 } });
        await load(page, [['a11ye-preview', {
            view: 'preview', issueId: 101, postId: 42, editorUrl: '/editor', rescan: null, error: null,
            preview: { scan: { id: 12, completed_at: null, is_journey: false }, truncated: true,
                data: [{ id: 1, element_identifier: '.candidate', message: 'Example finding' }] },
        }]], '<main><h1>Page</h1><p class="candidate">First</p><p class="candidate">Second</p></main>');
        await page.getByText('Only the first 100 locations from this scan are shown.').waitFor();
        await page.keyboard.press('Tab');
        const collapse = page.getByRole('button', { name: 'Collapse', exact: true });
        assert.equal(await collapse.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.keyboard.press('Tab');
        const finding = page.getByRole('button', { name: /Example finding/ });
        assert.match(await finding.textContent(), /2 possible visible matches/);
        assert.equal(await finding.evaluate(element => element.getRootNode().activeElement === element), true);
        await page.keyboard.press('Enter');
        await page.locator('.candidate').first().evaluate(element => element.remove());
        await page.getByRole('status').filter({ hasText: 'matching elements changed' }).waitFor();
        assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
        assert.equal(await page.getByRole('link', { name: /for finding/ }).count(), 0);
        await finding.focus();
        await page.keyboard.press('Escape');
        const expand = page.getByRole('button', { name: 'Expand', exact: true });
        assert.equal(await expand.evaluate(element => element.getRootNode().activeElement === element), true);
        assert.equal(await expand.getAttribute('aria-expanded'), 'false');
        assert.equal(await page.locator('#a11ye-preview').evaluate(host => {
            const panel = host.shadowRoot.querySelector('.a11ye-preview');
            return panel.scrollWidth <= panel.clientWidth;
        }), true);
    } finally {
        await browser.close();
    }
});

test('preview rescan uses the page nonce and keeps historical findings after completion', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage();
        const requests = [];
        await page.route('https://example.test/ajax', route => {
            const body = route.request().postData();
            requests.push(body);
            return route.fulfill({ headers: { 'Access-Control-Allow-Origin': '*' }, json: {
                success: true,
                data: body.includes('a11yengine_page_scan_status')
                    ? { scanId: 25, status: 'completed', stalled: false, result: { data: { data: [], meta: { total: 0 }, generated_at: 'now' } }, freshness: null }
                    : { scanId: 25, status: 'pending', message: 'Scan queued.' },
            } });
        });
        await load(page, [['a11ye-preview', {
            view: 'preview', issueId: 101, postId: 42, editorUrl: '/editor', error: null,
            rescan: { ajaxUrl: 'https://example.test/ajax', nonce: 'page-scan-nonce' },
            preview: { scan: { id: 12, completed_at: '2026-01-01', is_journey: false }, truncated: false,
                data: [{ id: 1, element_identifier: '#target', message: 'Old finding' }] },
        }]], '<main><h1>Page</h1><p id="target">Example</p></main>');
        await page.getByRole('button', { name: 'Rescan this page' }).click();
        await page.getByRole('status').filter({ hasText: 'Reopen this preview to load the latest findings.' }).waitFor();
        await page.getByText('Old finding', { exact: false }).waitFor();
        await page.getByText('From scan 12,', { exact: false }).waitFor();
        assert.match(requests[0], /name="post_id"\r\n\r\n42/);
        assert.match(requests[0], /name="_wpnonce"\r\n\r\npage-scan-nonce/);
        assert.match(requests[1], /name="action"\r\n\r\na11yengine_page_scan_status/);
    } finally {
        await browser.close();
    }
});

test('editor return link focuses the accessibility details', async () => {
    const browser = await chromium.launch({ headless: true });
    try {
        const page = await browser.newPage();
        await page.setContent('<!doctype html><html lang="en"><head><title>Editor</title></head><body><main id="a11yengine-page">Accessibility details</main></body></html>');
        await page.evaluate(() => { window.location.hash = '#a11yengine-page'; });
        await page.addScriptTag({ path: require('node:path').join(__dirname, '..', 'js', 'ui.js') });
        assert.equal(await page.evaluate(() => document.activeElement.id), 'a11yengine-page');
    } finally {
        await browser.close();
    }
});
