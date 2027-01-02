import { useId } from 'react';
import { IssueStatus, StatusHistoryNotice } from '@/components/issue-status';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { IssueLinks, NotConfigured, ResultStatus, Section, label } from '@/components/view-parts';
import type { IssuesData, ListedIssue } from '@/types';

function IssueTable({ issues, historyDescriptionId }: { issues: ListedIssue[]; historyDescriptionId: string }) {
    return <Table containerLabel="Matching issues" role="table">
        <TableCaption className="sr-only">Matching issues</TableCaption>
        <TableHeader role="rowgroup"><TableRow role="row">{['Issue', 'Page', 'Severity and WCAG', 'First detected', 'Latest page rescan', 'Status'].map(title => <TableHead key={title} scope="col" role="columnheader">{title}</TableHead>)}</TableRow></TableHeader>
        <TableBody role="rowgroup">{issues.map(issue => <TableRow key={issue.id} role="row">
            <TableHead scope="row" role="rowheader" className="a11ye-issues-cell">
                <span className="a11ye-issues-cell-label" aria-hidden="true">Issue</span>
                <div><strong>{issue.id} · {issue.rule_key}</strong><p>{issue.description || 'Description not available'}</p><IssueLinks issue={issue} /></div>
            </TableHead>
            <TableCell role="cell" className="a11ye-issues-cell"><span className="a11ye-issues-cell-label" aria-hidden="true">Page</span><span>{issue.page_url}</span></TableCell>
            <TableCell role="cell" className="a11ye-issues-cell"><span className="a11ye-issues-cell-label" aria-hidden="true">Severity and WCAG</span><div><span className={`a11ye-issues-severity a11ye-issues-severity-${issue.severity}`}>{label(issue.severity) || 'Not available'}</span><p>{issue.wcag_criteria || 'Not available'}</p></div></TableCell>
            <TableCell role="cell" className="a11ye-issues-cell"><span className="a11ye-issues-cell-label" aria-hidden="true">First detected</span><span>{issue.first_detected_at ? new Date(issue.first_detected_at).toLocaleDateString() : 'Not available'}</span></TableCell>
            <TableCell role="cell" className="a11ye-issues-cell"><span className="a11ye-issues-cell-label" aria-hidden="true">Latest page rescan</span><span>{issue.last_check ? issue.last_check.detected ? 'Still detected' : 'Not detected' : 'Not available'}</span></TableCell>
            <TableCell role="cell" className="a11ye-issues-cell"><span className="a11ye-issues-cell-label" aria-hidden="true">Status</span><IssueStatus issue={issue} historyDescriptionId={historyDescriptionId} /></TableCell>
        </TableRow>)}</TableBody>
    </Table>;
}

function Pagination({ page, lastPage, prevUrl, nextUrl }: { page: number; lastPage: number; prevUrl: string | null; nextUrl: string | null }) {
    const base = nextUrl || prevUrl;
    if (!base) return null;
    const pages = [...new Set([1, page - 1, page, page + 1, lastPage].filter(number => number >= 1 && number <= lastPage))].sort((a, b) => a - b);
    const pageUrl = (number: number) => {
        const url = new URL(base);
        url.searchParams.set('paged', String(number));
        return url.toString();
    };
    return <nav aria-label="Pagination" className="a11ye-issues-pagination">
        {prevUrl ? <Button asChild variant="outline" className="min-h-11"><a href={prevUrl}>Previous page</a></Button> : <Button type="button" variant="outline" className="min-h-11" disabled>Previous page</Button>}
        {pages.map((number, index) => <span key={number} className="a11ye-issues-page-link">
            {index > 0 && number - pages[index - 1] > 1 && <span aria-hidden="true">…</span>}
            {number === page ? <span className="a11ye-issues-current-page" aria-current="page"><span className="sr-only">Page </span>{number}</span> : <Button asChild variant="outline" className="min-h-11"><a href={pageUrl(number)} aria-label={`Page ${number}`}>{number}</a></Button>}
        </span>)}
        {nextUrl ? <Button asChild variant="outline" className="min-h-11"><a href={nextUrl}>Next page</a></Button> : <Button type="button" variant="outline" className="min-h-11" disabled>Next page</Button>}
    </nav>;
}

export function IssuesScreen({ data }: { data: IssuesData }) {
    const { configured, links, formAction, filters, prevUrl, nextUrl, result } = data;
    const filtered = Object.values(filters).some(Boolean);
    const list = result?.data;
    const historyDescriptionId = useId();
    return <div className="a11ye-content a11ye-issues">
        <header className="a11ye-issues-heading">
            <h1>Issues</h1>
            <p>Open and in-progress issues for the selected property.{result?.fetchedAt != null && <> · Fetched {new Date(result.fetchedAt * 1000).toLocaleString()}</>}</p>
        </header>
        {!configured ? <NotConfigured settingsUrl={links.settings} /> : <>
            {list && <div className="a11ye-issues-summary">
                <section className="a11ye-issues-summary-card a11ye-issues-total"><h2>Matching issues</h2><p>{list.meta.total}</p><span>{label(filters.status) || 'Open and in progress'}</span></section>
                <section className="a11ye-issues-summary-card"><h2>Page</h2><p>{list.meta.page}</p><span>of {Math.max(1, list.meta.last_page)}</span></section>
                <section className="a11ye-issues-summary-card a11ye-issues-notice"><h2>Status changes</h2><StatusHistoryNotice id={historyDescriptionId} /><p>Absence from a rescan never marks an issue resolved.</p></section>
            </div>}
            {!list && <StatusHistoryNotice id={historyDescriptionId} />}
            <Section title="Filter issues">
                <form method="get" action={formAction} role="search" aria-label="Filter issues" className="a11ye-issues-filters">
                    <input type="hidden" name="page" value="a11yengine-issues" />
                    {filters.page_url && <input type="hidden" name="page_url" value={filters.page_url} />}
                    <div className="a11ye-issues-search"><Label htmlFor="a11ye-search">Search</Label><Input className="h-11" type="search" id="a11ye-search" name="a11ye_search" maxLength={100} defaultValue={filters.search} /></div>
                    <div><Label htmlFor="a11ye-severity">Severity</Label><NativeSelect id="a11ye-severity" name="severity" className="h-11" defaultValue={filters.severity}>
                        <NativeSelectOption value="">All severities</NativeSelectOption>
                        {['critical', 'high', 'medium', 'low'].map(value => <NativeSelectOption key={value} value={value}>{label(value)}</NativeSelectOption>)}
                    </NativeSelect></div>
                    <div><Label htmlFor="a11ye-status">Status</Label><NativeSelect id="a11ye-status" name="status" className="h-11" defaultValue={filters.status}>
                        <NativeSelectOption value="">Open and in progress</NativeSelectOption>
                        <NativeSelectOption value="open">Open</NativeSelectOption>
                        <NativeSelectOption value="in_progress">In progress</NativeSelectOption>
                    </NativeSelect></div>
                    <Button type="submit" className="min-h-11">Apply filters</Button>
                    {filtered && <Button asChild variant="outline" className="min-h-11"><a href={links.issues}>Clear filters</a></Button>}
                </form>
                {filters.page_url && <p className="text-sm break-all">Showing issues for {filters.page_url}</p>}
            </Section>
            {result && <Section title="Results">
                {(result.error || result.staleError) && <ResultStatus result={result} showMetadata={false} />}
                {list && <>
                    <p className="text-sm">{list.meta.total} matching {list.meta.total === 1 ? 'issue' : 'issues'}. Page {list.meta.page} of {Math.max(1, list.meta.last_page)}.</p>
                    {list.data.length ? <IssueTable issues={list.data} historyDescriptionId={historyDescriptionId} /> : <p className="text-sm">No issues match on this page. This does not confirm that the site is accessible.</p>}
                    {list.data.some(issue => issue.last_check && !issue.last_check.detected) && <p className="text-sm text-muted-foreground">"Not detected" may mean that scan used different checks. Verify the fix before closing an issue.</p>}
                    <Pagination page={list.meta.page} lastPage={list.meta.last_page} prevUrl={prevUrl} nextUrl={nextUrl} />
                </>}
            </Section>}
        </>}
    </div>;
}
