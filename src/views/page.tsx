import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { IssueStatus, StatusHistoryNotice, useCurrentIssueStatus } from '@/components/issue-status';
import { ClusterList, ContentList, Insight, PriorityList } from '@/components/insights';
import { IssueLinks, Message, MismatchWarning, ResultStatus, formatDate, label } from '@/components/view-parts';
import type { PageData, ColumnData, FrontendIssuesData, FrontendLauncherData, ListedIssue } from '@/types';
import { WebMcpTools } from '@/components/webmcp-tools';

type ScanPhase = 'idle' | 'pending' | 'running' | 'completed' | 'failed' | 'stalled';
type ScanUpdate = {
    scanId: number;
    status: 'pending' | 'running' | 'completed' | 'failed';
    stalled: boolean;
    result: PageData['result'];
    freshness: PageData['freshness'];
    refreshError: string | null;
};

export function Rescan({ rescan, postId, onResult, completionMessage }: {
    rescan: NonNullable<PageData['rescan']>;
    postId: number;
    onResult: (result: NonNullable<PageData['result']>, freshness: PageData['freshness']) => void;
    completionMessage?: string;
}) {
    const [scanId, setScanId] = useState<number | null>(null);
    const [phase, setPhase] = useState<ScanPhase>('idle');
    const [busy, setBusy] = useState(false);
    const [paused, setPaused] = useState(false);
    const [message, setMessage] = useState('');
    const [problem, setProblem] = useState(false);
    const [hadProblem, setHadProblem] = useState(false);
    const tracking = phase === 'pending' || phase === 'running';

    useEffect(() => {
        if (!scanId || !tracking || paused || problem) return;
        let cancelled = false;
        let inFlight = false;
        let controller: AbortController | null = null;
        let timer: ReturnType<typeof setTimeout>;

        async function check() {
            if (cancelled || document.hidden || inFlight) return;
            inFlight = true;
            controller = new AbortController();
            let retry = true;
            try {
                const body = new FormData();
                body.set('action', 'a11yengine_page_scan_status');
                body.set('post_id', String(postId));
                body.set('scan_id', String(scanId));
                body.set('_wpnonce', rescan.nonce);
                const response = await fetch(rescan.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', headers: { Accept: 'application/json' }, signal: controller.signal });
                const reply: { success?: boolean; data?: Partial<ScanUpdate> & { message?: string } } = await response.json();
                if (!response.ok || reply.success !== true) throw new Error(reply.data?.message || 'The scan status could not be checked.');
                const update = reply.data;
                if (!update || update.scanId !== scanId || !['pending', 'running', 'completed', 'failed'].includes(update.status ?? '') || typeof update.stalled !== 'boolean') throw new Error('The scan status response was invalid.');
                if (update.stalled) {
                    retry = false;
                    setPhase('stalled');
                    setHadProblem(true);
                    setMessage(`Scan ${scanId} appears stalled. Check its status again or start a new scan.`);
                } else if (update.status === 'failed') {
                    retry = false;
                    setPhase('failed');
                    setMessage(`Scan ${scanId} failed. Existing results have not changed. You can try another scan.`);
                } else if (update.status === 'completed') {
                    retry = false;
                    setPhase('completed');
                    if (update.refreshError || !update.result?.data) {
                        setProblem(true);
                        setHadProblem(true);
                        setMessage(`Scan ${scanId} completed, but results could not be refreshed. Existing results remain visible. ${update.refreshError || 'The response was invalid.'}`);
                    } else {
                        onResult(update.result, update.freshness ?? null);
                        setMessage(completionMessage ?? `Scan ${scanId} completed and the latest issues were refreshed. Coverage is unknown; not detected does not confirm a fix.`);
                    }
                } else {
                    setPhase(update.status === 'running' ? 'running' : 'pending');
                    setMessage(`Scan ${scanId} is ${update.status === 'running' ? 'running' : 'queued'}. Existing results remain visible.`);
                }
            } catch (error) {
                if (!controller.signal.aborted && !cancelled) {
                    retry = false;
                    setProblem(true);
                    setHadProblem(true);
                    setMessage(error instanceof Error ? `Scan status could not be confirmed. ${error.message}` : 'Scan status could not be confirmed. Try checking again.');
                }
            } finally {
                inFlight = false;
                if (!cancelled && retry && !document.hidden) timer = setTimeout(check, 15000);
            }
        }

        function visibilityChanged() {
            clearTimeout(timer);
            if (document.hidden) controller?.abort();
            else if (!inFlight) void check();
        }
        document.addEventListener('visibilitychange', visibilityChanged);
        void check();
        return () => {
            cancelled = true;
            clearTimeout(timer);
            controller?.abort();
            document.removeEventListener('visibilitychange', visibilityChanged);
        };
    }, [scanId, tracking, paused, problem, postId, rescan.ajaxUrl, rescan.nonce, onResult, completionMessage]);

    async function request() {
        if (busy || tracking) return;
        setBusy(true);
        setScanId(null);
        setPhase('idle');
        setProblem(false);
        setHadProblem(false);
        setMessage('Requesting scan...');
        let rejection = '';
        try {
            const body = new FormData();
            body.set('action', 'a11yengine_page_scan');
            body.set('post_id', String(postId));
            body.set('_wpnonce', rescan.nonce);
            const response = await fetch(rescan.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', headers: { Accept: 'application/json' } });
            const result: { success?: boolean; data?: { message?: string; scanId?: number; status?: string } } | null = await response.json();
            if (!response.ok || result?.success !== true) {
                rejection = result?.data?.message || 'The scan request was rejected.';
                throw new Error(rejection);
            }
            if (!Number.isSafeInteger(result.data?.scanId) || !result.data?.scanId || !['pending', 'running'].includes(result.data.status ?? '')) throw new Error('The scan request returned an invalid response.');
            setScanId(result.data.scanId);
            setPhase(result.data.status === 'running' ? 'running' : 'pending');
            setPaused(false);
            setMessage(result.data.message || `Scan ${result.data.scanId} queued.`);
        } catch {
            setProblem(true);
            setMessage(`${rejection ? `${rejection} ` : 'The scan request could not be confirmed. '}It may have been queued; check recent scans before trying again.`);
        } finally {
            setBusy(false);
        }
    }
    function retry() {
        if (!scanId || (!problem && phase !== 'stalled')) return;
        setMessage(`Checking scan ${scanId} again...`);
        setProblem(false);
        setPaused(false);
        setPhase('pending');
    }
    return <div className="space-y-2">
        <p className="text-sm">Scans check the published page, not unsaved changes.</p>
        <div className="flex flex-wrap gap-2">
            <Button type="button" variant="outline" className="min-h-11" aria-disabled={busy || tracking} onClick={request}>Rescan this page</Button>
            {scanId !== null && <Button type="button" variant="outline" className="min-h-11" aria-disabled={!tracking || problem} onClick={() => {
                if (!tracking || problem) return;
                setPaused(!paused);
                setMessage(!paused ? 'Automatic scan updates paused.' : `Automatic updates resumed for scan ${scanId}.`);
            }}>{!tracking || problem ? 'Automatic updates stopped' : paused ? 'Resume automatic updates' : 'Pause automatic updates'}</Button>}
            {(hadProblem || phase === 'stalled') && <Button type="button" variant="outline" className="min-h-11" aria-disabled={!problem && phase !== 'stalled'} onClick={retry}>Check scan status again</Button>}
        </div>
        <p role="status" className={problem ? 'text-sm text-destructive' : 'text-sm'}>{message}</p>
    </div>;
}

function LatestPageScan({ issues }: { issues: ListedIssue[] }) {
    if (issues.every(issue => issue.last_check === undefined)) return null;
    const checks = issues.flatMap(issue => issue.last_check ? [issue.last_check] : []);
    const detected = checks.filter(check => check.detected).length;
    const unchecked = issues.length - checks.length;
    return <p className="font-medium">{checks.length
        ? `Latest page scan: ${detected} still detected, ${checks.length - detected} not detected${unchecked ? `, ${unchecked} not checked` : ''}.`
        : 'Latest page scan: none has checked these issues yet.'}</p>;
}

function EditorIssue({ issue, expanded, onToggle, historyId, classic }: {
    issue: ListedIssue;
    expanded: boolean;
    onToggle: () => void;
    historyId: string;
    classic: boolean;
}) {
    const id = useId();
    const status = useCurrentIssueStatus(issue);
    const severity = issue.severity.toLowerCase();
    return <li className="a11ye-editor-issue">
        <button type="button" className="a11ye-editor-issue-toggle" aria-expanded={expanded} aria-controls={id} onClick={onToggle}>
            <span className="a11ye-editor-pills"><span className={`a11ye-editor-severity ${['critical', 'high', 'medium', 'low'].includes(severity) ? `a11ye-editor-severity-${severity}` : ''}`}>{label(issue.severity)}</span><span className="a11ye-editor-status">{label(status)}</span></span>
            <strong>{issue.rule_key}</strong>
        </button>
        <div id={id} hidden={!expanded} className="a11ye-editor-issue-details">
            <p>{issue.description || 'No description available.'}</p>
            <p className="a11ye-editor-muted">WCAG {issue.wcag_criteria || 'not available'}</p>
            {issue.last_check && <p className="a11ye-editor-muted">{issue.last_check.detected ? 'Still detected' : 'Not detected'} in scan {issue.last_check.scan_id}</p>}
            {classic && <p className="a11ye-editor-muted">Classic editor content cannot be located to an element. Use Preview locations, then edit here.</p>}
            <IssueLinks issue={issue} />
            <div><p>Status</p><IssueStatus issue={issue} historyDescriptionId={historyId} /></div>
            <details><summary>Issue details</summary><p>Issue {issue.id}</p><p>Page: {issue.page_url}</p><p>First detected: {formatDate(issue.first_detected_at ?? null)}</p></details>
        </div>
    </li>;
}

export function Page({ data: initialData, host }: { data: PageData; host: HTMLElement }) {
    const [data, setData] = useState(initialData);
    const [severity, setSeverity] = useState('all');
    const [expanded, setExpanded] = useState<number | null>(initialData.result?.data?.data[0]?.id ?? null);
    const historyId = `a11ye-editor-status-${useId().replace(/:/g, '')}`;
    const updateResults = useCallback((result: NonNullable<PageData['result']>, freshness: PageData['freshness']) => {
        setData(previous => ({ ...previous, result, freshness, counts: null }));
    }, []);
    const list = data.result?.data;
    const { freshness } = data;
    const counts = data.counts?.data?.data[0]?.counts;
    const severities = ['critical', 'high', 'medium', 'low'] as const;
    const visible = list?.data.filter(issue => severity === 'all' || issue.severity.toLowerCase() === severity) ?? [];
    useEffect(() => {
        host.dispatchEvent(new CustomEvent('a11ye:page-total', { detail: list?.meta.total ?? null }));
    }, [host, list?.meta.total]);

    return <div className="a11ye-content a11ye-editor">
        {data.webmcp && <WebMcpTools data={data} />}
        <h3 data-a11ye-page-heading tabIndex={-1} className="a11ye-editor-heading">Page accessibility</h3>
        {!data.published ? <p>Issues are matched to a published URL. Publish this page and scan it to see them here.</p> : !data.result ? <p>Connect a11yengine and select a property to see issues for this page.</p> : <>
            <ResultStatus result={data.result} showMetadata={false} />
            <MismatchWarning mismatch={data.urlMismatch} />
            {freshness?.active && <Message>A scan covering this page was queued or running when this page loaded. These results are from before it.</Message>}
            {freshness?.edited && <Message>Edited since the last scan; results may be outdated.</Message>}
            {freshness && <p className="a11ye-editor-muted">{freshness.lastScanAt ? `Last completed scan of this site or page: ${formatDate(freshness.lastScanAt)}.` : 'No completed scan of this site or page appears in recent history.'}</p>}
            {list && (list.data.length ? <>
                <h4 className="a11ye-editor-total">{list.meta.total} active {list.meta.total === 1 ? 'issue' : 'issues'}</h4>
                <div className="a11ye-editor-filters" role="group" aria-label="Filter visible issues by severity">
                    <Button type="button" variant={severity === 'all' ? 'default' : 'outline'} className="min-h-11" aria-pressed={severity === 'all'} onClick={() => setSeverity('all')}>All {list.meta.total}</Button>
                    {severities.map(value => <Button key={value} type="button" variant={severity === value ? 'default' : 'outline'} className="min-h-11" aria-pressed={severity === value} onClick={() => setSeverity(value)}>{label(value)} {counts?.[value] ?? '—'}</Button>)}
                </div>
                {data.counts && <ResultStatus result={data.counts} showMetadata={false} />}
                {counts && counts.total !== list.meta.total && <p className="a11ye-editor-muted">Severity totals and the issue list were fetched separately and do not currently agree.</p>}
                {!counts && <p className="a11ye-editor-muted">Severity totals are unavailable. Reload the page to request them again.</p>}
                <p className="a11ye-editor-muted">Matched to this page's published URL. Scan coverage is unknown.</p>
                {list.meta.total > list.data.length && <p className="a11ye-editor-muted">Showing the first {list.data.length} of {list.meta.total} issues. Filters apply only to those shown.</p>}
                <LatestPageScan issues={list.data} />
                {list.data.some(issue => issue.last_check !== undefined) && <p className="a11ye-editor-muted">"Not detected" may mean that scan used different checks. Verify the fix before closing an issue.</p>}
                <StatusHistoryNotice id={historyId} />
                {visible.length ? <ul role="list" className="a11ye-editor-issues">{visible.map(issue => <EditorIssue key={issue.id} issue={issue} expanded={expanded === issue.id} onToggle={() => setExpanded(expanded === issue.id ? null : issue.id)} historyId={historyId} classic={data.editor === 'classic'} />)}</ul> : <p>No shown issues match this severity.</p>}
            </> : <Message>No active issues matched this URL; coverage unknown.</Message>)}
            {data.allUrl && <p><a href={data.allUrl}>View all issues for this page</a></p>}
            {(data.priorities || data.clusters || data.content) && <details className="a11ye-editor-insights"><summary>Related AI suggestions</summary>
                {data.priorities && <Insight title="Priorities for this page" level={4} result={data.priorities} empty="The latest report lists no priorities for this page.">{items => <PriorityList items={items} />}</Insight>}
                {data.clusters && <Insight title="Issue clusters on this page" level={4} result={data.clusters} empty="The latest report lists no clusters for this page.">{items => <ClusterList items={items} />}</Insight>}
                {data.content && <Insight title="Content suggestions for this page" level={4} result={data.content} empty="The latest report has no content suggestions for this page.">{items => <ContentList items={items} />}</Insight>}
            </details>}
            <div className="a11ye-editor-rescan">{data.rescan ? <Rescan rescan={data.rescan} postId={data.postId} onResult={updateResults} /> : <p>Rescanning this page requires permission to edit it and to edit others' posts.</p>}</div>
        </>}
    </div>;
}

export function Column({ data }: { data: ColumnData }) {
    return <div className="a11ye-content a11ye-column space-y-2">
        {data.total !== null && data.total > 0 && <Badge variant="secondary">{data.total} active</Badge>}
        <p>{data.message}</p>
        {data.editorUrl && <a href={data.editorUrl}>View accessibility details for this page</a>}
    </div>;
}

export function FrontendIssues({ data, onPageChange, overlay = false }: { data: Omit<FrontendIssuesData, 'view'>; onPageChange?: (page: number) => void; overlay?: boolean }) {
    const heading = useRef<HTMLHeadingElement>(null);
    useEffect(() => { if (!overlay) heading.current?.focus(); }, [overlay]);
    const list = data.issues.data;
    const counts = data.counts.data?.data[0]?.counts;
    return <div className={overlay ? 'a11ye-content space-y-4' : 'a11ye-content mx-auto my-4 max-w-3xl space-y-4 border-2 border-foreground bg-background p-4'}>
        {!overlay && <h2 ref={heading} tabIndex={-1} className="text-xl font-semibold">Accessibility issues for this page</h2>}
        <p>Active issues matched to this page's published URL. Scan coverage is unknown.</p>
        {!overlay && <p><a href={data.closeUrl}>Close page issues</a>{data.editorUrl && <> | <a href={data.editorUrl}>Open page accessibility editor</a></>}</p>}
        {overlay && data.editorUrl && <p><a href={data.editorUrl}>Open page accessibility editor</a></p>}
        <ResultStatus result={data.counts} showMetadata={false} />
        {counts && <p>{counts.total} active {counts.total === 1 ? 'issue' : 'issues'}: {counts.critical} critical, {counts.high} high, {counts.medium} medium, {counts.low} low.</p>}
        <ResultStatus result={data.issues} showMetadata={false} />
        {list && (list.data.length ? <>
            <p>Page {list.meta.page} of {list.meta.last_page}; {list.meta.total} active {list.meta.total === 1 ? 'issue' : 'issues'}.</p>
            <ul className="list-inside list-disc space-y-4">{list.data.map(issue => <li key={issue.id} className="border-t pt-3">
                <p className="font-semibold">{issue.rule_key} — {issue.severity}</p>
                <p>{issue.description || 'No description available.'}</p>
                <p>WCAG: {issue.wcag_criteria || 'Not available'}. Status: {issue.status.replace(/_/g, ' ')}.</p>
                <IssueLinks issue={issue} />
            </li>)}</ul>
        </> : <p>{list.meta.total > 0 ? 'There are no issues on this results page.' : 'No active issues matched this URL; coverage is unknown.'}</p>)}
        {list && (data.previousUrl || data.nextUrl) && <nav aria-label="Page issues pagination" className="flex flex-wrap gap-4">
            {data.previousUrl && (onPageChange ? <button type="button" className="underline" onClick={() => onPageChange(list.meta.page - 1)}>Previous issues</button> : <a href={data.previousUrl}>Previous issues</a>)}
            {data.nextUrl && (onPageChange ? <button type="button" className="underline" onClick={() => onPageChange(list.meta.page + 1)}>Next issues</button> : <a href={data.nextUrl}>Next issues</a>)}
        </nav>}
    </div>;
}

export function FrontendLauncher({ data }: { data: FrontendLauncherData }) {
    const dialog = useRef<HTMLDialogElement>(null);
    const heading = useRef<HTMLHeadingElement>(null);
    const launcher = useRef<HTMLButtonElement>(null);
    const trigger = useRef<HTMLElement | null>(null);
    const controller = useRef<AbortController | null>(null);
    const busyRef = useRef(false);
    const requestedPage = useRef(1);
    const [expanded, setExpanded] = useState(false);
    const [busy, setBusy] = useState(false);
    const [result, setResult] = useState<Omit<FrontendIssuesData, 'view'> | null>(null);
    const [message, setMessage] = useState('');
    const [error, setError] = useState('');

    const load = useCallback(async (page: number) => {
        if (busyRef.current) return;
        const request = new AbortController();
        requestedPage.current = page;
        controller.current = request;
        busyRef.current = true;
        setBusy(true);
        setError('');
        setMessage('Loading page issues...');
        try {
            const body = new FormData();
            body.set('action', 'a11yengine_frontend_issues');
            body.set('post_id', String(data.postId));
            body.set('_wpnonce', data.nonce);
            body.set('page', String(page));
            const response = await fetch(data.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', headers: { Accept: 'application/json' }, signal: request.signal });
            const reply: { success?: boolean; data?: Omit<FrontendIssuesData, 'view'> & { message?: string } } = await response.json();
            if (!response.ok || reply.success !== true || !reply.data?.issues || !reply.data.counts) throw new Error(reply.data?.message || 'Page issues could not be loaded.');
            setResult(reply.data);
            setMessage(reply.data.issues.data ? `Page issues loaded, page ${reply.data.issues.data.meta.page} of ${reply.data.issues.data.meta.last_page}.` : 'Page issue details are unavailable.');
            if (page > 1 || result) heading.current?.focus();
        } catch (problem) {
            if (!request.signal.aborted) {
                setError(problem instanceof Error ? problem.message : 'Page issues could not be loaded.');
                setMessage('');
            }
        } finally {
            if (controller.current === request) {
                controller.current = null;
                busyRef.current = false;
                setBusy(false);
            }
        }
    }, [data.ajaxUrl, data.nonce, data.postId, result]);

    const open = useCallback((origin: HTMLElement) => {
        if (!dialog.current) return;
        trigger.current = origin;
        if (!dialog.current.open) {
            dialog.current.show();
            setExpanded(true);
            setResult(null);
            void load(1);
        }
        heading.current?.focus();
    }, [load]);

    const toggle = useCallback((origin: HTMLElement) => {
        if (dialog.current?.open) {
            trigger.current = origin;
            dialog.current.close();
        } else {
            open(origin);
        }
    }, [open]);

    useEffect(() => {
        if (!data.initialIssues || !dialog.current || !launcher.current || dialog.current.open) return;
        trigger.current = launcher.current;
        setResult(data.initialIssues);
        dialog.current.show();
        setExpanded(true);
        heading.current?.focus();
    }, [data.initialIssues]);

    useEffect(() => {
        const findToolbar = () => document.querySelector<HTMLAnchorElement>('#wp-admin-bar-a11yengine-page-issues > a');
        const updateToolbar = () => {
            const toolbar = findToolbar();
            if (!toolbar) return;
            toolbar.setAttribute('aria-haspopup', 'dialog');
            toolbar.setAttribute('aria-expanded', String(expanded));
        };
        const click = (event: MouseEvent) => {
            if (event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
            const toolbar = findToolbar();
            if (!toolbar || !(event.target instanceof Node) || !toolbar.contains(event.target)) return;
            event.preventDefault();
            toggle(toolbar);
        };
        const observer = new MutationObserver(updateToolbar);
        observer.observe(document.documentElement, { childList: true, subtree: true });
        updateToolbar();
        document.addEventListener('click', click);
        return () => {
            observer.disconnect();
            document.removeEventListener('click', click);
            findToolbar()?.removeAttribute('aria-haspopup');
            findToolbar()?.removeAttribute('aria-expanded');
        };
    }, [expanded, toggle]);

    useEffect(() => () => controller.current?.abort(), []);

    useEffect(() => {
        const avoidFocusedContent = (event: FocusEvent) => {
            const panel = dialog.current;
            if (!panel?.open) return;
            if (event.composedPath().includes(panel)) return;
            if (!(event.target instanceof HTMLElement)) return;
            delete panel.dataset.avoidFocus;
            const target = event.target.getBoundingClientRect();
            const box = panel.getBoundingClientRect();
            if (target.width && target.height && target.left >= box.left && target.right <= box.right && target.top >= box.top && target.bottom <= box.bottom) {
                panel.dataset.avoidFocus = 'true';
            }
        };
        document.addEventListener('focusin', avoidFocusedContent);
        return () => document.removeEventListener('focusin', avoidFocusedContent);
    }, []);

    function close() {
        controller.current?.abort();
        controller.current = null;
        if (dialog.current) delete dialog.current.dataset.avoidFocus;
        busyRef.current = false;
        setBusy(false);
        setExpanded(false);
        trigger.current?.focus();
    }

    return <>
        <button ref={launcher} type="button" className={`a11ye-launcher a11ye-launcher-${data.position}`} aria-label={`${expanded ? 'Close' : 'Open'} A11yengine page issues`} aria-haspopup="dialog" aria-controls="a11ye-page-issues-dialog" aria-expanded={expanded} onClick={event => toggle(event.currentTarget)}>
            <img src={data.logoUrl} alt="" width="32" height="32" />
        </button>
        <dialog ref={dialog} id="a11ye-page-issues-dialog" aria-labelledby="a11ye-dialog-heading" className="a11ye-issues-dialog a11ye-content" onClose={close} onKeyDown={event => {
            if (event.key === 'Escape') {
                event.preventDefault();
                dialog.current?.close();
            }
        }}>
            <div className="a11ye-dialog-header">
                <h2 id="a11ye-dialog-heading" ref={heading} tabIndex={-1} className="text-xl font-semibold">A11yengine page issues</h2>
                <button type="button" className="a11ye-dialog-close" onClick={() => dialog.current?.close()}>Close</button>
            </div>
            <p role="status" aria-atomic="true">{message}</p>
            <p role="alert">{error}</p>
            {error && <button type="button" onClick={() => void load(requestedPage.current)}>Try loading issues again</button>}
            {result && <div aria-busy={busy}><FrontendIssues data={result} overlay onPageChange={page => void load(page)} /></div>}
        </dialog>
    </>;
}
