const path = require('node:path');

const root = path.resolve(__dirname, '..');

function viewMarkup(id, payload) {
    return `<div id="${id}" data-a11ye-view="${payload.view}"></div><script type="application/json" id="${id}-data">${JSON.stringify(payload).replace(/</g, '\\u003c')}</script>`;
}

async function load(page, views, before = '') {
    await page.setContent(`<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width, initial-scale=1"><title>Accessibility test</title></head><body>${before}${views.map(([id, payload]) => viewMarkup(id, payload)).join('')}</body></html>`);
    await page.addStyleTag({ path: path.join(root, 'css', 'preview.css') });
    await page.addScriptTag({ path: path.join(root, 'js', 'ui.js') });
}

module.exports = { root, load, viewMarkup };
