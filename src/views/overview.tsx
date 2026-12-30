import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Badge } from '@/components/ui/badge';
import { Section, Message, ResultStatus, Issues, coverageWarning } from '@/components/view-parts';
import type { OverviewData } from '@/types';

type Action = keyof OverviewData['forms'];
type ActionFormProps = { action: Action; children: ReactNode };
const actionLabels: Record<Action, string> = {
    connection: 'Saving connection',
    property: 'Selecting property',
    refresh: 'Refreshing data',
    scan: 'Requesting scan',
};

function ActionForm({ action, children, data, pending, onSubmit }: ActionFormProps & {
    data: OverviewData;
    pending: Action | null;
    onSubmit: (event: FormEvent<HTMLFormElement>, action: Action) => void;
}) {
    return <form method="post" action={data.postUrl} onSubmit={event => onSubmit(event, action)} aria-busy={pending === action} className="space-y-4">
        <input type="hidden" name="action" value={`a11yengine_${action}`} />
        <input type="hidden" name="_wpnonce" value={data.forms[action]} />
        <fieldset disabled={pending !== null} className="space-y-4">
            {children}
        </fieldset>
    </form>;
}

export function Overview({ data: initialData }: { data: OverviewData }) {
    const [data, setData] = useState(initialData);
    const [pending, setPending] = useState<Action | null>(null);
    const inFlight = useRef(false);
    const noticeRef = useRef<HTMLDivElement>(null);
    const focusResult = useRef(false);
    const { connection, properties, risk, issues } = data;

    useEffect(() => {
        if (!pending && focusResult.current) {
            focusResult.current = false;
            noticeRef.current?.focus();
        }
    }, [data, pending]);

    async function submit(event: FormEvent<HTMLFormElement>, action: Action) {
        event.preventDefault();
        if (inFlight.current) return;
        const form = event.currentTarget;
        const body = new FormData(form);
        inFlight.current = true;
        setPending(action);
        setData(current => ({ ...current, notice: null }));
        try {
            const response = await fetch(data.ajaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                body,
                redirect: 'error',
                headers: { Accept: 'application/json' },
            });
            if (!response.headers.get('content-type')?.includes('application/json')) {
                throw new Error('The server did not return JSON. Your session may have expired; reload the page before trying again.');
            }
            const result: { success?: boolean; data?: OverviewData & { message?: string } } | null = await response.json();
            if (typeof result?.success !== 'boolean' || result.data?.view !== 'overview' || !result.data.notice) {
                throw new Error(result?.data?.message || 'The server returned an unexpected response. Reload the page before trying again.');
            }
            if (result.success !== response.ok || result.success === result.data.notice.error) {
                throw new Error('The server returned an inconsistent response. Reload the page before trying again.');
            }
            setData(result.data);
            if (result.success) {
                const key = form.elements.namedItem('api_key');
                if (key instanceof HTMLInputElement) key.value = '';
                const confirmation = form.elements.namedItem('confirm_scan');
                if (confirmation instanceof HTMLInputElement) confirmation.checked = false;
            }
        } catch (error) {
            const detail = error instanceof Error ? error.message : 'The request could not be completed.';
            setData(current => ({
                ...current,
                notice: {
                    error: true,
                    message: `${detail} ${action === 'scan' ? 'The scan may nevertheless have been queued; check a11yengine before trying again.' : 'Your changes may have been saved. Reload the page to check before trying again.'}`,
                },
            }));
        } finally {
            inFlight.current = false;
            focusResult.current = true;
            setPending(null);
        }
    }
    const formProps = { data, pending, onSubmit: submit };
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <header>
          <h1 className="text-2xl font-bold sr-only">A11yEngine for WordPress</h1>
          <img src="/wp-content/plugins/a11yengine-wordpress/logo.svg" alt="A11yEngine for WordPress" className="h-9"></img>
        </header>
        <div role="status" aria-atomic="true">
          {pending ? `${actionLabels[pending]}...` : ''}
        </div>
        <div ref={noticeRef} tabIndex={-1} role={data.notice?.error ? 'alert' : 'status'} aria-atomic="true" className={data.notice ? `border p-4 text-sm ${data.notice.error ? 'border-destructive text-destructive' : ''}` : undefined}>
          {data.notice?.message}
        </div>
        <Section title="Connection" description="The API key is stored on the WordPress server and grants agency-wide access. Use a key with the wordpress scope.">
            <ActionForm {...formProps} action="connection">
                <div className="space-y-2"><Label htmlFor="a11ye-origin">a11yengine origin</Label><Input className="h-11" type="url" required id="a11ye-origin" name="origin" defaultValue={connection.origin} placeholder="https://a11yengine.example" aria-describedby="a11ye-origin-help" /><p id="a11ye-origin-help" className="text-sm text-muted-foreground">Use a public HTTPS origin. Local .local origins require local development configuration.</p></div>
                <div className="space-y-2"><Label htmlFor="a11ye-key">API key</Label><Input className="h-11" type="password" id="a11ye-key" name="api_key" autoComplete="new-password" required={!connection.hasKey} aria-describedby="a11ye-key-help" /><p id="a11ye-key-help" className="text-sm text-muted-foreground">Leave blank to keep the existing key. It is never displayed.</p></div>
                <Button type="submit" className="min-h-11">Save connection</Button>
            </ActionForm>
        </Section>
        {properties && <Section title="Property selection" description={`Select the property whose base URL matches this site: ${data.siteUrl}. Selecting a property is not an API-key access boundary.`}>
            <ResultStatus result={properties} />
            {properties.data && <ActionForm {...formProps} action="property"><div className="space-y-2"><Label htmlFor="a11ye-property">Property and base URL</Label><select key={connection.propertyId} id="a11ye-property" name="property_id" required className="a11ye-select" defaultValue={connection.propertyId}><option value="">Select a property</option>{properties.data.data.map(property => <option key={property.id} value={property.id}>{property.name} ({property.base_url})</option>)}</select></div><Button type="submit" className="min-h-11" disabled={!!properties.staleError}>Confirm property</Button></ActionForm>}
        </Section>}
        {connection.propertyId && connection.propertySlug && <Section title="Property actions">
            <p>Selected property: <Badge variant="secondary">{connection.propertySlug}</Badge> (ID {connection.propertyId})</p>
            <ActionForm {...formProps} action="refresh"><Button type="submit" variant="outline" className="min-h-11">Refresh data</Button></ActionForm>
            <ActionForm {...formProps} action="scan"><label className="flex items-start gap-3"><input className="mt-1 size-5 shrink-0" type="checkbox" name="confirm_scan" value="1" required /><span>I understand this queues a scan of the entire property using its default configuration.</span></label><Button type="submit" variant="outline" className="min-h-11">Queue property scan</Button></ActionForm>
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
