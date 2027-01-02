import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { Tabs } from 'radix-ui';
import { ReadingDistribution, ReadingLevelBar, readingGrade } from '@/components/report-charts';
import { Button } from '@/components/ui/button';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CopyButton, Disclosure, IssueLinks, Report, label } from '@/components/view-parts';
import type { ContentData, ContentItem, ContentReport } from '@/types';

const categories: Record<string, string> = {
    alt_text: 'Image alternative text',
    link_text: 'Link text',
    heading_structure: 'Headings',
    form_label: 'Form labels',
    readability: 'Readability',
    video_media: 'Video and media',
};

type Selection = { report: ContentReport; index: number; name: string };

function SuggestionBadges({ item }: { item: ContentItem }) {
    return <div className="a11ye-clusters-badges">
        <span className={`a11ye-issues-severity a11ye-issues-severity-${item.severity}`}>Severity: {label(item.severity) || 'Not available'}</span>
        {item.wcag_criteria && <span>WCAG {item.wcag_criteria}</span>}
    </div>;
}

export function Content({ data }: { data: ContentData }) {
    const report = data.result?.data?.report ?? null;
    const [selection, setSelection] = useState<Selection | null>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const buttons = useRef(new Map<number, HTMLButtonElement>());
    const focusTarget = useRef<'heading' | 'list' | null>(null);
    const returnIndex = useRef(0);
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

    function openSuggestion(currentReport: ContentReport, index: number, name: string) {
        focusTarget.current = 'heading';
        setSelection({ report: currentReport, index, name });
    }

    function backToAudit() {
        if (selection) returnIndex.current = selection.index;
        focusTarget.current = 'list';
        setSelection(null);
    }

    return <div className="a11ye-content a11ye-clusters a11ye-content-audit">
        {selected && <div className="a11ye-clusters-navigation"><Button type="button" variant="outline" className="min-h-11" onClick={backToAudit}>Back to content audit</Button></div>}
        <header className="a11ye-clusters-heading">
            <h1 ref={headingRef} tabIndex={-1}>{selected ? selection?.name : 'Content Audit'}</h1>
            {!selected && <p>AI suggestions for editorial accessibility. Check every suggestion against the page before using it.</p>}
        </header>
        <Report data={data} name="content audit" renderEmpty>{currentReport => {
            if (selected && selection) {
                const context = selected.page_url ? ` for ${selected.page_url}` : '';
                return <>
                    <SuggestionBadges item={selected} />
                    <section className="a11ye-clusters-card">
                        {selected.page_url && <p>{selected.page_url}</p>}
                        {selected.problem && <p>{selected.problem}</p>}
                        {selected.issue ? <IssueLinks issue={selected.issue} /> : selected.page?.editUrl && <p><a className="inline-block min-h-6" href={selected.page.editUrl}>Edit page<span className="sr-only">{context}</span></a></p>}
                    </section>
                    {selected.current_text && <section className="a11ye-clusters-card"><h2>Current text</h2><p>{selected.current_text}</p></section>}
                    <div className="a11ye-content-audit-details">
                        <section className="a11ye-clusters-card a11ye-clusters-highlight">
                            <h2>Suggestion</h2>
                            {selected.suggestion ? <><p>{selected.suggestion}</p><CopyButton text={selected.suggestion} what={`suggestion ${selection.name}${context}`} /></> : <p>Not available</p>}
                            {selected.suggested_alt_text !== null && <div className="space-y-2"><h3 className="font-semibold">Suggested alt text</h3>
                                {selected.suggested_alt_text === '' ? <p>Leave the alt text empty. The image appears to be decorative.</p> : <><p>{selected.suggested_alt_text}</p><CopyButton text={selected.suggested_alt_text} what={`alt text ${selection.name}${context}`} /></>}
                            </div>}
                        </section>
                        <section className="a11ye-clusters-card"><h2>Note for writers</h2><p>{selected.writer_note || 'Not available'}</p></section>
                    </div>
                    {(selected.developer_note || selected.element_html) && <section className="a11ye-clusters-card"><Disclosure label={`Developer details for ${selection.name}`}>
                        {selected.developer_note && <p>{selected.developer_note}</p>}
                        {selected.element_html && <pre className="border p-3 text-sm break-all whitespace-pre-wrap"><code>{selected.element_html}</code></pre>}
                    </Disclosure></section>}
                </>;
            }
            const counts = new Map<string, number>();
            const suggestions = currentReport.items.map((item, index) => {
                const ordinal = (counts.get(item.category) ?? 0) + 1;
                counts.set(item.category, ordinal);
                return { item, index, name: `${categories[item.category] ?? label(item.category) ?? 'Other'} ${ordinal}` };
            });
            const maximumGrade = Math.max(0, ...currentReport.reading_metrics.map(metric => readingGrade(metric.reading_level) ?? 0));
            return <>
                <div className="a11ye-content-audit-summary">
                    <section className="a11ye-clusters-card a11ye-clusters-dark"><h2>Suggestions{currentReport.truncated ? ' shown' : ''}</h2><p className="a11ye-clusters-total">{suggestions.length}</p></section>
                    <section className="a11ye-clusters-card"><h2>Pages analyzed</h2><p className="a11ye-clusters-stat-number">{currentReport.pages_analyzed}</p></section>
                    <section className="a11ye-clusters-card"><h2>Average reading time</h2><p className="a11ye-clusters-stat-number">{currentReport.avg_reading_time_seconds ?? 'Not available'}</p>{currentReport.avg_reading_time_seconds !== null && <p>seconds</p>}</section>
                    <section className="a11ye-clusters-card a11ye-clusters-highlight"><h2>Average reading level</h2><p className="a11ye-content-audit-level">{currentReport.avg_reading_level || 'Not available'}</p><ReadingDistribution metrics={currentReport.reading_metrics} compact /></section>
                </div>
                <Tabs.Root defaultValue="suggestions">
                    <Tabs.List className="a11ye-content-tabs" aria-label="Content audit sections">
                        <Tabs.Trigger value="suggestions" asChild><Button type="button" variant="outline" className="min-h-11">Suggestions ({suggestions.length}{currentReport.truncated ? ' shown' : ''})</Button></Tabs.Trigger>
                        <Tabs.Trigger value="metrics" asChild><Button type="button" variant="outline" className="min-h-11">Reading metrics ({currentReport.reading_metrics.length} shown)</Button></Tabs.Trigger>
                    </Tabs.List>
                    <Tabs.Content value="suggestions" className="a11ye-content-audit-panel">
                        {suggestions.length ? <div className="a11ye-content-audit-suggestions">{suggestions.map(({ item, index, name }) => <article key={index} className="a11ye-clusters-card">
                            <SuggestionBadges item={item} /><h2>{name}</h2>
                            {item.page_url && <p className="a11ye-clusters-muted">{item.page_url}</p>}
                            {item.problem && <p>{item.problem}</p>}
                            <Button ref={element => { if (element) buttons.current.set(index, element); else buttons.current.delete(index); }} type="button" className="min-h-11" onClick={() => openSuggestion(currentReport, index, name)}>Review suggestion<span className="sr-only"> {name}{item.page_url ? ` for ${item.page_url}` : ''}</span></Button>
                        </article>)}</div> : <p>This report has no suggestions. This does not confirm that the site is accessible.</p>}
                    </Tabs.Content>
                    <Tabs.Content value="metrics" className="a11ye-content-audit-panel">
                        <section className="a11ye-clusters-card"><h2>Reading metrics</h2><p>Only the reading metrics included in this report are listed.{maximumGrade > 0 && ` Bars compare recognized grades with the highest listed grade (${maximumGrade}).`}</p>
                            {currentReport.reading_metrics.length ? <Table containerLabel="Scrollable reading metrics" role="table">
                                <TableCaption>Reading metrics by page</TableCaption>
                                <TableHeader role="rowgroup"><TableRow role="row">{['Page', 'Reading level', 'Reading time', 'Words'].map(title => <TableHead key={title} scope="col" role="columnheader">{title}</TableHead>)}</TableRow></TableHeader>
                                <TableBody role="rowgroup">{currentReport.reading_metrics.map((metric, index) => <TableRow key={`${metric.page_url}-${index}`} role="row">
                                    <TableHead scope="row" role="rowheader"><span className="a11ye-clusters-cell-label" aria-hidden="true">Page</span><span>{metric.page_url}</span></TableHead>
                                    <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Reading level</span><ReadingLevelBar level={metric.reading_level} maximum={maximumGrade} /></TableCell>
                                    <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Reading time</span><span>{metric.reading_time ?? 'Not available'}</span></TableCell>
                                    <TableCell role="cell"><span className="a11ye-clusters-cell-label" aria-hidden="true">Words</span><span>{metric.word_count ?? 'Not available'}</span></TableCell>
                                </TableRow>)}</TableBody>
                            </Table> : <p>No reading metrics were included in this report.</p>}
                        </section>
                    </Tabs.Content>
                </Tabs.Root>
            </>;
        }}</Report>
    </div>;
}
