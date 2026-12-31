import { useCallback, useEffect, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClusterList, ContentList, Insight, PriorityList } from '@/components/insights';
import { Issues, Message, MismatchWarning, ResultStatus, Section, formatDate } from '@/components/view-parts';
import type { PageData, ColumnData, ListedIssue } from '@/types';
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

function Rescan({ rescan, postId, onResult }: {
    rescan: NonNullable<PageData['rescan']>;
    postId: number;
    onResult: (result: NonNullable<PageData['result']>, freshness: PageData['freshness']) => void;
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
                        setMessage(`Scan ${scanId} completed and the latest issues were refreshed. Coverage is unknown; not detected does not confirm a fix.`);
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
    }, [scanId, tracking, paused, problem, postId, rescan.ajaxUrl, rescan.nonce, onResult]);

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

export function Page({ data: initialData }: { data: PageData }) {
    const [data, setData] = useState(initialData);
    const updateResults = useCallback((result: NonNullable<PageData['result']>, freshness: PageData['freshness']) => {
        setData(previous => ({ ...previous, result, freshness }));
    }, []);
    const list = data.result?.data;
    const { freshness } = data;
    return <div className="a11ye-content py-4">{data.webmcp && <WebMcpTools data={data} />}<Section title="Page accessibility" description="Results reported for this page's exact URL. Scan coverage is unknown." level={3}>
        {!data.published ? <p>No public permalink; coverage unknown.</p> : !data.result ? <p>Connect a11yengine and select a property to see issues for this page.</p> : <>
            <ResultStatus result={data.result} />
            <MismatchWarning mismatch={data.urlMismatch} />
            {freshness?.active && <Message>A scan covering this page was queued or running when this page loaded. These results are from before it.</Message>}
            {freshness?.edited && <Message>Edited since the last scan; results may be outdated.</Message>}
            {freshness && <p className="text-sm">{freshness.lastScanAt ? `Last completed scan of this site or page: ${formatDate(freshness.lastScanAt)}.` : 'No completed scan of this site or page appears in recent history.'}</p>}
            {data.rescan ? <Rescan rescan={data.rescan} postId={data.postId} onResult={updateResults} /> : <p className="text-sm">Rescanning this page requires permission to edit it and to edit others' posts.</p>}
            {list && (list.data.length ? <>
                <p>{list.meta.total} active {list.meta.total === 1 ? 'issue' : 'issues'}{list.meta.total > list.data.length ? `; showing the first ${list.data.length}` : ''}.</p>
                <LatestPageScan issues={list.data} />
                <Issues issues={list.data} caption="Issues for this page" />
            </> : <p>No active issues matched this URL; coverage unknown.</p>)}
            {data.allUrl && <p><a href={data.allUrl}>View all issues for this page</a></p>}
            {data.priorities && <Insight title="Priorities for this page" level={4} result={data.priorities} empty="The latest report lists no priorities for this page.">{items => <PriorityList items={items} />}</Insight>}
            {data.clusters && <Insight title="Issue clusters on this page" level={4} result={data.clusters} empty="The latest report lists no clusters for this page.">{items => <ClusterList items={items} />}</Insight>}
            {data.content && <Insight title="Content suggestions for this page" level={4} result={data.content} empty="The latest report has no content suggestions for this page.">{items => <ContentList items={items} />}</Insight>}
        </>}
    </Section></div>;
}

export function Column({ data }: { data: ColumnData }) {
    return <div className="a11ye-content a11ye-column space-y-2">
        {data.total !== null && data.total > 0 && <Badge variant="secondary">{data.total} active</Badge>}
        <p>{data.message}</p>
        {data.editorUrl && <a href={data.editorUrl}>View accessibility details for this page</a>}
    </div>;
}
