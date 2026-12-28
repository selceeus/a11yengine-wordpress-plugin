(function () {
	'use strict';

	const panel = document.getElementById('a11ye-preview');
	const status = document.getElementById('a11ye-preview-status');
	if (!panel) {
		if (window.location.hash === '#a11yengine-page') {
			const issueBox = document.getElementById('a11yengine-page');
			if (issueBox) {
				issueBox.setAttribute('tabindex', '-1');
				issueBox.focus();
			}
		}
		return;
	}
	panel.focus();
	let highlighted = null;

	function announce(message) {
		status.textContent = '';
		window.requestAnimationFrame(function () {
			status.textContent = message;
		});
	}

	panel.addEventListener('click', function (event) {
		const button = event.target.closest('button.a11ye-highlight');
		if (!button || !panel.contains(button) || !status) {
			return;
		}
		if (highlighted) {
			highlighted.classList.remove('a11ye-highlighted-element');
			highlighted = null;
		}
		let matches;
		try {
			matches = document.querySelectorAll(button.dataset.selector);
		} catch (error) {
			if (!(error instanceof DOMException) || error.name !== 'SyntaxError') {
				throw error;
			}
			announce('This selector is not supported by the browser. Review the finding details instead.');
			return;
		}
		if (matches.length !== 1 || panel.contains(matches[0]) || matches[0].getClientRects().length === 0) {
			announce('A unique visible location could not be found. The page or required state may have changed.');
			return;
		}
		highlighted = matches[0];
		highlighted.classList.add('a11ye-highlighted-element');
		highlighted.scrollIntoView({ block: 'center', behavior: 'instant' });
		announce('A possible location for finding ' + button.dataset.finding + ' is highlighted. Verify that it is the correct element.');
	});
}());
