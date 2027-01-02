import { Badge } from '@/components/ui/badge';
import { CheckIcon, ClockIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ClusterList, ContentList, Insight, PriorityList } from '@/components/insights';
import { ClusterShare, ReadingDistribution, highestRiskCluster } from '@/components/report-charts';
import { Message, MismatchWarning, NotConfigured, ResultStatus, ScreenHeader, Section, formatDate, label } from '@/components/view-parts';
import type { OverviewData, ReadResult, ReportData, ScanItem } from '@/types';

const severities = ['critical', 'high', 'medium', 'low'] as const;

function LegacyOverview({ data }: { data: OverviewData }) {
    const { connection, risk, scans, priorities, clusters, content, links } = data;
    const selected = connection.propertyId && connection.propertySlug;
    const scanItems = scans?.data?.data ?? [];
    const completed = scanItems.find(scan => scan.status === 'completed' && scan.scope === 'site');
    const active = scanItems.some(scan => scan.active);
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Overview">A summary of the selected property’s accessibility data.</ScreenHeader>
        {!selected && <NotConfigured settingsUrl={links.settings} />}
        <MismatchWarning mismatch={data.urlMismatch} />
        {scans && <Section title="Scan status"><ResultStatus result={scans} />{scans.data && <>
            {active && <Message>A scan is queued or running; results are not yet updated.</Message>}
            {scanItems.some(scan => scan.stalled) && !active && <Message>A recent scan appears stalled. <a href={links.scans}>Check Scans</a>.</Message>}
            {scanItems[0]?.status === 'failed' && <Message error>The latest scan failed. <a href={links.scans}>Check Scans</a>.</Message>}
            <p className="text-sm">{completed ? `Last completed site scan: ${formatDate(completed.completed_at)}, ${completed.pages_scanned ?? 'an unknown number of'} pages scanned.` : 'No completed site scan appears in recent history.'} <a href={links.scans}>View scan history</a></p>
        </>}</Section>}
        {risk && <Section title="Active issues by severity"><ResultStatus result={risk} />{risk.data && <>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">{Object.entries(risk.data.issue_counts).filter(([name]) => [...severities, 'total'].includes(name)).map(([name, count]) => <div key={name} className="border p-3">
                <dt className="text-sm text-muted-foreground">{label(name)}</dt>
                <dd className="text-xl font-semibold"><a className="inline-block min-h-6 min-w-6" href={severities.some(severity => severity === name) ? `${links.issues}&severity=${name}` : links.issues}>{count}<span className="sr-only"> {name === 'total' ? 'active issues' : `${name} issues`}</span></a></dd>
            </div>)}</dl>
            <p className="text-sm text-muted-foreground">Property-wide active issue counts are current when generated; they do not establish scan coverage or accessibility conformance.</p>
        </>}</Section>}
        {priorities && <Section title="Recommended next fixes"><Insight title="Top priorities" level={3} result={priorities} empty="The latest report lists no priorities.">{items => <PriorityList items={items.slice(0, 5)} />}</Insight><p><a href={links.priorities}>View all risk priorities</a></p></Section>}
        {clusters && <Section title="High-impact issue clusters"><Insight title="Largest clusters" level={3} result={clusters} empty="The latest report lists no clusters.">{items => <ClusterList items={[...items].sort((a, b) => b.active_issue_count - a.active_issue_count).slice(0, 3)} />}</Insight><p><a href={links.clusters}>View all issue clusters</a></p></Section>}
        {content && <Section title="Content tasks"><Insight title="Suggestions for writers" level={3} result={content} empty="The latest report has no content suggestions.">{items => <ContentList items={items.slice(0, 5)} />}</Insight><p><a href={links.content}>View the full content audit</a></p></Section>}
        {selected && <Section title="Selected property"><p>Selected property: <Badge variant="secondary">{connection.propertySlug}</Badge> (ID {connection.propertyId}). <a href={links.settings}>Change in Settings</a></p><p><a href={links.issues}>Search and filter every active issue</a></p></Section>}
    </div>;
}

function ResultWarning<T>({ result }: { result: ReadResult<T> | null }) {
    if (!result) return null;
    return <>
        {result.error && <p className="a11ye-overview-error" role="alert">{result.error}</p>}
        {result.staleError && <p className="a11ye-overview-error" role="alert">Refresh failed: {result.staleError} Showing stale cached data.</p>}
    </>;
}

function ReportState<T extends { items: unknown[] }>({ result }: { result: ReportData<T> | null }) {
    if (!result) return <p>Report data is unavailable.</p>;
    const report = result.data?.report;
    const status = result.data?.attempt?.status;
    return <>
        <ResultWarning result={result} />
        {(status === 'pending' || status === 'processing') && <p>A new report is being generated.{report ? ' The previous report is shown.' : ''}</p>}
        {status === 'failed' && <p role="alert">The latest report generation failed.{report ? ' The previous report is shown.' : ''}</p>}
        {!result.data && !result.error && <p>Report data is unavailable.</p>}
        {result.data && !report && status !== 'pending' && status !== 'processing' && status !== 'failed' && <p>No report has been generated yet.</p>}
        {report?.truncated && <p className="a11ye-overview-meta">The report is truncated.</p>}
    </>;
}

function StatusPill({ status }: { status: string }) {
    const ready = status === 'Ready' || status === 'Done';
    return <span className={`a11ye-overview-pill${ready ? ' a11ye-overview-pill-ready' : ''}`}>
        {ready ? <CheckIcon aria-hidden="true" /> : (status === 'Queued' || status === 'Generating' || status === 'In progress') ? <ClockIcon aria-hidden="true" /> : null}{status}
    </span>;
}

function reportStatus(result: ReportData<{ items: unknown[] }> | null) {
    if (!result?.data || result.error) return 'Unavailable';
    if (result.staleError) return 'Stale';
    const status = result.data.attempt?.status;
    if (status === 'pending') return 'Queued';
    if (status === 'processing') return 'Generating';
    if (status === 'failed') return 'Failed';
    return result.data.report ? 'Ready' : 'No report';
}

function ScanTable({ scans }: { scans: ScanItem[] }) {
    return <Table containerLabel="Scrollable property scan history">
        <TableCaption>Recent completed property scans</TableCaption>
        <TableHeader><TableRow><TableHead scope="col">Scan</TableHead><TableHead scope="col">Completed</TableHead><TableHead scope="col">Issues found</TableHead><TableHead scope="col">Pages scanned</TableHead></TableRow></TableHeader>
        <TableBody>{scans.map(scan => <TableRow key={scan.id}>
            <TableHead scope="row">{scan.id}</TableHead>
            <TableCell>{formatDate(scan.completed_at)}</TableCell>
            <TableCell>{scan.total_violations ?? 'Not available'}</TableCell>
            <TableCell>{scan.pages_scanned ?? 'Not available'}</TableCell>
        </TableRow>)}</TableBody>
    </Table>;
}

function ScanChart({ scans }: { scans: ScanItem[] }) {
    const points = scans.map((scan, index) => ({
        scan,
        x: (index + .5) * 100 / scans.length,
    }));
    const maximum = Math.max(1, ...scans.map(scan => scan.total_violations ?? 0));
    const maximumPages = Math.max(1, ...scans.map(scan => scan.pages_scanned ?? 0));
    const labelInterval = Math.ceil(scans.length / 8);
    const y = (count: number) => 90 - count / maximum * 75;
    return <figure className="a11ye-overview-chart">
        <figcaption>Issues found in recent completed property scans, oldest to newest. See the table for exact values.</figcaption>
        <div className="a11ye-overview-chart-plot" aria-hidden="true">
        <div className="a11ye-overview-chart-axis">{[1, .75, .5, .25, 0].map(fraction => <span key={fraction}>{(maximum * fraction).toLocaleString()}</span>)}</div>
        <div className="a11ye-overview-chart-graph"><svg viewBox="0 0 100 100" preserveAspectRatio="none">
            {points.slice(1).map((point, index) => {
                const previous = points[index];
                if (previous.scan.total_violations === null || point.scan.total_violations === null) return null;
                return <polygon key={`area-${point.scan.id}`} points={`${previous.x},90 ${previous.x},${y(previous.scan.total_violations)} ${point.x},${y(point.scan.total_violations)} ${point.x},90`} fill="#e0f2fe" />;
            })}
            {[15, 33.75, 52.5, 71.25, 90].map(position => <line key={position} x1="0" x2="100" y1={position} y2={position} stroke="#e2e8f0" strokeWidth=".3" />)}
            {points.slice(1).map((point, index) => {
                const previous = points[index];
                if (previous.scan.total_violations === null || point.scan.total_violations === null) return null;
                return <line key={point.scan.id} x1={previous.x} y1={y(previous.scan.total_violations)} x2={point.x} y2={y(point.scan.total_violations)} stroke="#0284c7" strokeWidth="2" vectorEffect="non-scaling-stroke" />;
            })}
        </svg>{points.map((point, index) => point.scan.total_violations === null ? null : <span key={point.scan.id} className={`a11ye-chart-point${index === points.length - 1 ? ' a11ye-chart-point-last' : ''}`} style={{ left: `${point.x}%`, top: `${y(point.scan.total_violations)}%` }} />)}</div>
        </div>
        <div className="a11ye-overview-chart-pages" aria-hidden="true">
            <p>Pages scanned</p>
            <div className="a11ye-overview-chart-bars" style={{ gridTemplateColumns: `repeat(${scans.length}, minmax(0, 1fr))` }}>
                {scans.map((scan, index) => <div key={scan.id}>
                    <span>{scan.pages_scanned ?? '—'}</span>
                    <span className="a11ye-overview-chart-bar" style={{ height: `${(scan.pages_scanned ?? 0) / maximumPages * 28}px` }} />
                    <span>{index % labelInterval === 0 ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' }).format(new Date(scan.completed_at ?? '')) : '\u00a0'}</span>
                </div>)}
            </div>
        </div>
    </figure>;
}

export function Overview({ data }: { data: OverviewData }) {
    const { connection, risk, scans, priorities, clusters, content, links } = data;
    if (!connection.propertyId || !connection.propertySlug || !risk?.data) return <LegacyOverview data={data} />;

    const counts = risk.data.issue_counts;
    const recentScans = scans?.data?.data ?? [];
    const completedScans = recentScans.filter(scan => scan.scope === 'site' && scan.status === 'completed');
    const datesKnown = completedScans.every(scan => scan.completed_at && Number.isFinite(Date.parse(scan.completed_at)));
    if (datesKnown) completedScans.sort((a, b) => Date.parse(b.completed_at ?? '') - Date.parse(a.completed_at ?? ''));
    const latestScan = datesKnown ? completedScans[0] : undefined;
    const chartScans = completedScans.filter(scan => scan.completed_at && Number.isFinite(Date.parse(scan.completed_at)))
        .sort((a, b) => Date.parse(a.completed_at ?? '') - Date.parse(b.completed_at ?? ''));
    const chartable = chartScans.some(scan => scan.total_violations !== null);
    const priorityReport = priorities?.data?.report;
    const clusterReport = clusters?.data?.report;
    const contentReport = content?.data?.report;
    const firstPriority = priorityReport?.items.reduce<(typeof priorityReport.items)[number] | null>((first, item) => !first || item.rank < first.rank ? item : first, null);
    const largestCluster = highestRiskCluster(clusterReport?.items ?? []);
    const activeScans = recentScans.filter(scan => scan.active);
    const scanStatus = !scans?.data ? 'Scan status unavailable'
        : scans.staleError ? 'Cached scan status may have changed'
            : recentScans.some(scan => scan.stalled) ? 'A recent scan may be stalled'
                : activeScans.length ? `${activeScans.length} scan${activeScans.length === 1 ? '' : 's'} queued or running`
                    : recentScans[0]?.status === 'failed' ? 'Latest scan failed' : 'No active scans in recent history';
    const scanPill = !scans?.data || scans.error ? 'Unavailable' : scans.staleError ? 'Stale'
        : recentScans.some(scan => scan.stalled) ? 'Stalled' : activeScans.length ? 'In progress'
            : recentScans[0]?.status === 'failed' ? 'Failed' : latestScan ? 'Done' : 'Unavailable';

    return <div className="a11ye-content a11ye-overview">
        <div className="a11ye-overview-heading">
            <div><h1>Accessibility overview</h1><p>{connection.propertySlug} · {latestScan ? `Last property scan ${formatDate(latestScan.completed_at)}` : 'Last completed property scan not available'}</p></div>
            <p className="a11ye-overview-status">{scanStatus}</p>
        </div>
        <MismatchWarning mismatch={data.urlMismatch} />
        <div className="a11ye-overview-summary">
            <Card className="a11ye-overview-card a11ye-overview-active">
                <h2>Active issues</h2>
                <p className="a11ye-overview-total">{counts.total === null || counts.total === undefined ? <><span aria-hidden="true">—</span><span className="sr-only">Not available</span></> : <a href={links.issues}>{counts.total}<span className="sr-only"> active issues</span></a>}</p>
                <p>Open and in progress</p>
                <dl>{severities.map(severity => <div key={severity}><dt>{label(severity)}</dt><dd>{counts[severity] === null || counts[severity] === undefined ? <><span aria-hidden="true">—</span><span className="sr-only">Not available</span></> : <a href={`${links.issues}&severity=${severity}`}>{counts[severity]}<span className="sr-only"> {severity} issues</span></a>}</dd></div>)}</dl>
                {severities.some(severity => counts[severity] === undefined || counts[severity] === null) && <p>Severity totals were not provided.</p>}
                <p>Counts are current when generated; scan coverage is unknown.</p>
                <ResultWarning result={risk} />
                <a href={links.issues}>View all issues</a>
            </Card>
            <div className="a11ye-overview-summary-side">
                <div className="a11ye-overview-stats">
                    <Card className="a11ye-overview-card a11ye-overview-stat">
                        <h2>{latestScan ? `Found in scan ${latestScan.id}` : 'Latest property scan'}</h2>
                        <p className="a11ye-overview-number">{latestScan?.total_violations ?? '—'}</p>
                        <p>{latestScan?.pages_scanned === null || latestScan?.pages_scanned === undefined ? 'Pages scanned unavailable' : `${latestScan.pages_scanned} pages scanned`}</p>
                        <ResultWarning result={scans} /><a href={links.scans}>View scans</a>
                    </Card>
                    <Card className="a11ye-overview-card a11ye-overview-stat">
                        <h2>Issue clusters</h2><p className="a11ye-overview-number">{clusterReport ? clusterReport.items.length : '—'}</p>
                        <p>{clusterReport ? `${clusterReport.truncated ? 'At least ' : ''}${clusterReport.items.length} listed ${clusterReport.items.length === 1 ? 'cluster' : 'clusters'}` : 'Report unavailable'}</p>
                        <ResultWarning result={clusters} />
                        <a href={links.clusters}>View clusters</a>
                    </Card>
                    <Card className="a11ye-overview-card a11ye-overview-stat">
                        <h2>Content suggestions</h2><p className="a11ye-overview-number">{contentReport ? contentReport.items.length : '—'}</p>
                        <p>{contentReport ? `${contentReport.pages_analyzed} pages analyzed${contentReport.truncated ? '; suggestions truncated' : ''}` : 'Report unavailable'}</p>
                        <ResultWarning result={content} />
                        <a href={links.content}>View audit</a>
                    </Card>
                </div>
                <Card className="a11ye-overview-card a11ye-overview-warning">
                    <span className="a11ye-overview-warning-icon" aria-hidden="true">!</span>
                    <div><h2>Page matching</h2>
                    <p>{data.urlMismatch ? 'The property and site addresses differ. Issues may not match pages on this site.' : 'Page matching results are available in Settings diagnostics.'}</p></div>
                    <a href={links.settings}>Check diagnostics</a>
                </Card>
            </div>
        </div>

        <Card className="a11ye-overview-card a11ye-overview-history">
            <div className="a11ye-overview-card-heading"><h2>Scan history</h2><a href={links.scans}>View scans</a></div>
            <p>Recent completed property scans, up to 20 recent scans overall.</p>
            <ResultWarning result={scans} />
            {completedScans.length ? <>
                {latestScan && <p className="a11ye-overview-strong">{formatDate(latestScan.completed_at)}: {latestScan.total_violations ?? 'unknown'} issues found on {latestScan.pages_scanned ?? 'an unknown number of'} pages (scan {latestScan.id})</p>}
                {chartable ? <><ScanChart scans={chartScans} />{chartScans.length < completedScans.length && <p>Scans without valid completion dates are omitted from the chart.</p>}</> : <p>A chart needs at least one completed scan with a completion date and an issue total.</p>}
                {!datesKnown && <p>Some completion dates are unavailable, so the latest scan cannot be determined.</p>}
                <p className="a11ye-overview-meta">A lower count does not mean issues are fixed. Check pages scanned and scan settings before comparing.</p>
                <div className="a11ye-overview-history-wide"><details><summary>View as table</summary><ScanTable scans={completedScans} /></details></div>
                <div className="a11ye-overview-history-narrow"><ScanTable scans={completedScans} /></div>
            </> : <p>{scans?.data ? 'No completed property scans appear in recent history.' : 'Scan history is unavailable.'}</p>}
        </Card>

        <div className="a11ye-overview-insights">
            <Card className="a11ye-overview-card a11ye-overview-fix">
                <div className="a11ye-overview-card-heading"><h2>Fix first</h2>{firstPriority?.quick_win && <Badge>Quick win</Badge>}</div>
                <ReportState result={priorities} />
                {firstPriority ? <>
                    <h3>{firstPriority.title}</h3>
                    <div className="a11ye-overview-badges">{firstPriority.severity && <Badge variant="secondary">{label(firstPriority.severity)}</Badge>}{firstPriority.effort && <Badge variant="secondary">Effort: {label(firstPriority.effort)}</Badge>}{firstPriority.issue?.wcag_criteria && <Badge variant="secondary">WCAG {firstPriority.issue.wcag_criteria}</Badge>}</div>
                    <p className="a11ye-overview-total">{firstPriority.active_page_count}</p><p>{firstPriority.active_page_count === 1 ? 'page' : 'pages'} affected by this rule in the report</p>
                    <p>AI suggestion, ranked {firstPriority.rank}: review before acting.</p>
                    <p className="a11ye-overview-meta">Stored locations come from a past scan. The page may have changed since then.</p>
                    <div className="a11ye-overview-buttons">{firstPriority.issue?.previewUrl && <Button asChild><a href={firstPriority.issue.previewUrl}>Preview locations</a></Button>}<Button asChild variant="outline"><a href={links.priorities}>View priorities</a></Button></div>
                </> : priorityReport && <p>The latest report lists no priorities. This does not confirm the site is accessible.</p>}
            </Card>
            <div className="a11ye-overview-insight-side">
                <Card className="a11ye-overview-card">
                    <h2>Highest-risk cluster</h2><ReportState result={clusters} />
                    {largestCluster ? <>
                        <h3>{largestCluster.name}</h3>
                        <div className="a11ye-overview-badges">{largestCluster.severity && <Badge variant="secondary">{label(largestCluster.severity)}</Badge>}{largestCluster.priority && <Badge variant="secondary">Priority: {label(largestCluster.priority)}</Badge>}{largestCluster.owner && <Badge variant="secondary">Owner: {label(largestCluster.owner)}</Badge>}</div>
                        <ClusterShare item={largestCluster} risk={risk} stale={Boolean(clusters?.staleError)} />
                        <p>{largestCluster.active_issue_count} active {largestCluster.active_issue_count === 1 ? 'issue' : 'issues'} across {largestCluster.active_page_count} {largestCluster.active_page_count === 1 ? 'page' : 'pages'} in the report.</p>
                        <Button asChild><a href={links.clusters}>View clusters</a></Button>
                    </> : clusterReport && <p>The latest report lists no clusters.</p>}
                </Card>
                <div className="a11ye-overview-insight-bottom">
                    <Card className="a11ye-overview-card">
                        <div className="a11ye-overview-card-heading"><h2>Reading level</h2><a href={links.content}>View audit</a></div>
                        <ReportState result={content} />
                        {contentReport && <><p className="a11ye-overview-reading">{contentReport.avg_reading_level ?? 'Not available'}</p><p>{contentReport.pages_analyzed} pages analyzed</p><p>{contentReport.avg_reading_time_seconds === null ? 'Average reading time unavailable' : `${contentReport.avg_reading_time_seconds} seconds average read`}</p><ReadingDistribution metrics={contentReport.reading_metrics} /></>}
                    </Card>
                    <Card className="a11ye-overview-card a11ye-overview-reports">
                        <h2>Scans and reports</h2>
                        <ul role="list">
                            <li><div><a href={links.scans}>Property scans</a><span>{latestScan ? `Completed ${formatDate(latestScan.completed_at)}` : datesKnown ? 'No completed scan in recent history' : 'Latest completion date unavailable'}</span></div><StatusPill status={scanPill} /></li>
                            {([{ name: 'Issue clusters', url: links.clusters, result: clusters }, { name: 'Risk priorities', url: links.priorities, result: priorities }, { name: 'Content audit', url: links.content, result: content }]).map(({ name, url, result }) => {
                                const report = result?.data?.report;
                                return <li key={name}><div><a href={url}>{name}</a><span>{report ? `Generated ${formatDate(report.generated_at)}` : 'Report unavailable'}</span></div><StatusPill status={reportStatus(result)} /></li>;
                            })}
                        </ul>
                        <p>Reports may not reflect later changes.</p>
                    </Card>
                </div>
            </div>
        </div>
    </div>;
}
