import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCaption, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { CopyButton, Disclosure, Facts, IssueLinks, Report, ScreenHeader, Section, label } from '@/components/view-parts';
import type { ContentData, ContentItem } from '@/types';

const categories: Record<string, string> = {
    alt_text: 'Image alternative text',
    link_text: 'Link text',
    heading_structure: 'Headings',
    form_label: 'Form labels',
    readability: 'Readability',
    video_media: 'Video and media',
};

function Item({ item, name }: { item: ContentItem; name: string }) {
    const context = item.page_url ? ` for ${item.page_url}` : '';
    return <Section level={3} title={name}>
        <div className="flex flex-wrap gap-2">
            {item.severity && <Badge variant="secondary">Severity: {item.severity}</Badge>}
            {item.wcag_criteria && <Badge variant="outline">WCAG {item.wcag_criteria}</Badge>}
        </div>
        {item.page_url && <p className="text-sm break-all">Page: {item.page_url}</p>}
        {item.issue ? <IssueLinks issue={item.issue} /> : item.page?.editUrl && <p><a className="inline-block min-h-6" href={item.page.editUrl}>Edit page<span className="sr-only">{context}</span></a></p>}
        {item.problem && <p>{item.problem}</p>}
        {item.current_text && <div><h4 className="font-semibold">Current text</h4><p>{item.current_text}</p></div>}
        {item.suggestion && <div className="space-y-2"><h4 className="font-semibold">Suggestion</h4><p>{item.suggestion}</p><CopyButton text={item.suggestion} what={`suggestion ${name}${context}`} /></div>}
        {item.suggested_alt_text !== null && <div className="space-y-2"><h4 className="font-semibold">Suggested alt text</h4>
            {item.suggested_alt_text === '' ? <p>Leave the alt text empty. The image appears to be decorative.</p> : <><p>{item.suggested_alt_text}</p><CopyButton text={item.suggested_alt_text} what={`alt text ${name}${context}`} /></>}
        </div>}
        {item.writer_note && <div><h4 className="font-semibold">Note for writers</h4><p>{item.writer_note}</p></div>}
        {(item.developer_note || item.element_html) && <Disclosure label={`Developer details for ${name}`}>
            {item.developer_note && <p>{item.developer_note}</p>}
            {item.element_html && <pre className="border p-3 text-sm break-all whitespace-pre-wrap"><code>{item.element_html}</code></pre>}
        </Disclosure>}
    </Section>;
}

export function Content({ data }: { data: ContentData }) {
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Content Audit">AI suggestions for editorial accessibility. Check every suggestion against the page before using it.</ScreenHeader>
        <Report data={data} name="content audit">{report => {
            const groups = new Map<string, ContentItem[]>();
            report.items.forEach(item => groups.set(item.category, [...(groups.get(item.category) ?? []), item]));
            return <>
                <Facts facts={[
                    ['Pages analyzed', report.pages_analyzed],
                    ['Average reading level', report.avg_reading_level],
                    ['Average reading time', report.avg_reading_time_seconds === null ? null : `${report.avg_reading_time_seconds} seconds`],
                    ['Suggestions', report.items.length],
                ]} />
                {[...groups].map(([category, items]) => <section key={category} className="space-y-4">
                    <h2 className="text-xl font-semibold">{categories[category] ?? label(category)} ({items.length})</h2>
                    {items.map((item, index) => <Item key={index} item={item} name={`${categories[category] ?? label(category)} ${index + 1}`} />)}
                </section>)}
                {report.reading_metrics.length > 0 && <Section title="Reading metrics" description="Only the analyzed pages are listed.">
                    <Table containerLabel="Scrollable reading metrics">
                        <TableCaption>Reading metrics by page</TableCaption>
                        <TableHeader><TableRow>{['Page', 'Reading level', 'Reading time', 'Words'].map(title => <TableHead key={title} scope="col">{title}</TableHead>)}</TableRow></TableHeader>
                        <TableBody>{report.reading_metrics.map(metric => <TableRow key={metric.page_url}>
                            <TableHead scope="row" className="min-w-48 py-2 font-normal break-all whitespace-normal">{metric.page_url}</TableHead>
                            <TableCell>{metric.reading_level ?? 'Not available'}</TableCell>
                            <TableCell>{metric.reading_time ?? 'Not available'}</TableCell>
                            <TableCell>{metric.word_count ?? 'Not available'}</TableCell>
                        </TableRow>)}</TableBody>
                    </Table>
                </Section>}
            </>;
        }}</Report>
    </div>;
}
