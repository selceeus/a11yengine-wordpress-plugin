import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ActionForm, FormStatus, useAdminForms } from '@/components/admin-forms';
import { ClusterList, ContentList, Insight, PriorityList } from '@/components/insights';
import { Message, MismatchWarning, NotConfigured, ResultStatus, Section, formatDate, label } from '@/components/view-parts';
import type { OverviewData, ScanItem } from '@/types';

const severities = ['critical', 'high', 'medium', 'low'];

function Freshness({ scans, url }: { scans: ScanItem[]; url: string }) {
    const completed = scans.find(scan => scan.status === 'completed' && scan.scope === 'site');
    const active = scans.some(scan => scan.active);
    return <>
        {active && <Message>A scan is queued or running; results are not yet updated.</Message>}
        {scans.some(scan => scan.stalled) && !active && <Message>A recent scan appears stalled. <a href={url}>Check Scans</a>.</Message>}
        {scans[0]?.status === 'failed' && <Message error>The latest scan failed. <a href={url}>Check Scans</a>.</Message>}
        <p className="text-sm">{completed ? `Last completed site scan: ${formatDate(completed.completed_at)}, ${completed.pages_scanned ?? 'an unknown number of'} pages scanned.` : 'No completed site scan appears in recent history.'} <a href={url}>View scan history</a></p>
    </>;
}

export function Overview({ data: initialData }: { data: OverviewData }) {
    const forms = useAdminForms(initialData);
    const { connection, risk, scans, priorities, clusters, content, links } = forms.data;
    const selected = connection.propertyId && connection.propertySlug;
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <div>
            <h1 className="sr-only">A11yEngine for WordPress</h1>
            <img src="/wp-content/plugins/a11yengine-wordpress/logo.svg" alt="" className="h-9" />
        </div>
        <FormStatus forms={forms} />
        {!selected && <NotConfigured settingsUrl={links.settings} />}
        <MismatchWarning mismatch={forms.data.urlMismatch} />
        {scans && <Section title="Scan status"><ResultStatus result={scans} />{scans.data && <Freshness scans={scans.data.data} url={links.scans} />}</Section>}
        {risk && <Section title="Active issues by severity"><ResultStatus result={risk} />{risk.data && <>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">{Object.entries(risk.data.issue_counts).filter(([name]) => [...severities, 'total'].includes(name)).map(([name, count]) => <div key={name} className="border p-3">
                <dt className="text-sm text-muted-foreground">{label(name)}</dt>
                <dd className="text-xl font-semibold"><a className="inline-block min-h-6 min-w-6" href={severities.includes(name) ? `${links.issues}&severity=${name}` : links.issues}>{count}<span className="sr-only"> {name === 'total' ? 'active issues' : `${name} issues`}</span></a></dd>
            </div>)}</dl>
            <p className="text-sm text-muted-foreground">Property-wide active issue counts are current when generated; they do not establish scan coverage or accessibility conformance.</p>
        </>}</Section>}
        {priorities && <Section title="Recommended next fixes">
            <Insight title="Top priorities" level={3} result={priorities} empty="The latest report lists no priorities.">{items => <PriorityList items={items.slice(0, 5)} />}</Insight>
            <p><a href={links.priorities}>View all risk priorities</a></p>
        </Section>}
        {clusters && <Section title="High-impact issue clusters">
            <Insight title="Largest clusters" level={3} result={clusters} empty="The latest report lists no clusters.">{items => <ClusterList items={[...items].sort((a, b) => b.active_issue_count - a.active_issue_count).slice(0, 3)} />}</Insight>
            <p><a href={links.clusters}>View all issue clusters</a></p>
        </Section>}
        {content && <Section title="Content tasks">
            <Insight title="Suggestions for writers" level={3} result={content} empty="The latest report has no content suggestions.">{items => <ContentList items={items.slice(0, 5)} />}</Insight>
            <p><a href={links.content}>View the full content audit</a></p>
        </Section>}
        {selected && <Section title="Property actions">
            <p>Selected property: <Badge variant="secondary">{connection.propertySlug}</Badge> (ID {connection.propertyId}). <a href={links.settings}>Change in Settings</a></p>
            <p><a href={links.issues}>Search and filter every active issue</a></p>
            <ActionForm forms={forms} action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh data</Button></ActionForm>
            <ActionForm forms={forms} action="scan"><label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label><Button type="submit" variant="outline" className="min-h-11">Queue property scan</Button></ActionForm>
            <Message>Scan requests are queued, not completed. Check <a href={links.scans}>Scans</a> for progress before requesting another scan.</Message>
        </Section>}
    </div>;
}
