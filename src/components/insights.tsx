import type { ReactNode } from 'react';
import { Badge } from '@/components/ui/badge';
import { CopyButton, Message, label } from '@/components/view-parts';
import type { ClusterItem, ContentItem, PriorityItem, ReportData } from '@/types';

/** A compact report section: errors, generation state and empty states around a list. */
export function Insight<T extends { items: unknown[] }>({ title, level, result, empty, children }: {
    title: string;
    level: 3 | 4;
    result: ReportData<T>;
    empty: string;
    children: (items: T['items']) => ReactNode;
}) {
    const Heading = level === 3 ? 'h3' : 'h4';
    const attempt = result.data?.attempt?.status;
    const report = result.data?.report;
    return <div className="space-y-2">
        <Heading className="font-semibold">{title}</Heading>
        {(result.error || result.staleError) && <Message error>{result.error ?? `Refresh failed: ${result.staleError} Showing stale cached data.`}</Message>}
        {(attempt === 'pending' || attempt === 'processing') && <p className="text-sm">A new report is being generated.{report ? ' Showing the previous one.' : ''}</p>}
        {attempt === 'failed' && <p className="text-sm">The latest generation failed.{report ? ' Showing the previous report.' : ''}</p>}
        {result.data && !report && <p className="text-sm">Not generated yet.</p>}
        {report && (report.items.length ? children(report.items) : <p className="text-sm">{empty}</p>)}
        {report?.appUrl && <a className="inline-block min-h-6 text-sm" href={report.appUrl}>View in A11yEngine<span className="sr-only">: {title}</span></a>}
    </div>;
}

export function PriorityList({ items }: { items: PriorityItem[] }) {
    return <ol className="space-y-3">{items.map(item => <li key={item.rank} className="space-y-1 border p-3">
        <p className="font-medium">{item.rank}. {item.title}</p>
        <div className="flex flex-wrap gap-2">
            {item.severity && <Badge variant="secondary">Severity: {label(item.severity)}</Badge>}
            {item.effort && <Badge variant="outline">Effort: {label(item.effort)}</Badge>}
            {item.quick_win && <Badge>Quick win</Badge>}
        </div>
        {item.user_impact && <p className="text-sm">{item.user_impact}</p>}
        {item.issue?.previewUrl && <a className="inline-block min-h-6 text-sm" href={item.issue.previewUrl}>Preview location<span className="sr-only"> for {item.title}</span></a>}
    </li>)}</ol>;
}

export const owners = { content: 'Content editor', developer: 'Developer', both: 'Content editor and developer' };

export function ClusterList({ items }: { items: ClusterItem[] }) {
    return <ul className="space-y-3">{items.map((item, index) => <li key={index} className="space-y-1 border p-3">
        <p className="font-medium">{item.name}</p>
        <p className="text-sm text-muted-foreground">{item.active_issue_count} active {item.active_issue_count === 1 ? 'issue' : 'issues'} on {item.active_page_count} {item.active_page_count === 1 ? 'page' : 'pages'}</p>
        {item.owner && <p className="text-sm">Suggested owner: {owners[item.owner]}</p>}
        {item.recommended_fix && <p className="text-sm">Suggested fix: {item.recommended_fix}</p>}
    </li>)}</ul>;
}

export function ContentList({ items }: { items: ContentItem[] }) {
    return <ul className="space-y-3">{items.map((item, index) => <li key={index} className="space-y-1 border p-3">
        <p className="font-medium">{item.problem ?? label(item.issue_type) ?? 'Content suggestion'}</p>
        {item.current_text && <p className="text-sm break-words">Current text: <q>{item.current_text}</q></p>}
        {item.suggestion && <p className="text-sm break-words">Suggestion: {item.suggestion}</p>}
        {item.suggested_alt_text && <p className="text-sm break-words">Suggested alt text: {item.suggested_alt_text}</p>}
        {(item.suggested_alt_text || item.suggestion) && <CopyButton text={item.suggested_alt_text ?? item.suggestion ?? ''} what={`suggestion ${index + 1}`} />}
        {item.page?.editUrl && <a className="inline-block min-h-6 text-sm" href={item.page.editUrl}>Edit page<span className="sr-only"> for suggestion {index + 1}</span></a>}
    </li>)}</ul>;
}
