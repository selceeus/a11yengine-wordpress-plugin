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
