import { useId } from 'react';
import { IssueStatus, StatusHistoryNotice } from '@/components/issue-status';
import { Badge } from '@/components/ui/badge';
import { Facts, IssueLinks, Report, ScreenHeader, Section, label } from '@/components/view-parts';
import type { PrioritiesData } from '@/types';

export function Priorities({ data }: { data: PrioritiesData }) {
    const historyDescriptionId = useId();
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Risk Priorities">AI-suggested order for remediation work. Review each recommendation before acting on it.</ScreenHeader>
        <Report data={data} name="risk priorities">{report => <>
            <p className="text-sm">{report.items.length} recommendations from {report.issues_analyzed} analyzed issues.</p>
            {report.items.some(item => item.issue) && <StatusHistoryNotice id={historyDescriptionId} />}
            {report.items.map(item => <Section key={item.rank} title={`${item.rank}. ${item.title}`}>
                <div className="flex flex-wrap gap-2">
                    {item.severity && <Badge variant="secondary">Severity: {item.severity}</Badge>}
                    {item.effort && <Badge variant="secondary">Effort: {item.effort}</Badge>}
                    {item.quick_win && <Badge>Quick win</Badge>}
                </div>
                {item.rationale && <p>{item.rationale}</p>}
                <Facts facts={[
                    ['Rule', item.rule_key],
                    ['User impact', label(item.user_impact)],
                    ['Compliance importance', label(item.compliance_importance)],
                    ['Pages currently affected by this rule', item.active_page_count],
                ]} />
                {item.issue && <div className="space-y-1"><h3 className="font-semibold">Example issue</h3><p className="text-sm break-all">Issue {item.issue.id}: {item.issue.page_url}</p><IssueStatus issue={item.issue} historyDescriptionId={historyDescriptionId} /><IssueLinks issue={item.issue} /></div>}
                {item.pages.length > 0 && <div className="space-y-1">
                    <h3 className="font-semibold">Affected pages{item.active_page_count > item.pages.length ? ` (first ${item.pages.length})` : ''}</h3>
                    <ul className="list-disc space-y-1 pl-5 text-sm">{item.pages.map(page => <li key={page.url} className="break-all">{page.url}{page.editUrl && <> <a className="inline-block min-h-6" href={page.editUrl}>Edit page<span className="sr-only"> {page.url}</span></a></>}</li>)}</ul>
                </div>}
            </Section>)}
        </>}</Report>
    </div>;
}
