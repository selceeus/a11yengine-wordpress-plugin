'use strict';

const { test } = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { chromium } = require('playwright');

test('preview highlights only a unique visible match and reports failures', async () => {
	const browser = await chromium.launch({ headless: true });
	try {
		const page = await browser.newPage();
		await page.setContent(`<!doctype html><html lang="en"><head><title>Test</title></head><body>
			<main><h1>Page</h1><p id="target">Example</p><p class="duplicate">One</p><p class="duplicate">Two</p><p id="hidden" hidden>Hidden</p></main>
			<aside id="a11ye-preview" aria-label="Accessibility finding preview" tabindex="-1"><h2>Preview</h2>
				<p id="a11ye-preview-status" role="status"></p>
				<button class="a11ye-highlight" data-selector="#target" data-finding="1">Highlight one</button>
				<button class="a11ye-highlight" data-selector=".duplicate" data-finding="2">Highlight two</button>
				<button class="a11ye-highlight" data-selector="[" data-finding="3">Highlight three</button>
				<button class="a11ye-highlight" data-selector="#hidden" data-finding="4">Highlight four</button>
			</aside></body></html>`);
		await page.addStyleTag({ path: path.join(__dirname, '..', 'css', 'preview.css') });
		await page.addScriptTag({ path: path.join(__dirname, '..', 'js', 'preview.js') });
		assert.equal(await page.evaluate(() => document.activeElement.id), 'a11ye-preview');
		await page.getByRole('button', { name: 'Highlight one' }).focus();
		await page.keyboard.press('Enter');
		assert.equal(await page.locator('#target').evaluate((element) => element.classList.contains('a11ye-highlighted-element')), true);
		assert.equal(await page.evaluate(() => document.activeElement.textContent), 'Highlight one');
		await page.waitForFunction(() => /possible location.*finding 1/i.test(document.getElementById('a11ye-preview-status').textContent));
		await page.getByRole('button', { name: 'Highlight two' }).click();
		assert.equal(await page.locator('.a11ye-highlighted-element').count(), 0);
		await page.waitForFunction(() => /unique visible location could not be found/i.test(document.getElementById('a11ye-preview-status').textContent));
		await page.getByRole('button', { name: 'Highlight three' }).click();
		await page.waitForFunction(() => /selector is not supported/i.test(document.getElementById('a11ye-preview-status').textContent));
		await page.getByRole('button', { name: 'Highlight four' }).click();
		await page.waitForFunction(() => /unique visible location could not be found/i.test(document.getElementById('a11ye-preview-status').textContent));
		await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') });
		const accessibility = await page.evaluate(() => window.axe.run('#a11ye-preview'));
		assert.deepEqual(accessibility.violations.map((violation) => violation.id), []);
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
		await page.addScriptTag({ path: path.join(__dirname, '..', 'js', 'preview.js') });
		assert.equal(await page.evaluate(() => document.activeElement.id), 'a11yengine-page');
	} finally {
		await browser.close();
	}
});
