import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionForm, FormStatus, useAdminForms } from '@/components/admin-forms';
import { Message, NotConfigured, ResultStatus, Section } from '@/components/view-parts';
import type { OverviewData } from '@/types';

const severities = ['critical', 'high', 'medium', 'low'];

export function Overview({ data: initialData }: { data: OverviewData }) {
    const forms = useAdminForms(initialData);
    const { connection, risk, links } = forms.data;
    const selected = connection.propertyId && connection.propertySlug;
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <div>
            <h1 className="sr-only">A11yEngine for WordPress</h1>
            <img src="/wp-content/plugins/a11yengine-wordpress/logo.svg" alt="" className="h-9" />
        </div>
        <FormStatus forms={forms} />
        {!selected && <NotConfigured settingsUrl={links.settings} />}
        {risk && <Section title="Active issues by severity"><ResultStatus result={risk} />{risk.data && <>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">{Object.entries(risk.data.issue_counts).filter(([name]) => [...severities, 'total'].includes(name)).map(([name, count]) => <div key={name} className="border p-3">
                <dt className="text-sm capitalize text-muted-foreground">{name}</dt>
                <dd className="text-xl font-semibold"><a className="inline-block min-h-6 min-w-6" href={severities.includes(name) ? `${links.issues}&severity=${name}` : links.issues}>{count}<span className="sr-only"> {name === 'total' ? 'active issues' : `${name} issues`}</span></a></dd>
            </div>)}</dl>
            <p className="text-sm text-muted-foreground">Property-wide active issue counts are current when generated; they do not establish scan coverage or accessibility conformance.</p>
        </>}</Section>}
        {selected && <Section title="Plan your remediation work">
            <ul className="grid gap-4 sm:grid-cols-2">{([
                [links.priorities, 'Risk Priorities', 'What to fix first, including quick wins.'],
                [links.clusters, 'Issue Clusters', 'Shared causes that one fix may resolve.'],
                [links.content, 'Content Audit', 'Editorial suggestions for writers.'],
                [links.issues, 'Issues', 'Search and filter every active issue.'],
            ] as const).map(([url, title, description]) => <li key={title} className="border p-4">
                <Button asChild variant="link" className="h-auto min-h-6 p-0 text-base"><a href={url}>{title}</a></Button>
                <p className="text-sm text-muted-foreground">{description}</p>
            </li>)}</ul>
        </Section>}
        {selected && <Section title="Property actions">
            <p>Selected property: <Badge variant="secondary">{connection.propertySlug}</Badge> (ID {connection.propertyId}). <a href={links.settings}>Change in Settings</a></p>
            <ActionForm forms={forms} action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh data</Button></ActionForm>
            <ActionForm forms={forms} action="scan"><label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label><Button type="submit" variant="outline" className="min-h-11">Queue property scan</Button></ActionForm>
            <Message>Scan requests are queued, not completed. Check a11yengine for progress before requesting another scan.</Message>
        </Section>}
    </div>;
}
