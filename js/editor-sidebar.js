(function () {
    'use strict';

    var storage = document.getElementById('a11ye-sidebar-storage');
    var host = storage && storage.querySelector('[data-a11ye-view="page"]');
    var encoded = host && document.getElementById(host.id + '-data');
    if (!storage || !host || !encoded) return;

    var wp = window.wp;
    var Sidebar = wp && ((wp.editor && wp.editor.PluginSidebar) || (wp.editPost && wp.editPost.PluginSidebar));
    if (!Sidebar || !wp.plugins || !wp.element || !wp.data || !wp.domReady) {
        storage.hidden = false;
        console.error('A11yEngine could not initialize the WordPress editor sidebar.');
        return;
    }

    var data;
    try {
        data = JSON.parse(encoded.textContent);
    } catch (error) {
        storage.hidden = false;
        console.error('A11yEngine editor sidebar data is invalid:', error);
        return;
    }

    var el = wp.element.createElement;
    var useEffect = wp.element.useEffect;
    var useRef = wp.element.useRef;
    var useState = wp.element.useState;

    function openFromLink() {
        if (window.location.hash === '#a11yengine-page') {
            wp.data.dispatch('core/edit-post').openGeneralSidebar('a11yengine/page');
        }
    }

    function Panel() {
        var container = useRef(null);
        useEffect(function () {
            var node = container.current;
            node.appendChild(host);
            if (window.location.hash === '#a11yengine-page') {
                window.requestAnimationFrame(function () {
                    var heading = host.shadowRoot && host.shadowRoot.querySelector('[data-a11ye-page-heading]');
                    if (heading) heading.focus();
                });
            }
            return function () { storage.appendChild(host); };
        }, []);

        return el('div', {
            ref: container,
            onKeyDown: function (event) {
                if (event.key !== 'Escape' || event.defaultPrevented) return;
                event.preventDefault();
                event.stopPropagation();
                var icon = document.querySelector('[data-a11ye-sidebar-icon]');
                var trigger = icon && icon.closest('button');
                wp.data.dispatch('core/edit-post').closeGeneralSidebar();
                if (trigger) window.requestAnimationFrame(function () { trigger.focus(); });
            }
        });
    }

    function Plugin() {
        var initialTotal = data.result && data.result.data ? data.result.data.meta.total : null;
        var state = useState(initialTotal);
        var total = state[0];
        var setTotal = state[1];
        useEffect(function () {
            function update(event) { setTotal(event.detail); }
            host.addEventListener('a11ye:page-total', update);
            return function () { host.removeEventListener('a11ye:page-total', update); };
        }, []);
        var label = total === null ? 'A11yEngine' : 'A11yEngine: ' + total + ' active ' + (total === 1 ? 'issue' : 'issues');
        var icon = el('span', { 'data-a11ye-sidebar-icon': '', 'aria-hidden': 'true', style: { display: 'inline-flex', alignItems: 'center', gap: '3px' } },
            el('img', { src: data.logoUrl, alt: '', width: 20, height: 20 }),
            total !== null && el('span', { style: { background: '#b91c1c', borderRadius: '999px', color: '#fff', fontSize: '10px', lineHeight: '16px', minWidth: '16px', padding: '0 3px', textAlign: 'center' } }, total)
        );
        return el(Sidebar, { name: 'page', title: label, icon: icon }, el(Panel));
    }

    wp.plugins.registerPlugin('a11yengine', { render: Plugin });
    wp.domReady(openFromLink);
    window.addEventListener('hashchange', openFromLink);
}());
