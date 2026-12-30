import { useEffect, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ActionForm, FormStatus, useAdminForms } from '@/components/admin-forms';
import { Message, NotConfigured, ResultStatus, ScreenHeader, Section, formatDate, label } from '@/components/view-parts';
import type { ScanItem, ScanReportStatus, ScansData } from '@/types';

const POLL_MS = 15000;
const generating = (report: ScanReportStatus) => report.attempt?.status === 'pending' || report.attempt?.status === 'processing';

function scanStatus(scan: ScanItem) {
    if (scan.stalled) return 'Stalled (no recent progress)';
    if (scan.status === 'pending') return 'Queued';
    if (scan.status === 'running') return 'In progress';
    return label(scan.status);
}

export function Scans({ data: initialData }: { data: ScansData }) {
    const forms = useAdminForms(initialData);
    const { data, setData, pending } = forms;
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
                    setData(current => ({ ...current, scans: next.scans, reports: next.reports }));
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
    }, [working, paused, pending, pollError, statusNonce, data.ajaxUrl, setData]);

    const selected = data.connection.propertyId && data.connection.propertySlug;
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Scans">Run scans and AI analyses, and follow their progress. Queued work is not complete until it is shown as completed.</ScreenHeader>
        <FormStatus forms={forms} />
        {!selected ? <NotConfigured settingsUrl={data.links.settings} /> : <>
            <div className="space-y-3">
                <p role="status" className="text-sm">{working ? `In progress: ${activeScans} ${activeScans === 1 ? 'scan' : 'scans'}, ${activeReports} ${activeReports === 1 ? 'analysis' : 'analyses'}.` : 'No scans or analyses are in progress.'}</p>
                {working && !pollError && <Button type="button" variant="outline" className="min-h-11" aria-pressed={paused} onClick={() => setPaused(!paused)}>Pause automatic updates</Button>}
                {pollError && <Message error>Automatic updates stopped: {pollError} Reload the page to check again.</Message>}
            </div>
            <Section title="Property scan">
                <ActionForm forms={forms} action="scan"><label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label><Button type="submit" className="min-h-11">Queue property scan</Button></ActionForm>
                <ActionForm forms={forms} action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh cached data</Button></ActionForm>
            </Section>
            <Section title="Recent scans">
                {data.scans && <ResultStatus result={data.scans} />}
                {data.scans?.data && (scans.length ? <Table containerLabel="Scrollable recent scans">
                    <TableCaption>The 20 most recent scans</TableCaption>
                    <TableHeader><TableRow>{['Scan', 'Scope', 'Status', 'Pages scanned', 'Issues found', 'Requested', 'Completed'].map(title => <TableHead key={title} scope="col">{title}</TableHead>)}</TableRow></TableHeader>
                    <TableBody>{scans.map(scan => <TableRow key={scan.id}>
                        <TableHead scope="row" className="font-normal">{data.appUrl ? <a className="inline-block min-h-6 min-w-6" href={`${data.appUrl}/scans/${scan.id}`}>{scan.id}<span className="sr-only">, view scan in A11yEngine</span></a> : scan.id}</TableHead>
                        <TableCell className="min-w-40 whitespace-normal break-all">{label(scan.scope)}{scan.target_url ? `: ${scan.target_url}` : ''}</TableCell>
                        <TableCell>{scanStatus(scan)}</TableCell>
                        <TableCell>{scan.pages_scanned ?? 'Not available'}</TableCell>
                        <TableCell>{scan.total_violations ?? 'Not available'}</TableCell>
                        <TableCell>{formatDate(scan.created_at)}</TableCell>
                        <TableCell>{formatDate(scan.completed_at)}</TableCell>
                    </TableRow>)}</TableBody>
                </Table> : <p>No scans have been recorded for this property.</p>)}
            </Section>
            <Section title="AI analyses" description="A previous report stays available until a new one completes.">
                <ul className="space-y-3">{data.reports.map(report => <li key={report.resource} className="space-y-2 border p-4">
                    <h3 className="font-semibold">{report.label}</h3>
                    {report.error ? <Message error>{report.error}</Message> : <p className="text-sm">
                        {generating(report) ? (report.attempt?.status === 'processing' ? 'Generating. ' : 'Queued. ') : report.attempt?.status === 'failed' ? 'The latest generation failed. ' : ''}
                        {report.hasReport ? `Current report generated: ${formatDate(report.generatedAt)}.` : 'No report yet.'}
                    </p>}
                    <ActionForm forms={forms} action="generate">
                        <input type="hidden" name="report" value={report.resource} />
                        <Button type="submit" variant="outline" className="min-h-11" disabled={generating(report)}>{report.hasReport ? 'Regenerate' : 'Generate'}<span className="sr-only"> {report.label}</span></Button>
                    </ActionForm>
                </li>)}</ul>
            </Section>
        </>}
    </div>;
}
