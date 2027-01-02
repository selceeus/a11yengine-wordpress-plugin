import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ActionForm, type AdminForms } from '@/components/admin-forms';
import { Message, NotConfigured, ResultStatus, formatDate, label } from '@/components/view-parts';
import type { AdminScreenData, Links, ScanItem, ScanReportStatus, ScansData } from '@/types';

const POLL_MS = 15000;
const generating = (report: ScanReportStatus) => report.attempt?.status === 'pending' || report.attempt?.status === 'processing';
const reportLinks: Partial<Record<string, keyof Links>> = { 'issue-clusters': 'clusters', 'risk-priorities': 'priorities', 'content-audit': 'content' };

function scanStatus(scan: ScanItem) {
    if (scan.stalled) return 'Stalled (no recent progress)';
    if (scan.status === 'pending') return 'Queued';
    if (scan.status === 'running') return 'In progress';
    return label(scan.status);
}

export function Scans({ data, forms }: { data: ScansData; forms: AdminForms<AdminScreenData> }) {
    const { pending } = forms;
    const [paused, setPaused] = useState(false);
    const [pollError, setPollError] = useState('');
    const scans = data.scans?.data?.data ?? [];
    const activeScans = scans.filter(scan => scan.active).length;
    const activeReports = data.reports.filter(generating).length;
    const working = activeScans + activeReports > 0;
    const statusNonce = data.forms.status;

    useEffect(() => {
        if (!working || paused || pending || pollError) return;
        const controller = new AbortController();
        let timer = window.setTimeout(poll, POLL_MS);
        async function poll() {
            if (!document.hidden) {
                try {
                    const body = new FormData();
                    body.set('action', 'a11yengine_status');
                    body.set('_wpnonce', statusNonce);
                    const response = await fetch(data.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', signal: controller.signal, headers: { Accept: 'application/json' } });
                    const result: { success?: boolean; data?: ScansData } | null = await response.json();
                    const next = result?.data;
                    if (!response.ok || !result?.success || next?.view !== 'scans') throw new Error('Unexpected response.');
                    const failure = next.scans?.error || next.scans?.staleError;
                    if (failure) throw new Error(failure);
                    forms.setData(current => current.view === 'scans' ? { ...current, scans: next.scans, reports: next.reports } : current);
                } catch (error) {
                    if (!controller.signal.aborted) setPollError(error instanceof Error ? error.message : 'Unexpected response.');
                    return;
                }
            }
            timer = window.setTimeout(poll, POLL_MS);
        }
        return () => {
            controller.abort();
            window.clearTimeout(timer);
        };
    }, [working, paused, pending, pollError, statusNonce, data.ajaxUrl, forms.setData]);

    const selected = data.connection.propertyId && data.connection.propertySlug;
    const datesKnown = scans.every(scan => Number.isFinite(Date.parse(scan.created_at)));
    const latestScan = datesKnown ? scans.reduce<ScanItem | null>((latest, scan) => !latest || Date.parse(scan.created_at) > Date.parse(latest.created_at) ? scan : latest, null) : null;
    return <div className="a11ye-content a11ye-clusters a11ye-scans">
        <header className="a11ye-clusters-heading"><h1>Scans</h1><p>Run scans and AI analyses, and follow their progress. Queued work is not complete until it is shown as completed.</p></header>
        {!selected ? <NotConfigured settingsUrl={data.links.settings} /> : <>
            <div className="space-y-3">
                <p role="status" className="text-sm font-semibold">{!data.scans?.data ? 'Scan status unavailable.' : data.scans.staleError ? 'Cached scan status may have changed.' : data.reports.some(report => report.error) ? 'Some analysis statuses are unavailable.' : working ? `In progress: ${activeScans} ${activeScans === 1 ? 'scan' : 'scans'}, ${activeReports} ${activeReports === 1 ? 'analysis' : 'analyses'}.` : 'No scans or analyses are in progress.'}</p>
                {working && !pollError && <Button type="button" variant="outline" className="min-h-11" aria-pressed={paused} onClick={() => setPaused(!paused)}>Pause automatic updates</Button>}
                {pollError && <Message error>Automatic updates stopped: {pollError} Reload the page to check again.</Message>}
            </div>
            <div className="a11ye-scans-summary">
                <section className="a11ye-clusters-card a11ye-clusters-dark">
                    <div className="a11ye-scans-card-heading"><h2>Last scan</h2>{latestScan && <span className={`a11ye-scans-status${latestScan.status === 'completed' && !latestScan.stalled ? ' a11ye-scans-status-available' : ''}`}>{scanStatus(latestScan)}</span>}</div>
                    {latestScan ? <>
                        <p>Scan {latestScan.id} · {label(latestScan.scope)}{latestScan.target_url ? `: ${latestScan.target_url}` : ''} · {latestScan.status === 'completed' && latestScan.completed_at ? `Completed ${formatDate(latestScan.completed_at)}` : `Requested ${formatDate(latestScan.created_at)}`}</p>
                        <dl className="a11ye-scans-counts"><div><dt>Issues found</dt><dd>{latestScan.total_violations ?? 'Not available'}</dd></div><div><dt>Pages scanned</dt><dd>{latestScan.pages_scanned ?? 'Not available'}</dd></div></dl>
                    </> : <p>{!data.scans?.data ? 'Scan data is not available.' : scans.length ? 'The latest scan cannot be determined because a request date is unavailable.' : 'No scans have been recorded for this property.'}</p>}
                </section>
                <section className="a11ye-clusters-card a11ye-clusters-highlight">
                    <h2>Property scan</h2>
                    <div className="a11ye-scans-actions">
                        <ActionForm forms={forms} action="scan">
                            <label className="a11ye-admin-confirmation"><input type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label>
                            <Button type="submit" className="min-h-11">Queue property scan</Button>
                        </ActionForm>
                        <ActionForm forms={forms} action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh cached data</Button></ActionForm>
                    </div>
                </section>
            </div>
            <section className="a11ye-clusters-card">
                <h2>Recent scans</h2>
                {data.scans && <ResultStatus result={data.scans} showMetadata={false} />}
                {data.scans?.data && (scans.length ? <Table containerLabel="Scrollable recent scans" role="table">
                    <TableCaption>The 20 most recent scans</TableCaption>
                    <TableHeader role="rowgroup"><TableRow role="row">{['Scan', 'Scope', 'Status', 'Pages scanned', 'Issues found', 'Requested', 'Completed'].map(title => <TableHead key={title} scope="col" role="columnheader">{title}</TableHead>)}</TableRow></TableHeader>
                    <TableBody role="rowgroup">{scans.map(scan => <TableRow key={scan.id} role="row">
                        <TableHead scope="row" role="rowheader" className="font-normal"><span className="a11ye-clusters-cell-label" aria-hidden="true">Scan</span><span>{data.appUrl ? <a className="inline-block min-h-6 min-w-6" href={`${data.appUrl}/scans/${scan.id}`}>{scan.id}<span className="sr-only">, view scan in A11yEngine</span></a> : scan.id}</span></TableHead>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Scope</span><span>{label(scan.scope)}{scan.target_url ? `: ${scan.target_url}` : ''}</span></TableCell>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Status</span><span>{scanStatus(scan)}</span></TableCell>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Pages scanned</span><span>{scan.pages_scanned ?? 'Not available'}</span></TableCell>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Issues found</span><span>{scan.total_violations ?? 'Not available'}</span></TableCell>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Requested</span><span>{formatDate(scan.created_at)}</span></TableCell>
                        <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Completed</span><span>{formatDate(scan.completed_at)}</span></TableCell>
                    </TableRow>)}</TableBody>
                </Table> : <p>No scans have been recorded for this property.</p>)}
            </section>
            <section className="a11ye-scans-analyses"><h2>AI analyses</h2><p>A previous report stays available until a new one completes.</p>
                <ul role="list" className="a11ye-scans-reports">{data.reports.map(report => {
                    const reportLink = reportLinks[report.resource];
                    return <li key={report.resource} className="a11ye-clusters-card">
                    <div className="a11ye-scans-card-heading"><h3>{report.label}</h3>{report.hasReport && <span className="a11ye-scans-status a11ye-scans-status-available">Available</span>}</div>
                    {report.error ? <Message error>{report.error}</Message> : <p className="text-sm">
                        {generating(report) ? (report.attempt?.status === 'processing' ? 'Generating. ' : 'Queued. ') : report.attempt?.status === 'failed' ? 'The latest generation failed. ' : ''}
                        {report.hasReport ? `Current report generated: ${formatDate(report.generatedAt)}.` : 'No report yet.'}
                    </p>}
                    <div className="a11ye-scans-report-actions"><ActionForm forms={forms} action="generate">
                        <input type="hidden" name="report" value={report.resource} />
                        <Button type="submit" variant="outline" className="min-h-11" disabled={generating(report)}>{report.hasReport ? 'Regenerate' : 'Generate'}<span className="sr-only"> {report.label}</span></Button>
                    </ActionForm>{report.hasReport && reportLink && <a className="inline-block min-h-6" href={data.links[reportLink]}>View report<span className="sr-only"> {report.label}</span></a>}</div>
                </li>;
                })}</ul>
            </section>
        </>}
    </div>;
}
