import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ClusterList, ContentList, Insight, PriorityList } from '@/components/insights';
import { Issues, Message, MismatchWarning, ResultStatus, Section, formatDate } from '@/components/view-parts';
import type { PageData, ColumnData, ListedIssue } from '@/types';
import { WebMcpTools } from '@/components/webmcp-tools';

function Rescan({ rescan, postId }: { rescan: NonNullable<PageData['rescan']>; postId: number }) {
    const [state, setState] = useState<{ busy: boolean; done: boolean; error: boolean; message: string }>({ busy: false, done: false, error: false, message: '' });
    async function request() {
        if (state.busy || state.done) return;
        setState({ busy: true, done: false, error: false, message: 'Requesting scan...' });
        try {
            const body = new FormData();
            body.set('action', 'a11yengine_page_scan');
            body.set('post_id', String(postId));
            body.set('_wpnonce', rescan.nonce);
            const response = await fetch(rescan.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', headers: { Accept: 'application/json' } });
            const result: { success?: boolean; data?: { message?: string } } | null = await response.json();
            const message = result?.data?.message;
            if (!message) throw new Error('Unexpected response.');
            const success = result.success === true && response.ok;
            setState({ busy: false, done: success, error: !success, message });
        } catch {
            setState({ busy: false, done: false, error: true, message: 'The scan request could not be confirmed. It may have been queued; reload the page to check before trying again.' });
        }
    }
    return <div className="space-y-2">
        <Button type="button" variant="outline" className="min-h-11" aria-disabled={state.busy || state.done} onClick={request}>Rescan this page</Button>
        <p role="status" className="text-sm">{state.error ? '' : state.message}</p>
        {state.error && <Message error>{state.message}</Message>}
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

export function Page({ data }: { data: PageData }) {
    const list = data.result?.data;
    const { freshness } = data;
    return <div className="a11ye-content py-4">{data.webmcp && <WebMcpTools data={data} />}<Section title="Page accessibility" description="Results reported for this page's exact URL. Scan coverage is unknown." level={3}>
        {!data.published ? <p>No public permalink; coverage unknown.</p> : !data.result ? <p>Connect a11yengine and select a property to see issues for this page.</p> : <>
            <ResultStatus result={data.result} />
            <MismatchWarning mismatch={data.urlMismatch} />
            {freshness?.active && <Message>A scan covering this page is queued or running. These results are from before it.</Message>}
            {freshness?.edited && <Message>Edited since the last scan; results may be outdated.</Message>}
            {freshness && <p className="text-sm">{freshness.lastScanAt ? `Last completed scan of this site or page: ${formatDate(freshness.lastScanAt)}.` : 'No completed scan of this site or page appears in recent history.'}</p>}
            {data.rescan && <Rescan rescan={data.rescan} postId={data.postId} />}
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
