import { owners } from '@/components/insights';
import { Badge } from '@/components/ui/badge';
import { Disclosure, Facts, Issues, Report, ScreenHeader, Section } from '@/components/view-parts';
import type { ClustersData } from '@/types';

export function Clusters({ data }: { data: ClustersData }) {
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Issue Clusters">Related issues that may share a cause, so one fix can resolve many. Suspected components and fixes are AI suggestions.</ScreenHeader>
        <Report data={data} name="issue clusters">{report => <>
            <p className="text-sm">{report.items.length} clusters from {report.issues_analyzed} analyzed issues. Counts reflect current issue status.</p>
            {report.items.map((item, index) => <Section key={index} title={item.name}>
                <div className="flex flex-wrap gap-2">
                    {item.severity && <Badge variant="secondary">Severity: {item.severity}</Badge>}
                    {item.priority && <Badge variant="secondary">Priority: {item.priority}</Badge>}
                    {item.wcag_criteria.map(criterion => <Badge key={criterion} variant="outline">WCAG {criterion}</Badge>)}
                </div>
                <Facts facts={[
                    ['Suggested owner', item.owner ? owners[item.owner] : null],
                    ['Suspected component', item.suspected_component],
                    ['Active issues', item.active_issue_count],
                    ['Pages affected', item.active_page_count],
                    ['No longer active', item.resolved_issue_count],
                    ['No longer found', item.missing_issue_count || null],
                ]} />
                {item.recommended_fix && <div><h3 className="font-semibold">Recommended fix</h3><p>{item.recommended_fix}</p></div>}
                {item.notes && <p className="text-sm text-muted-foreground">{item.notes}</p>}
                {item.issues.length > 0 && <Disclosure label={`Active issues in ${item.name} (${item.issues.length}${item.issues_truncated ? ` of ${item.active_issue_count}` : ''})`}>
                    <Issues issues={item.issues} caption={`Active issues in ${item.name}`} compact />
                </Disclosure>}
            </Section>)}
        </>}</Report>
    </div>;
}
