import { Component, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import { flushSync } from 'react-dom';
import { setupAdminNavigation } from './admin-navigation';
import { StatusProvider } from '@/components/issue-status';
import style from './style.css?inline';
import type { Payload } from './types';
import { Overview } from './views/overview';
import { Page, Column, FrontendIssues, FrontendLauncher } from './views/page';
import { Preview } from './views/preview';
import { Settings } from './views/settings';
import { IssuesScreen } from './views/issues';
import { Clusters } from './views/clusters';
import { Priorities } from './views/priorities';
import { Content } from './views/content';
import { Scans } from './views/scans';

const views: Payload['view'][] = ['overview', 'settings', 'scans', 'issues', 'clusters', 'priorities', 'content', 'page', 'column', 'preview', 'frontend-issues', 'frontend-launcher'];

class ViewBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
    state = { failed: false };
    static getDerivedStateFromError() { return { failed: true }; }
    componentDidCatch(error: Error) { console.error('A11yEngine view failed:', error); }
    render() {
        return this.state.failed ? <p role="alert">The accessibility view could not be displayed. Reload the page and try again.</p> : this.props.children;
    }
}

function View({ data, host }: { data: Payload; host: HTMLElement }) {
    switch (data.view) {
        case 'overview': return <Overview data={data} />;
        case 'settings': return <Settings data={data} />;
        case 'scans': return <Scans data={data} />;
        case 'issues': return <IssuesScreen data={data} />;
        case 'clusters': return <Clusters data={data} />;
        case 'priorities': return <Priorities data={data} />;
        case 'content': return <Content data={data} />;
        case 'page': return <Page data={data} />;
        case 'column': return <Column data={data} />;
        case 'preview': return <Preview data={data} host={host} />;
        case 'frontend-issues': return <FrontendIssues data={data} />;
        case 'frontend-launcher': return <FrontendLauncher data={data} />;
    }
}

for (const host of document.querySelectorAll<HTMLElement>('[data-a11ye-view]')) {
    try {
        const encoded = document.getElementById(`${host.id}-data`);
        if (!encoded) throw new Error('Missing accessibility view data.');
        const data: Payload = JSON.parse(encoded.textContent || '');
        if (!data || !views.includes(data.view) || data.view !== host.dataset.a11yeView) throw new Error('Invalid accessibility view type.');
        const shadow = host.attachShadow({ mode: 'open', delegatesFocus: true });
        const sheet = document.createElement('style');
        sheet.textContent = style;
        const container = document.createElement('div');
        shadow.append(sheet, container);
        const root = createRoot(container);
        let revision = 0;
        const view = (payload: Payload) => <ViewBoundary key={revision}><StatusProvider action={payload.statusAction}><View data={payload} host={host} /></StatusProvider></ViewBoundary>;
        root.render(view(data));
        setupAdminNavigation(host, data, payload => {
            revision++;
            flushSync(() => root.render(view(payload)));
        });
    } catch (error) {
        console.error('A11yEngine initialization failed:', error);
        const message = document.createElement('p');
        message.setAttribute('role', 'alert');
        message.textContent = 'The accessibility view could not be loaded. Reload the page and try again.';
        (host.shadowRoot || host).append(message);
    }
}

if (window.location.hash === '#a11yengine-page') {
    const box = document.getElementById('a11yengine-page');
    box?.setAttribute('tabindex', '-1');
    box?.focus();
}
