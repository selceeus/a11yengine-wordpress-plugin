import type { Links, Payload } from './types';

type AdminData = Extract<Payload, { links: Links }>;

export function setupAdminNavigation(host: HTMLElement, initialData: Payload, render: (data: Payload) => void) {
    if (!('links' in initialData)) return;
    const links = initialData.links;
    const routes = new Map(Object.entries(links).map(([view, href]) => {
        const url = new URL(href, window.location.href);
        return [`${url.origin}${url.pathname}?page=${url.searchParams.get('page')}`, view];
    }));
    function screen(url: URL) {
        if (url.origin !== window.location.origin || url.hash) return undefined;
        return routes.get(`${url.origin}${url.pathname}?page=${url.searchParams.get('page')}`);
    }
    if (screen(new URL(window.location.href)) !== initialData.view) return;
    const shadow = host.shadowRoot;
    if (!shadow) return;
    const progress = document.createElement('progress');
    progress.setAttribute('aria-label', 'Loading accessibility screen');
    progress.hidden = true;
    const errorBox = document.createElement('div');
    errorBox.className = 'space-y-2';
    const errorText = document.createElement('p');
    errorText.setAttribute('role', 'alert');
    errorText.tabIndex = -1;
    const reload = document.createElement('a');
    reload.textContent = 'Open the requested screen with a full page load';
    reload.dataset.a11yeFullLoad = 'true';
    errorBox.append(errorText, reload);
    errorBox.hidden = true;
    shadow.prepend(progress, errorBox);
    let active: AbortController | null = null;
    let currentUrl = new URL(window.location.href);

    function updateMenu(url: URL) {
        for (const link of document.querySelectorAll<HTMLAnchorElement>('#adminmenu .toplevel_page_a11yengine .wp-submenu a')) {
            const selected = screen(new URL(link.href)) === screen(url);
            link.classList.toggle('current', selected);
            link.parentElement?.classList.toggle('current', selected);
            if (selected) link.setAttribute('aria-current', 'page');
            else link.removeAttribute('aria-current');
        }
    }
    updateMenu(currentUrl);

    async function navigate(url: URL, push: boolean) {
        const view = screen(url);
        if (!view) return;
        active?.abort();
        const controller = new AbortController();
        active = controller;
        progress.hidden = false;
        errorBox.hidden = true;
        errorText.textContent = '';
        host.setAttribute('aria-busy', 'true');
        const timeout = window.setTimeout(() => controller.abort(), 30000);
        try {
            const response = await fetch(url, { credentials: 'same-origin', cache: 'no-store', redirect: 'error', signal: controller.signal, headers: { Accept: 'text/html' } });
            if (!response.ok) throw new Error(`WordPress returned HTTP ${response.status}.`);
            if (!response.headers.get('content-type')?.includes('text/html')) throw new Error('WordPress did not return an accessibility screen.');
            const documentData = new DOMParser().parseFromString(await response.text(), 'text/html');
            const incoming = documentData.getElementById(`a11ye-${view}`);
            const encoded = documentData.getElementById(`a11ye-${view}-data`);
            if (incoming?.dataset.a11yeView !== view || !encoded || !documentData.title.trim()) {
                throw new Error('The requested screen is unavailable. Your session may have expired.');
            }
            const data: AdminData | null = JSON.parse(encoded.textContent || '');
            if (!data || data.view !== view || !('links' in data) || !data.links
                || Object.keys(links).some(key => data.links[key as keyof Links] !== links[key as keyof Links])) {
                throw new Error('WordPress returned invalid accessibility screen data.');
            }
            if (active !== controller) return;
            if (push) window.history.pushState(null, '', url);
            currentUrl = url;
            host.dataset.a11yeView = view;
            render(data);
            document.title = documentData.title;
            updateMenu(url);
            const heading = shadow?.querySelector('h1');
            heading?.setAttribute('tabindex', '-1');
            heading?.focus();
        } catch (error) {
            if (active !== controller) return;
            const detail = controller.signal.aborted ? 'The screen request timed out.' : error instanceof Error ? error.message : 'The screen request failed.';
            errorBox.hidden = false;
            errorText.textContent = `${detail} Your previous screen has been kept. Try the navigation again or open the requested screen below.`;
            reload.href = url.href;
            errorText.focus();
        } finally {
            window.clearTimeout(timeout);
            if (active === controller) {
                active = null;
                progress.hidden = true;
                host.removeAttribute('aria-busy');
            }
        }
    }

    document.addEventListener('click', event => {
        if (event.defaultPrevented || event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
        const link = event.composedPath().find((node): node is HTMLAnchorElement => node instanceof HTMLAnchorElement);
        if (!link || link.hasAttribute('download') || (link.target && link.target !== '_self') || link.dataset.a11yeFullLoad) return;
        if (link.getRootNode() !== shadow && !link.closest('#adminmenu .toplevel_page_a11yengine')) return;
        const url = new URL(link.href);
        if (!screen(url)) return;
        event.preventDefault();
        void navigate(url, url.href !== window.location.href);
    });
    shadow.addEventListener('submit', event => {
        const form = event.target;
        if (event.defaultPrevented || !(form instanceof HTMLFormElement) || form.method.toLowerCase() !== 'get' || (form.target && form.target !== '_self')) return;
        const url = new URL(form.action);
        url.search = new URLSearchParams(Array.from(new FormData(form), ([key, value]) => [key, String(value)])).toString();
        if (!screen(url)) return;
        event.preventDefault();
        void navigate(url, url.href !== window.location.href);
    });
    window.addEventListener('popstate', () => {
        const url = new URL(window.location.href);
        if (screen(url)) void navigate(url, false);
        else if (url.pathname !== currentUrl.pathname || url.search !== currentUrl.search) window.location.reload();
    });
}
