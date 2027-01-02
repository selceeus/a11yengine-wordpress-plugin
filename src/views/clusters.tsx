import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { owners } from '@/components/insights';
import { Button } from '@/components/ui/button';
import { ClusterShare, highestRiskCluster } from '@/components/report-charts';
import { Issues, Report, label } from '@/components/view-parts';
import type { ClusterItem, ClustersData, ClustersReport } from '@/types';

type Selection = { report: ClustersReport; index: number };
type FocusTarget = 'heading' | 'list' | 'issues' | null;

function ClusterBadges({ item, variant = 'list' }: { item: ClusterItem; variant?: 'list' | 'summary' | 'detail' }) {
    return <div className={`a11ye-clusters-badges a11ye-clusters-badges-${variant}`}>
        <span className={variant === 'list' ? '' : `a11ye-issues-severity a11ye-issues-severity-${item.severity}`}>Severity: {label(item.severity) || 'Not available'}</span>
        <span>Priority: {label(item.priority) || 'Not available'}</span>
        {variant === 'summary' && <span>Owner: {item.owner ? owners[item.owner] : 'Not available'}</span>}
        {variant === 'detail' && item.wcag_criteria.map(criterion => <span key={criterion}>WCAG {criterion}</span>)}
    </div>;
}

export function Clusters({ data }: { data: ClustersData }) {
    const report = data.result?.data?.report ?? null;
    const [selection, setSelection] = useState<Selection | null>(null);
    const [showIssues, setShowIssues] = useState(false);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const issueButtonRef = useRef<HTMLButtonElement>(null);
    const listButtons = useRef(new Map<number, HTMLButtonElement>());
    const returnIndex = useRef(0);
    const focusTarget = useRef<FocusTarget>(null);
    const selected = selection && selection.report === report ? report.items[selection.index] : null;

    useEffect(() => {
        if (selection && selection.report !== report) {
            focusTarget.current = 'heading';
            setSelection(null);
            setShowIssues(false);
        }
    }, [report, selection]);

    useLayoutEffect(() => {
        if (focusTarget.current === 'heading') headingRef.current?.focus();
        if (focusTarget.current === 'issues') issueButtonRef.current?.focus();
        if (focusTarget.current === 'list') listButtons.current.get(returnIndex.current)?.focus();
        focusTarget.current = null;
    }, [selection, showIssues]);

    function openCluster(nextReport: ClustersReport, index: number) {
        focusTarget.current = 'heading';
        setShowIssues(false);
        setSelection({ report: nextReport, index });
    }

    function backToList() {
        if (selection) returnIndex.current = selection.index;
        focusTarget.current = 'list';
        setShowIssues(false);
        setSelection(null);
    }

    function backToDetails() {
        focusTarget.current = 'issues';
        setShowIssues(false);
    }

    return <div className="a11ye-content a11ye-clusters">
        {selected && <div className="a11ye-clusters-navigation">
            {showIssues && <Button type="button" variant="outline" className="min-h-11" onClick={backToDetails}>Back to cluster details</Button>}
            <Button type="button" variant="outline" className="min-h-11" onClick={backToList}>{showIssues ? 'All clusters' : 'Back to all clusters'}</Button>
        </div>}
        <header className="a11ye-clusters-heading">
            <h1 ref={headingRef} tabIndex={-1}>{selected ? (showIssues ? `Active issues (${selected.issues.length}${selected.issues_truncated ? ` of ${selected.active_issue_count}` : ''} shown)` : selected.name) : 'Issue Clusters'}</h1>
            <p>{selected ? (showIssues ? selected.name : 'Suspected components and fixes are AI suggestions.') : 'Related issues that may share a cause. Suspected components and fixes are AI suggestions.'}</p>
        </header>
        <Report data={data} name="issue clusters">{currentReport => {
            if (selected) {
                if (showIssues) {
                    return <section className="a11ye-clusters-card">
                        {selected.issues_truncated && <p>Only the first {selected.issues.length} active {selected.issues.length === 1 ? 'issue is' : 'issues are'} included in this report.</p>}
                        {selected.issues.length ? <Issues issues={selected.issues} caption={`Active issues in ${selected.name}`} compact /> : <p>No active issues were included for this cluster.</p>}
                    </section>;
                }
                return <>
                    <ClusterBadges item={selected} variant="detail" />
                    <div className="a11ye-clusters-stats">
                        <section className="a11ye-clusters-card a11ye-clusters-dark"><h2>Active issues</h2><p className="a11ye-clusters-stat-number">{selected.active_issue_count}</p><p>In this cluster</p><ClusterShare item={selected} risk={data.risk ?? null} stale={Boolean(data.result?.staleError)} /></section>
                        <section className="a11ye-clusters-card"><h2>Pages affected</h2><p className="a11ye-clusters-stat-number">{selected.active_page_count}</p></section>
                        <section className="a11ye-clusters-card"><h2>No longer active</h2><p className="a11ye-clusters-stat-number">{selected.resolved_issue_count}</p>{selected.missing_issue_count > 0 && <p>{selected.missing_issue_count} issues missing from current data.</p>}</section>
                    </div>
                    <div className="a11ye-clusters-detail">
                        <section className="a11ye-clusters-card">
                            <h2>Recommended fix</h2><span className="a11ye-clusters-pill">AI suggestion: review before acting</span>
                            <p>{selected.recommended_fix || 'Not available'}</p>
                            {selected.notes && <p className="a11ye-clusters-muted">{selected.notes}</p>}
                            <Button ref={issueButtonRef} type="button" className="min-h-11" onClick={() => { focusTarget.current = 'heading'; setShowIssues(true); }}>View active issues ({selected.active_issue_count})</Button>
                        </section>
                        <section className="a11ye-clusters-card a11ye-clusters-highlight">
                            <h2>Suggested owner</h2><p className="a11ye-clusters-owner">{selected.owner ? owners[selected.owner] : 'Not available'}</p>
                            <h2>Suspected component</h2><p>{selected.suspected_component || 'Not available'}</p>
                        </section>
                    </div>
                </>;
            }
            const largest = highestRiskCluster(currentReport.items)!;
            return <>
                <div className="a11ye-clusters-summary">
                    <section className="a11ye-clusters-card a11ye-clusters-dark">
                        <h2>Clusters</h2><p className="a11ye-clusters-total">{currentReport.items.length}</p>
                        <p>{currentReport.truncated ? 'Listed clusters, from' : 'From'} {currentReport.issues_analyzed} analyzed issues. Counts reflect issue status when fetched.</p>
                    </section>
                    <section className="a11ye-clusters-card a11ye-clusters-highlight">
                        <div className="a11ye-clusters-feature-heading"><h2>Highest-risk cluster</h2><span className="a11ye-clusters-pill">Start here</span></div><h3>{largest.name}</h3>
                        <ClusterBadges item={largest} variant="summary" />
                        <ClusterShare item={largest} risk={data.risk ?? null} stale={Boolean(data.result?.staleError)} />
                        <p className="a11ye-chart-note">From listed clusters, ordered by severity, priority, then active issue count.</p>
                    </section>
                </div>
                <div className="a11ye-clusters-grid">
                    {currentReport.items.map((item, index) => <article key={index} className="a11ye-clusters-card">
                        <ClusterBadges item={item} />
                        <h2>{item.name}</h2>
                        <dl className="a11ye-clusters-counts"><div><dt>Active issues</dt><dd>{item.active_issue_count}</dd></div><div><dt>Pages</dt><dd>{item.active_page_count}</dd></div></dl>
                        <Button ref={element => { if (element) listButtons.current.set(index, element); else listButtons.current.delete(index); }} type="button" variant="outline" className="min-h-11" onClick={() => openCluster(currentReport, index)}>View cluster<span className="sr-only"> {item.name}</span></Button>
                    </article>)}
                </div>
            </>;
        }}</Report>
    </div>;
}
