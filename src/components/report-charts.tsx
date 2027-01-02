import type { ClusterItem, ContentReport, OverviewData } from '@/types';

export function highestRiskCluster(items: ClusterItem[]): ClusterItem | null {
    const severity = ['critical', 'high', 'medium', 'low'];
    const priority = ['high', 'medium', 'low'];
    const order = (values: string[], value: string | null) => {
        const index = values.indexOf(value ?? '');
        return index < 0 ? values.length : index;
    };
    return [...items].sort((a, b) => order(severity, a.severity) - order(severity, b.severity)
        || order(priority, a.priority) - order(priority, b.priority)
        || b.active_issue_count - a.active_issue_count)[0] ?? null;
}

export function ClusterShare({ item, risk, stale = false }: { item: ClusterItem; risk: OverviewData['risk']; stale?: boolean }) {
    const total = risk?.data?.issue_counts.total;
    const available = !stale && !risk?.error && !risk?.staleError && typeof total === 'number'
        && Number.isSafeInteger(total) && total > 0 && Number.isSafeInteger(item.active_issue_count)
        && item.active_issue_count >= 0 && item.active_issue_count <= total;
    return <figure className="a11ye-cluster-share">
        {available && <div className="a11ye-cluster-share-track" aria-hidden="true"><span style={{ width: `${item.active_issue_count / total * 100}%` }} /></div>}
        <figcaption>{available ? `${item.active_issue_count} of ${total} current active issues across ${item.active_page_count} ${item.active_page_count === 1 ? 'page' : 'pages'}.` : 'Cluster share is unavailable: comparable current active issue totals are not available.'}</figcaption>
        {risk?.error && <p role="alert">{risk.error}</p>}
        {risk?.staleError && <p role="alert">Refresh failed: {risk.staleError} The property total is stale.</p>}
    </figure>;
}

type ReadingMetric = ContentReport['reading_metrics'][number];

export function readingGrade(level: string | null): number | null {
    const match = level?.trim().match(/^grade\s+(\d+)(?:\s*\(flesch-kincaid\))?$/i);
    if (!match) return null;
    const grade = Number(match[1]);
    return Number.isSafeInteger(grade) && grade > 0 ? grade : null;
}

export function ReadingDistribution({ metrics, compact = false }: { metrics: ReadingMetric[]; compact?: boolean }) {
    const buckets = [
        { label: 'Grade 1 to 6', color: '#e0f2fe', count: 0 },
        { label: 'Grade 7 to 8', color: '#bae6fd', count: 0 },
        { label: 'Grade 9 to 10', color: '#38bdf8', count: 0 },
        { label: 'Grade 11 to 12', color: '#0369a1', count: 0 },
        { label: 'Grade 13 and up', color: '#0f172a', count: 0 },
    ];
    let recognized = 0;
    for (const metric of metrics) {
        const grade = readingGrade(metric.reading_level);
        if (grade === null) continue;
        const index = grade <= 6 ? 0 : grade <= 8 ? 1 : grade <= 10 ? 2 : grade <= 12 ? 3 : 4;
        buckets[index].count++;
        recognized++;
    }

    if (!recognized) return <p className="a11ye-chart-note">Reading-level distribution is unavailable for the included metrics.</p>;
    const omitted = metrics.length - recognized;
    const shownBuckets = buckets.filter((bucket, index) => index > 0 || bucket.count > 0);

    return <figure className={`a11ye-reading-distribution${compact ? ' a11ye-reading-distribution-compact' : ''}`}>
        <figcaption>Reading-level distribution for {recognized} included {recognized === 1 ? 'page metric' : 'page metrics'}.</figcaption>
        <div className="a11ye-reading-distribution-bar" aria-hidden="true">
            {shownBuckets.map(bucket => bucket.count > 0 && <span key={bucket.label} style={{ flexGrow: bucket.count, backgroundColor: bucket.color }} />)}
        </div>
        <ul>{shownBuckets.map(bucket => <li key={bucket.label}><span aria-hidden="true" style={{ backgroundColor: bucket.color }} />{bucket.label}: <strong>{bucket.count}</strong></li>)}</ul>
        {omitted > 0 && <p className="a11ye-chart-note">{omitted} included {omitted === 1 ? 'metric has' : 'metrics have'} an unavailable or unrecognized reading level and are excluded.</p>}
        <p className="a11ye-chart-note">Only metrics included in this report are counted.</p>
    </figure>;
}

export function ReadingLevelBar({ level, maximum }: { level: string | null; maximum: number }) {
    const grade = readingGrade(level);
    return <span className="a11ye-reading-level-value">
        <span>{level ?? 'Not available'}</span>
        {grade !== null && maximum > 0 && <span className="a11ye-reading-level-track" aria-hidden="true"><span style={{ width: `${grade / maximum * 100}%` }} /></span>}
    </span>;
}
