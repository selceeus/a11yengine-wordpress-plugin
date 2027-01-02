import { useId, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { IssueStatus, StatusHistoryNotice } from '@/components/issue-status';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardDescription } from '@/components/ui/card';
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption } from '@/components/ui/table';
import type { ListedIssue, ReadResult, ReportData, UrlMismatch } from '@/types';

export function Section({ title, description, children, level = 2 }: { title: string; description?: string; children: ReactNode; level?: 2 | 3 }) {
    const Heading = level === 2 ? 'h2' : 'h3';
    return <Card><CardHeader><Heading className="text-lg font-semibold">{title}</Heading>{description && <CardDescription>{description}</CardDescription>}</CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>;
}

export function Message({ children, error = false }: { children: ReactNode; error?: boolean }) {
    return <Alert role={error ? 'alert' : 'note'} variant={error ? 'destructive' : 'default'}><AlertDescription className={error ? 'text-destructive' : ''}>{children}</AlertDescription></Alert>;
}

export function ResultStatus({ result, showMetadata = true, reportGeneratedAt }: { result: ReadResult<{ generated_at: string }>; showMetadata?: boolean; reportGeneratedAt?: string | null }) {
    const metadata = showMetadata && result.data && <div className="text-sm text-muted-foreground">
        <p>Fetched: {result.fetchedAt === null ? 'Unknown' : new Date(result.fetchedAt * 1000).toLocaleString()} | API generated: {result.data.generated_at}</p>
        {reportGeneratedAt && <p>Report generated: <time dateTime={reportGeneratedAt}>{formatDate(reportGeneratedAt)}</time>. It may not reflect changes made since then.</p>}
    </div>;
    return <>{result.error && <Message error>{result.error}</Message>}{result.staleError && <Message error>Refresh failed: {result.staleError} Showing stale cached data.</Message>}{metadata}</>;
}

export const formatDate = (value: string | null) => value ? new Date(value).toLocaleString() : 'Not available';

export const label = (value: string | null | undefined) => value ? value.replace(/_/g, ' ').replace(/^./, first => first.toUpperCase()) : null;

export function ScreenHeader({ title, children }: { title: string; children: ReactNode }) {
    return <div className="space-y-1"><h1 className="text-2xl font-bold">{title}</h1><p className="text-muted-foreground">{children}</p></div>;
}

export function NotConfigured({ settingsUrl }: { settingsUrl: string }) {
    return <Message><a href={settingsUrl}>Connect a11yengine and select a property in Settings</a> to see this information.</Message>;
}

export function Facts({ facts }: { facts: [string, string | number | null][] }) {
    return <dl className="flex flex-wrap gap-4">{facts.filter(([, value]) => value !== null).map(([name, value]) => <div key={name} className="border p-3">
        <dt className="text-sm text-muted-foreground">{name}</dt><dd className="font-semibold">{value}</dd>
    </div>)}</dl>;
}

export function IssueLinks({ issue }: { issue: ListedIssue }) {
    return <div className="space-y-1">
        {!issue.editUrl && !issue.previewUrl && <p className="text-sm text-muted-foreground">Not matched to an editable page on this site.</p>}
        <p className="flex flex-wrap gap-x-4 gap-y-1">
            {issue.editUrl && <a className="inline-block min-h-6" href={issue.editUrl}>Edit page<span className="sr-only"> for issue {issue.id}</span></a>}
            {issue.previewUrl && <a className="inline-block min-h-6" href={issue.previewUrl}>Preview locations<span className="sr-only"> for issue {issue.id}</span></a>}
            {issue.appUrl && <a className="inline-block min-h-6" href={issue.appUrl}>View in A11yEngine<span className="sr-only">: issue {issue.id}</span></a>}
        </p>
    </div>;
}

export function MismatchWarning({ mismatch }: { mismatch?: UrlMismatch }) {
    return mismatch ? <Message><span className="break-all">The selected A11yEngine property uses {mismatch.propertyUrl}, but this site is {mismatch.siteUrl}. Issues only match identical URLs, so pages here may appear to have none.</span></Message> : null;
}

export function lastCheck(check: ListedIssue['last_check']) {
    if (!check) return 'Not available';
    return check.detected ? `Still detected (scan ${check.scan_id})` : `Not detected in scan ${check.scan_id}`;
}

export function Disclosure({ label: title, children }: { label: string; children: ReactNode }) {
    return <Collapsible className="space-y-3">
        <CollapsibleTrigger asChild>
            <Button type="button" variant="outline" className="group h-auto min-h-11 max-w-full justify-start py-2 text-left whitespace-normal">
                <ChevronDownIcon aria-hidden="true" className="group-data-[state=open]:rotate-180" />{title}
            </Button>
        </CollapsibleTrigger>
        <CollapsibleContent className="space-y-3">{children}</CollapsibleContent>
    </Collapsible>;
}

export function CopyButton({ text, what }: { text: string; what: string }) {
    const [status, setStatus] = useState('');
    async function copy() {
        setStatus('');
        try {
            await navigator.clipboard.writeText(text);
            setStatus('Copied');
        } catch {
            setStatus('Copy failed. Select the text and copy it manually.');
        }
    }
    return <div className="flex flex-wrap items-center gap-3">
        <Button type="button" variant="outline" className="min-h-11" onClick={copy}>Copy<span className="sr-only"> {what}</span></Button>
        <span role="status" className="text-sm">{status}</span>
    </div>;
}

export function Report<T extends { items: unknown[] }>({ data, name, children, renderEmpty = false }: {
    data: { configured: boolean; links: { settings: string; scans: string }; result: ReportData<T> | null };
    name: string;
    children: (report: NonNullable<NonNullable<ReportData<T>['data']>['report']>) => ReactNode;
    renderEmpty?: boolean;
}) {
    if (!data.configured || !data.result) return <NotConfigured settingsUrl={data.links.settings} />;
    const { attempt, report } = data.result.data ?? { attempt: null, report: null };
    const generating = attempt?.status === 'pending' || attempt?.status === 'processing';
    return <>
        <ResultStatus result={data.result} reportGeneratedAt={report?.generated_at} />
        {generating && <Message>A new {name} report is being generated.{report ? ' The previous report is shown below.' : ''}</Message>}
        {attempt?.status === 'failed' && <Message error>The latest {name} generation failed. <a href={data.links.scans}>Try again from Scans</a>.{report ? ' The previous report is shown below.' : ''}</Message>}
        {data.result.data && !report && !generating && attempt?.status !== 'failed' && <Message>No {name} report has been generated yet. <a href={data.links.scans}>Generate one from Scans</a>.</Message>}
        {report && <>
            {report.appUrl && <p className="text-sm"><a className="inline-block min-h-6" href={report.appUrl}>View the full {name} report in A11yEngine</a></p>}
            {report.truncated && <Message>Only the first {report.items.length} entries are shown. See a11yengine for the full report.</Message>}
            {report.items.length || renderEmpty ? children(report) : <p>This report has no recommendations. This does not confirm that the site is accessible.</p>}
        </>}
    </>;
}

export function Issues({ issues, caption, compact = false }: { issues: ListedIssue[]; caption: string; compact?: boolean }) {
    const historyDescriptionId = useId();
    const checked = !compact && issues.some(issue => issue.last_check !== undefined);
    const titles = ['Issue ID', 'Page URL', 'Rule', 'Severity', ...(compact ? ['Status'] : ['WCAG', 'Status', 'Description', 'First detected']), ...(checked ? ['Latest page scan'] : []), 'Actions'];
    return <><StatusHistoryNotice id={historyDescriptionId} /><Table containerLabel={`Scrollable ${caption}`} role="table">
        <TableCaption>{caption}</TableCaption>
        <TableHeader role="rowgroup"><TableRow role="row">{titles.map(title => <TableHead key={title} role="columnheader" scope="col">{title}</TableHead>)}</TableRow></TableHeader>
        <TableBody role="rowgroup">{issues.map(issue => <TableRow key={issue.id} role="row">
            <TableHead role="rowheader" scope="row" className="font-normal">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Issue ID</span>}<span>{issue.id}</span></TableHead>
            <TableCell role="cell" className="min-w-48 max-w-64 whitespace-normal break-all">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Page</span>}<span>{issue.page_url}</span></TableCell><TableCell role="cell">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Rule</span>}<span>{issue.rule_key}</span></TableCell>
            <TableCell role="cell">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Severity</span>}{compact ? <span className={`a11ye-issues-severity a11ye-issues-severity-${issue.severity}`}>{label(issue.severity) || 'Not available'}</span> : <Badge variant="secondary">{issue.severity}</Badge>}</TableCell>
            {!compact && <TableCell>{issue.wcag_criteria || 'Not available'}</TableCell>}
            <TableCell role="cell">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Status</span>}<IssueStatus issue={issue} historyDescriptionId={historyDescriptionId} /></TableCell>
            {!compact && <><TableCell className="min-w-48 max-w-96 whitespace-normal">{issue.description}</TableCell><TableCell>{issue.first_detected_at || 'Not available'}</TableCell></>}
            {checked && <TableCell className="min-w-40 whitespace-normal">{lastCheck(issue.last_check)}</TableCell>}
            <TableCell role="cell" className="min-w-40 whitespace-normal">{compact && <span className="a11ye-clusters-cell-label" aria-hidden="true">Actions</span>}<IssueLinks issue={issue} /></TableCell>
        </TableRow>)}</TableBody>
    </Table>
    {checked && <p className="text-sm text-muted-foreground">"Not detected" may mean that scan used different checks. Verify the fix before closing an issue.</p>}</>;
}
