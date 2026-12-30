/* Selects the block or Elementor element named in the URL once the editor is ready. */
(function () {
	'use strict';

	var params = new URLSearchParams(window.location.search);
	var path = params.get('a11ye_block');
	var element = params.get('a11ye_element');

	function whenReady(attempt) {
		var tries = 0;
		var timer = window.setInterval(function () {
			tries += 1;
			if (attempt() || tries >= 60) {
				window.clearInterval(timer);
			}
		}, 250);
	}

	if (path && /^\d+(\.\d+)*$/.test(path) && window.wp && window.wp.data) {
		whenReady(function () {
			var editor = window.wp.data.select('core/block-editor');
			var blocks = editor ? editor.getBlocks() : [];
			if (!blocks.length) {
				return false;
			}
			var block = null;
			var indexes = path.split('.');
			for (var i = 0; i < indexes.length; i += 1) {
				block = blocks[Number(indexes[i])];
				if (!block) {
					break;
				}
				blocks = editor.getBlocks(block.clientId);
			}
			if (block) {
				window.wp.data.dispatch('core/block-editor').selectBlock(block.clientId);
			} else {
				window.wp.data.dispatch('core/notices').createNotice('warning', 'The block for this accessibility finding could not be located. The content may have changed since the preview.');
			}
			return true;
		});
	}

	if (element && /^[a-z0-9]+$/i.test(element)) {
		whenReady(function () {
			var container = window.elementor && window.elementor.getContainer && window.elementor.getContainer(element);
			if (!container || !window.$e) {
				return false;
			}
			window.$e.run('document/elements/select', { container: container });
			return true;
		});
	}
}());
