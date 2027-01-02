import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Button } from '@/components/ui/button';
import { Message, formatDate } from '@/components/view-parts';
import { locate, type Location } from '@/lib/locate';
import { Rescan } from '@/views/page';
import type { PreviewData } from '@/types';

type Finding = NonNullable<PreviewData['preview']>['data'][number];
type Matches = { kind: 'matches'; elements: Element[] } | { kind: 'missing' | 'invalid' | 'journey'; elements: [] };
type Selection = { finding: Finding; matches: Matches };
type Marker = { index: number; top: number; left: number; width: number; height: number };

function findMatches(finding: Finding, host: HTMLElement, isJourney: boolean): Matches {
    if (isJourney) return { kind: 'journey', elements: [] };
    if (!finding.element_identifier) return { kind: 'missing', elements: [] };
    try {
        return {
            kind: 'matches',
            elements: Array.from(document.querySelectorAll(finding.element_identifier)).filter(element =>
                element !== host && !element.contains(host) && !element.closest('[data-a11ye-view]')
                && element.getClientRects().length > 0 && getComputedStyle(element).visibility === 'visible'
            ),
        };
    } catch (error) {
        if (!(error instanceof DOMException) || error.name !== 'SyntaxError') throw error;
        return { kind: 'invalid', elements: [] };
    }
}

function matchDescription(matches: Matches): string {
    if (matches.kind === 'journey') return 'Journey finding · cannot be highlighted';
    if (matches.kind === 'missing') return 'No element location available';
    if (matches.kind === 'invalid') return 'Selector not supported';
    if (!matches.elements.length) return 'No visible element matches';
    return matches.elements.length === 1 ? 'One visible element matches' : `${matches.elements.length} possible visible matches`;
}

export function Preview({ data, host }: { data: PreviewData; host: HTMLElement }) {
    const heading = useRef<HTMLHeadingElement>(null);
    const toggle = useRef<HTMLButtonElement>(null);
    const target = useRef<Element | null>(null);
    const [status, setStatus] = useState('');
    const [selection, setSelection] = useState<Selection | null>(null);
    const [chosen, setChosen] = useState<number | null>(null);
    const [source, setSource] = useState<Location | null>(null);
    const [markers, setMarkers] = useState<Marker[]>([]);
    const [collapsed, setCollapsed] = useState(false);
    const [position, setPosition] = useState<'bottom' | 'top'>('bottom');
    const preview = data.preview;
    const matchesById = useMemo(() => new Map((preview?.data ?? []).map(finding => [
        finding.id, findMatches(finding, host, !!preview?.scan?.is_journey),
    ])), [preview, host]);
    const keepPreview = useCallback(() => {}, []);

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

    function clearHighlight() {
        target.current?.classList.remove('a11ye-highlighted-element');
        target.current = null;
        setChosen(null);
        setSource(null);
    }

    function highlight(finding: Finding, element: Element, index: number) {
        clearHighlight();
        target.current = element;
        element.classList.add('a11ye-highlighted-element');
        element.scrollIntoView({ block: 'center', behavior: 'instant' });
        setPosition(element.getBoundingClientRect().top > window.innerHeight / 2 ? 'top' : 'bottom');
        setChosen(index);
        setSource(data.elements ? locate(element, data.elements) : null);
        announce(`A possible location for finding ${finding.id} is highlighted. Verify that it is the correct element before editing.`);
    }

    function selectFinding(finding: Finding) {
        clearHighlight();
        setMarkers([]);
        const matches = findMatches(finding, host, !!preview?.scan?.is_journey);
        setSelection({ finding, matches });
        if (matches.kind === 'matches' && matches.elements.length === 1) {
            highlight(finding, matches.elements[0], 0);
        } else {
            announce(matchDescription(matches));
        }
    }

    function chooseMatch(index: number) {
        if (!selection || selection.matches.kind !== 'matches') return;
        const current = findMatches(selection.finding, host, !!preview?.scan?.is_journey);
        if (current.kind !== 'matches' || current.elements.length !== selection.matches.elements.length
            || current.elements.some((element, position) => element !== selection.matches.elements[position])) {
            clearHighlight();
            setMarkers([]);
            setSelection({ finding: selection.finding, matches: current });
            announce('The matching elements changed. Review the matches and choose again.');
            return;
        }
        highlight(selection.finding, current.elements[index], index);
    }

    useEffect(() => {
        if (!selection || selection.matches.kind !== 'matches' || !selection.matches.elements.length) {
            setMarkers([]);
            return;
        }
        let frame = 0;
        const { finding, matches } = selection;
        const elements = matches.elements.slice(0, 100);
        function update() {
            cancelAnimationFrame(frame);
            frame = requestAnimationFrame(() => {
                const current = findMatches(finding, host, !!preview?.scan?.is_journey);
                if (current.kind !== 'matches' || current.elements.length !== matches.elements.length
                    || current.elements.some((element, index) => element !== matches.elements[index])) {
                    target.current?.classList.remove('a11ye-highlighted-element');
                    target.current = null;
                    setChosen(null);
                    setSource(null);
                    setMarkers([]);
                    setSelection({ finding, matches: current });
                    announce('The matching elements changed. Review the matches and choose again.');
                    return;
                }
                setMarkers(elements.flatMap((element, index) => {
                    const rect = element.getBoundingClientRect();
                    if (!rect.width || !rect.height || rect.bottom < 0 || rect.top > window.innerHeight || rect.right < 0 || rect.left > window.innerWidth) return [];
                    return [{ index, top: rect.top, left: rect.left, width: rect.width, height: rect.height }];
                }));
            });
        }
        const mutations = new MutationObserver(update);
        mutations.observe(document.documentElement, { attributes: true, childList: true, subtree: true });
        const sizes = new ResizeObserver(update);
        elements.forEach(element => sizes.observe(element));
        update();
        document.addEventListener('scroll', update, true);
        window.addEventListener('resize', update);
        return () => {
            cancelAnimationFrame(frame);
            mutations.disconnect();
            sizes.disconnect();
            document.removeEventListener('scroll', update, true);
            window.removeEventListener('resize', update);
        };
    }, [selection, host, preview]);

    return <><aside
        className="a11ye-content a11ye-preview"
        aria-labelledby="a11ye-preview-heading"
        style={position === 'top' ? { top: '1rem', bottom: 'auto' } : undefined}
        onKeyDown={event => {
            if (event.key === 'Escape' && !collapsed) {
                event.preventDefault();
                setCollapsed(true);
                toggle.current?.focus();
            }
        }}
    >
        <div className="a11ye-preview-heading">
            <h2 id="a11ye-preview-heading" tabIndex={-1} ref={heading}>Finding locations</h2>
            <Button ref={toggle} variant="outline" className="min-h-11" aria-expanded={!collapsed} aria-controls="a11ye-preview-details" onClick={() => setCollapsed(!collapsed)}>{collapsed ? 'Expand' : 'Collapse'}</Button>
        </div>
        <div id="a11ye-preview-details" hidden={collapsed} className="a11ye-preview-details">
            {data.issueId && <h3>Issue {data.issueId}</h3>}
            <p className="a11ye-preview-meta">Issue severity, WCAG, status and description are unavailable in this preview.</p>
            {data.error && <><Message error>{data.error}</Message><a href={window.location.href}>Try again</a></>}
            {preview && (preview.scan === null ? <Message>No completed scan findings are available for this issue. This does not establish that the page is accessible or fully scanned.</Message> : <>
                <p className="a11ye-preview-meta">From scan {preview.scan.id}, completed {formatDate(preview.scan.completed_at)}. Selectors can become stale, and a matching element is not guaranteed to be the original one.</p>
                {preview.truncated && <Message>Only the first 100 locations from this scan are shown.</Message>}
                {!preview.data.length ? <Message>No findings are recorded for this issue. This does not show the page is accessible or fully scanned.</Message> : <>
                    <p className="a11ye-preview-meta">{preview.data.length} {preview.data.length === 1 ? 'finding' : 'findings'}{preview.truncated ? ' shown' : ''}. Matches are checked again when selected.</p>
                    <ol className="a11ye-preview-findings">
                        {preview.data.map((finding, index) => {
                            const matches = selection?.finding.id === finding.id ? selection.matches : matchesById.get(finding.id);
                            return <li key={finding.id}><button type="button" className="a11ye-preview-finding" aria-pressed={selection?.finding.id === finding.id} onClick={() => selectFinding(finding)}>
                                <strong>{index + 1}. {finding.message || `Finding ${finding.id}`}</strong>
                                {matches && <span>{matchDescription(matches)}</span>}
                            </button></li>;
                        })}
                    </ol>
                    <p role="status" className="a11ye-preview-status">{status}</p>
                    {selection && <div className="a11ye-preview-selection">
                        {selection.matches.kind === 'matches' && selection.matches.elements.length > 1 && <>
                            <h3>{chosen === null ? 'Several elements match' : `Match ${chosen + 1} of ${selection.matches.elements.length} highlighted`}</h3>
                            <p>{chosen === null ? 'Choose a match to highlight it. Nothing is selected for you.' : 'You chose this match. Confirm it on the page before editing.'}</p>
                            <div className="a11ye-preview-match-buttons">{selection.matches.elements.slice(0, 100).map((_, index) => <Button key={index} variant="outline" className="min-h-11" aria-pressed={chosen === index} onClick={() => chooseMatch(index)}>Match {index + 1}</Button>)}</div>
                            {selection.matches.elements.length > 100 && <p>Only the first 100 matches can be selected here.</p>}
                        </>}
                        {selection.matches.kind === 'matches' && selection.matches.elements.length === 0 && <><h3>No visible element matches</h3><p>The page may have changed since the scan. This does not mean the issue is fixed.</p></>}
                        {selection.matches.kind === 'journey' && <><h3>Cannot be highlighted</h3><p>The required journey state may differ from this page. Use the technical details.</p></>}
                        {selection.matches.kind === 'missing' && <p>No element location is available for this finding.</p>}
                        {selection.matches.kind === 'invalid' && <p>This selector is not supported by the browser. Review the technical details instead.</p>}
                        {chosen !== null && <>
                            {selection.matches.kind === 'matches' && selection.matches.elements.length === 1 && <><h3>Highlighted: finding {selection.finding.id}</h3><p>A possible match is highlighted. Check it is the right element before editing.</p></>}
                            {source ? <><p className="a11ye-preview-meta">Possible source: {source.text}.</p>{source.url && <Button asChild className="min-h-11"><a href={source.url}>{source.action}<span className="sr-only"> for finding {selection.finding.id}</span></a></Button>}</> : <p className="a11ye-preview-meta">The source could not be identified as a block, module or widget. It may be classic content, a theme or a template.</p>}
                            {source?.url && <p className="a11ye-preview-meta">Opens the editor. Nothing is changed.</p>}
                        </>}
                        {chosen === null && <p className="a11ye-preview-meta">No editor link is available until one element is selected.</p>}
                        <details><summary>Technical details</summary><p>{selection.finding.message || 'No additional finding details are available.'}</p><p>Selector: <code>{selection.finding.element_identifier || 'Not available'}</code></p></details>
                    </div>}
                </>}
            </>)}
            <div className="a11ye-preview-footer">
                {data.rescan ? <Rescan rescan={data.rescan} postId={data.postId} onResult={keepPreview} completionMessage="The scan completed. Reopen this preview to load the latest findings. Coverage is unknown; not detected does not confirm a fix." /> : <p>Rescanning this page requires permission to edit it and to edit others' posts.</p>}
                <a href={data.editorUrl}>Close preview and return to page editor</a>
            </div>
        </div>
    </aside>
    {!collapsed && selection && host.shadowRoot && createPortal(<div aria-hidden="true">
        {markers.map(marker => <div key={marker.index} className="a11ye-preview-marker" data-selected={chosen === marker.index} style={{ top: marker.top, left: marker.left, width: marker.width, height: marker.height }}>
            <span style={marker.top < 28 ? { top: '100%' } : undefined}>{selection.matches.kind === 'matches' && selection.matches.elements.length === 1 ? `Possible match · finding ${selection.finding.id}` : `${chosen === marker.index ? '✓ ' : ''}${marker.index + 1}`}</span>
        </div>)}
    </div>, host.shadowRoot)}
    </>;
}
