import type { ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Section, Message, ResultStatus, Issues, coverageWarning } from '@/components/view-parts';
import type { OverviewData } from '@/types';

export function Overview({ data }: { data: OverviewData }) {
    const { connection, properties, risk, issues } = data;
    function Form({ action, children }: { action: keyof OverviewData['forms']; children: ReactNode }) {
        return <form method="post" action={data.postUrl} className="space-y-4">
            <input type="hidden" name="action" value={`a11yengine_${action}`} />
            <input type="hidden" name="_wpnonce" value={data.forms[action]} />
            {children}
        </form>;
    }
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <header><h1 className="text-2xl font-bold">Accessibility</h1><p className="text-sm text-muted-foreground">A11yEngine for WordPress</p></header>
        {data.notice && <AlertNotice message={data.notice.message} error={data.notice.error} />}
        <Section title="Connection" description="The API key is stored on the WordPress server and grants agency-wide access. Use a key with the wordpress scope.">
            <Form action="connection">
                <div className="space-y-2"><Label htmlFor="a11ye-origin">a11yengine origin</Label><Input className="h-11" type="url" required id="a11ye-origin" name="origin" defaultValue={connection.origin} placeholder="https://a11yengine.example" aria-describedby="a11ye-origin-help" /><p id="a11ye-origin-help" className="text-sm text-muted-foreground">Use a public HTTPS origin. Local .local origins require local development configuration.</p></div>
                <div className="space-y-2"><Label htmlFor="a11ye-key">API key</Label><Input className="h-11" type="password" id="a11ye-key" name="api_key" autoComplete="new-password" required={!connection.hasKey} aria-describedby="a11ye-key-help" /><p id="a11ye-key-help" className="text-sm text-muted-foreground">Leave blank to keep the existing key. It is never displayed.</p></div>
                <Button type="submit" className="min-h-11">Save connection</Button>
            </Form>
        </Section>
        {properties && <Section title="Property selection" description={`Select the property whose base URL matches this site: ${data.siteUrl}. Selecting a property is not an API-key access boundary.`}>
            <ResultStatus result={properties} />
            {properties.data && <Form action="property"><div className="space-y-2"><Label htmlFor="a11ye-property">Property and base URL</Label><select id="a11ye-property" name="property_id" required className="a11ye-select" defaultValue={connection.propertyId}><option value="">Select a property</option>{properties.data.data.map(property => <option key={property.id} value={property.id}>{property.name} ({property.base_url})</option>)}</select></div><Button type="submit" className="min-h-11" disabled={!!properties.staleError}>Confirm property</Button></Form>}
        </Section>}
        {connection.propertyId && connection.propertySlug && <Section title="Property actions">
            <p>Selected property: <Badge variant="secondary">{connection.propertySlug}</Badge> (ID {connection.propertyId})</p>
            <Form action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh data</Button></Form>
            <Form action="scan"><label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label><Button type="submit" variant="outline" className="min-h-11">Queue property scan</Button></Form>
            <Message>Scan requests are queued, not completed. Check a11yengine for progress before requesting another scan.</Message>
        </Section>}
        {risk && <Section title="Property-wide risk"><ResultStatus result={risk} />{risk.data && <>
            <p className="text-xl font-semibold">{risk.data.risk_score === null ? 'No risk snapshot' : `Risk score: ${risk.data.risk_score}`}</p><p className="text-sm">{risk.data.snapshot_date === null ? 'No snapshot date' : `Snapshot date: ${risk.data.snapshot_date}`}</p>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5">{Object.entries(risk.data.issue_counts).filter(([name]) => ['critical', 'high', 'medium', 'low', 'total'].includes(name)).map(([name, count]) => <div key={name} className="border p-3"><dt className="text-sm capitalize text-muted-foreground">{name}</dt><dd className="text-xl font-semibold">{count}</dd></div>)}</dl>
            <p className="text-sm text-muted-foreground">Counts are current when generated; the risk score is from the latest snapshot and may be from a different time.</p>
        </>}</Section>}
        {issues && <Section title="Priority issues" description={coverageWarning}><ResultStatus result={issues} />{issues.data && <><p className="text-sm">{issues.data.priorityCount ?? issues.data.data.length} issues in the fetched priority list.</p><h3 className="font-semibold">Unmatched URLs</h3><Issues issues={issues.data.data} /></>}</Section>}
    </div>;
}

function AlertNotice({ message, error }: { message: string; error: boolean }) {
    return <div role={error ? 'alert' : 'status'} className={`border p-4 text-sm ${error ? 'border-destructive text-destructive' : ''}`}>{message}</div>;
}
