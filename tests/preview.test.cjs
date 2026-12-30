'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const { load } = require('./ui-fixture.cjs');

test('preview highlights only a unique visible match and reports failures', async () => {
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
        const first = page.getByRole('button', { name: 'Highlight possible location for finding 1', exact: true });
        await first.waitFor();
        assert.equal(await page.evaluate(() => document.getElementById('a11ye-preview').shadowRoot.activeElement.id), 'a11ye-preview-heading');
        await first.focus();
        await first.press('Enter');
        assert.equal(await page.locator('#target').evaluate(element => element.classList.contains('a11ye-highlighted-element')), true);
        assert.equal(await first.evaluate(element => element === element.getRootNode().activeElement), true);
        await page.getByRole('status').filter({ hasText: /possible location.*finding 1/i }).waitFor();
        await page.getByRole('button', { name: 'Highlight possible location for finding 2', exact: true }).click();
        assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
        await page.getByRole('status').filter({ hasText: /unique visible location could not be found/i }).waitFor();
        await page.getByRole('button', { name: 'Highlight possible location for finding 3', exact: true }).click();
        await page.getByRole('status').filter({ hasText: /selector is not supported/i }).waitFor();
        await page.getByRole('button', { name: 'Highlight possible location for finding 4', exact: true }).click();
        await page.getByRole('status').filter({ hasText: /unique visible location could not be found/i }).waitFor();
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
            await page.getByRole('button', { name: `Highlight possible location for finding ${id}`, exact: true }).click();
            await page.getByRole('status').filter({ hasText: new RegExp(`finding ${id} is highlighted`) }).waitFor();
        };
        for (let id = 1; id <= selectors.length; id += 1) await identify(id);
        const link = id => page.getByRole('link', { name: new RegExp(`for finding ${id}$`) });
        assert.equal(await link(1).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=42&action=edit&a11ye_block=0.1');
        assert.equal(await link(2).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=42&action=edit&a11ye_block=1');
        assert.equal(await link(3).getAttribute('href'), 'https://wordpress.example/about/?et_fb=1');
        assert.equal(await link(4).getAttribute('href'), 'https://wordpress.example/wp-admin/admin.php?page=et_theme_builder');
        assert.equal(await link(5).getAttribute('href'), 'https://wordpress.example/wp-admin/post.php?post=77&action=elementor&a11ye_element=abc123');
        assert.equal(await link(6).count(), 0);
        for (const text of ['Gutenberg block: Heading (position 1 > 2', 'ACF block: Hero', 'Divi Text "Body copy" (number 2 of its kind)', 'in a Theme Builder layout', 'Elementor widget: Image box', 'was not identified']) {
            await page.getByText(text).last().waitFor();
        }
        await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
        const accessibility = await page.evaluate(() => window.axe.run('#a11ye-preview'));
        assert.deepEqual(accessibility.violations.map(violation => violation.id), []);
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
