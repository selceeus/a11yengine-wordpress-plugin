import { useEffect, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Message } from '@/components/view-parts';
import { locate, type Location } from '@/lib/locate';
import type { PreviewData } from '@/types';

export function Preview({ data, host }: { data: PreviewData; host: HTMLElement }) {
    const heading = useRef<HTMLHeadingElement>(null);
    const target = useRef<Element | null>(null);
    const [status, setStatus] = useState('');
    const [sources, setSources] = useState<Record<number, Location>>({});
    const [collapsed, setCollapsed] = useState(false);
    const [position, setPosition] = useState<'bottom' | 'top'>('bottom');
    useEffect(() => {
        heading.current?.focus();
        function outsideFocus(event: FocusEvent) {
            if (event.target instanceof Element && event.target !== host && !host.contains(event.target)) {
                setCollapsed(true);
                setPosition(event.target.getBoundingClientRect().top > window.innerHeight / 2 ? 'top' : 'bottom');
            }
        }
        document.addEventListener('focusin', outsideFocus);
        return () => {
            target.current?.classList.remove('a11ye-highlighted-element');
            document.removeEventListener('focusin', outsideFocus);
        };
    }, [host]);
    function announce(message: string) {
        setStatus('');
        window.requestAnimationFrame(() => setStatus(message));
    }
    function highlight(selector: string, id: number) {
        target.current?.classList.remove('a11ye-highlighted-element');
        target.current = null;
        let matches: NodeListOf<Element>;
        try {
            matches = document.querySelectorAll(selector);
        } catch (error) {
            if (!(error instanceof DOMException) || error.name !== 'SyntaxError') throw error;
            announce('This selector is not supported by the browser. Review the finding details instead.');
            return;
        }
        const match = matches.length === 1 && !matches[0].closest('[data-a11ye-view]') ? matches[0] : null;
        const location = match && data.elements ? locate(match, data.elements) : null;
        const source = location ? `Source: ${location.text}.` : 'The source was not identified as a block, module or widget. It may be classic editor content, the theme, a header or footer, or a template.';
        if (match) setSources(current => ({ ...current, [id]: location ?? { text: source, url: null, action: '' } }));
        if (!match || match.getClientRects().length === 0) {
            announce(`A unique visible location could not be found. The page or required state may have changed.${match ? ` ${source}` : ''}`);
            return;
        }
        target.current = match;
        target.current.classList.add('a11ye-highlighted-element');
        target.current.scrollIntoView({ block: 'center', behavior: 'instant' });
        const rect = target.current.getBoundingClientRect();
        setPosition(rect.top > window.innerHeight / 2 ? 'top' : 'bottom');
        announce(`A possible location for finding ${id} is highlighted. Verify that it is the correct element. ${source}`);
    }
    const preview = data.preview;
    return <aside className="a11ye-content a11ye-preview space-y-4" aria-labelledby="a11ye-preview-heading" style={{ ...(position === 'top' ? { top: '1rem', bottom: 'auto' } : {}), maxHeight: '45vh' }}>
        <h2 id="a11ye-preview-heading" tabIndex={-1} ref={heading} className="text-lg font-semibold">Accessibility finding preview</h2>
        <div className="flex flex-wrap items-center gap-3"><a href={data.editorUrl}>Close preview and return to page editor</a><Button variant="outline" className="min-h-11" aria-expanded={!collapsed} aria-controls="a11ye-preview-details" onClick={() => setCollapsed(!collapsed)}>{collapsed ? 'Expand preview' : 'Collapse preview'}</Button></div>
        <div id="a11ye-preview-details" hidden={collapsed} className="space-y-4">
            {data.error && <Message error>{data.error}</Message>}
            {preview && (preview.scan === null ? <p>No completed scan findings are available for this issue.</p> : <>
                <p className="text-sm">Findings from scan {preview.scan.id}, completed {preview.scan.completed_at || 'at an unknown time'}. A matching selector is only a possible location; verify it against the current page.</p>
                {preview.scan.is_journey && <Message>These findings were recorded during a journey. The required page state may differ, so highlighting is unavailable.</Message>}
                {preview.truncated && <Message>Only the first 100 locations from this scan are shown.</Message>}
                {!preview.data.length && <p>No finding locations are available for this scan.</p>}
                <p id="a11ye-preview-status" role="status" className="text-sm">{status}</p>
                <ol className="list-inside list-decimal space-y-4">{preview.data.map(finding => <li key={finding.id} className="space-y-2 border-t pt-3">
                    <p className="text-sm">{finding.message || 'No additional finding details are available.'}</p>
                    {finding.element_identifier ? <><p className="text-sm">Selector: <code className="break-all">{finding.element_identifier}</code></p>{!preview.scan?.is_journey && <Button variant="outline" className="h-auto min-h-11 whitespace-normal" onClick={() => highlight(finding.element_identifier!, finding.id)}>Highlight possible location for finding {finding.id}</Button>}</> : <p>No element location is available for this finding.</p>}
                    {sources[finding.id] && <p className="text-sm">{sources[finding.id].url || sources[finding.id].action ? `Where to edit: ${sources[finding.id].text}` : sources[finding.id].text} {sources[finding.id].url && <a className="inline-block min-h-6" href={sources[finding.id].url!}>{sources[finding.id].action}<span className="sr-only"> for finding {finding.id}</span></a>}</p>}
                </li>)}</ol>
            </>)}
        </div>
    </aside>;
}
