import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { IssueStatus, StatusHistoryNotice } from '@/components/issue-status';
import { Button } from '@/components/ui/button';
import { IssueLinks, Report, label } from '@/components/view-parts';
import type { PrioritiesData, PrioritiesReport, PriorityItem } from '@/types';

type Selection = { report: PrioritiesReport; index: number };

function PriorityBadges({ item }: { item: PriorityItem }) {
    return <div className="a11ye-clusters-badges">
        <span className={`a11ye-issues-severity a11ye-issues-severity-${item.severity}`}>Severity: {label(item.severity) || 'Not available'}</span>
        <span>Effort: {label(item.effort) || 'Not available'}</span>
        {item.quick_win && <span className="a11ye-priorities-quick-win">Quick win</span>}
        {item.issue?.wcag_criteria && <span>Example issue WCAG: {item.issue.wcag_criteria}</span>}
    </div>;
}

export function Priorities({ data }: { data: PrioritiesData }) {
    const report = data.result?.data?.report ?? null;
    const [selection, setSelection] = useState<Selection | null>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const buttons = useRef(new Map<number, HTMLButtonElement>());
    const focusTarget = useRef<'heading' | 'list' | null>(null);
    const returnIndex = useRef(0);
    const historyDescriptionId = useId();
    const selected = selection && selection.report === report ? report.items[selection.index] : null;

    useEffect(() => {
        if (selection && selection.report !== report) {
            focusTarget.current = 'heading';
            setSelection(null);
        }
    }, [report, selection]);

    useLayoutEffect(() => {
        if (focusTarget.current === 'heading') headingRef.current?.focus();
        if (focusTarget.current === 'list') buttons.current.get(returnIndex.current)?.focus();
        focusTarget.current = null;
    }, [selection]);

    function openPriority(currentReport: PrioritiesReport, index: number) {
        focusTarget.current = 'heading';
        setSelection({ report: currentReport, index });
    }

    function backToList() {
        if (selection) returnIndex.current = selection.index;
        focusTarget.current = 'list';
        setSelection(null);
    }

    function recommendation(item: PriorityItem, currentReport: PrioritiesReport, index: number, featured = false) {
        return <article key={index} className={`a11ye-clusters-card${featured ? ' a11ye-clusters-highlight a11ye-priorities-featured' : ''}`}>
            <h2>Rank {item.rank}</h2>
            <h3>{item.title}</h3>
            <PriorityBadges item={item} />
            <p><strong className="a11ye-priorities-page-count">{item.rule_key ? item.active_page_count : 'Not available'}</strong> pages currently affected by this rule</p>
            <Button ref={element => { if (element) buttons.current.set(index, element); else buttons.current.delete(index); }} type="button" className="min-h-11" onClick={() => openPriority(currentReport, index)}>View recommendation<span className="sr-only"> {item.rank}: {item.title}</span></Button>
        </article>;
    }

    return <div className="a11ye-content a11ye-clusters a11ye-priorities">
        {selected && <div className="a11ye-clusters-navigation"><Button type="button" variant="outline" className="min-h-11" onClick={backToList}>Back to all priorities</Button></div>}
        <header className="a11ye-clusters-heading">
            <h1 ref={headingRef} tabIndex={-1}>{selected ? `${selected.rank}. ${selected.title}` : 'Risk Priorities'}</h1>
            {!selected && <p>AI-suggested order for remediation work. Review each recommendation before acting on it.</p>}
        </header>
        <Report data={data} name="risk priorities">{currentReport => {
            if (selected) {
                return <>
                    <PriorityBadges item={selected} />
                    <div className="a11ye-priorities-reason">
                        <section className="a11ye-clusters-card a11ye-clusters-highlight">
                            <h2>Why this is ranked {selected.rank}</h2>
                            <p>{selected.rationale || 'Not available'}</p>
                            <span className="a11ye-clusters-pill">AI suggestion: review before acting</span>
                        </section>
                        <section className="a11ye-clusters-card a11ye-clusters-dark">
                            <h2>Pages currently affected</h2>
                            <p className="a11ye-clusters-stat-number">{selected.rule_key ? selected.active_page_count : 'Not available'}</p>
                            <p>By this rule, when fetched</p>
                        </section>
                    </div>
                    <div className="a11ye-clusters-stats">
                        <section className="a11ye-clusters-card"><h2>Rule</h2><p>{selected.rule_key || 'Not available'}</p></section>
                        <section className="a11ye-clusters-card"><h2>User impact</h2><p className="a11ye-priorities-fact">{label(selected.user_impact) || 'Not available'}</p></section>
                        <section className="a11ye-clusters-card"><h2>Compliance importance</h2><p className="a11ye-priorities-fact">{label(selected.compliance_importance) || 'Not available'}</p></section>
                    </div>
                    <div className="a11ye-priorities-details">
                        <section className="a11ye-clusters-card">
                            <h2>Example issue</h2>
                            {selected.issue ? <>
                                <p>Issue {selected.issue.id}: {selected.issue.page_url}</p>
                                <IssueStatus issue={selected.issue} historyDescriptionId={historyDescriptionId} />
                                <IssueLinks issue={selected.issue} />
                                <StatusHistoryNotice id={historyDescriptionId} />
                            </> : <p>Not available</p>}
                        </section>
                        <section className="a11ye-clusters-card">
                            <h2>Affected pages{selected.active_page_count > selected.pages.length && selected.pages.length > 0 ? ` (first ${selected.pages.length})` : ''}</h2>
                            {selected.pages.length > 0 ? <ul className="a11ye-priorities-pages">{selected.pages.map(page => <li key={page.url}>{page.url}{page.editUrl && <> <a className="inline-block min-h-6" href={page.editUrl}>Edit page<span className="sr-only"> {page.url}</span></a></>}</li>)}</ul> : <p>{selected.rule_key ? 'No affected pages were included in this report.' : 'Not available: no rule was supplied.'}</p>}
                        </section>
                    </div>
                </>;
            }
            const ranked = currentReport.items.map((item, index) => ({ item, index })).sort((a, b) => a.item.rank - b.item.rank);
            const [first, ...remaining] = ranked;
            return <>
                <div className="a11ye-clusters-summary">
                    <section className="a11ye-clusters-card a11ye-clusters-dark">
                        <h2>Recommendations</h2><p className="a11ye-clusters-total">{currentReport.items.length}</p>
                        <p>{currentReport.truncated ? 'Listed recommendations, from' : 'From'} {currentReport.issues_analyzed} analyzed issues. Page counts reflect status when fetched.</p>
                    </section>
                    {recommendation(first.item, currentReport, first.index, true)}
                </div>
                {remaining.length > 0 && <div className="a11ye-clusters-grid">{remaining.map(({ item, index }) => recommendation(item, currentReport, index))}</div>}
            </>;
        }}</Report>
    </div>;
}
