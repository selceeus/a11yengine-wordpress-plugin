import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { ActionForm, FormStatus, useAdminForms } from '@/components/admin-forms';
import { ResultStatus, ScreenHeader, Section } from '@/components/view-parts';
import type { SettingsData } from '@/types';

export function Settings({ data: initialData }: { data: SettingsData }) {
    const forms = useAdminForms(initialData);
    const { connection, properties, siteUrl, links } = forms.data;
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Settings">Connect this site to a11yengine and choose the matching property.</ScreenHeader>
        <FormStatus forms={forms} />
        <Section title="Connection" description="The API key is stored on the WordPress server and grants agency-wide access. Use a key with the wordpress scope.">
            <ActionForm forms={forms} action="connection">
                <div className="space-y-2"><Label htmlFor="a11ye-origin">a11yengine origin</Label><Input className="h-11" type="url" required id="a11ye-origin" name="origin" defaultValue={connection.origin} placeholder="https://a11yengine.example" aria-describedby="a11ye-origin-help" /><p id="a11ye-origin-help" className="text-sm text-muted-foreground">Use a public HTTPS origin. Local .local origins require local development configuration.</p></div>
                <div className="space-y-2"><Label htmlFor="a11ye-key">API key</Label><Input className="h-11" type="password" id="a11ye-key" name="api_key" autoComplete="new-password" required={!connection.hasKey} aria-describedby="a11ye-key-help" /><p id="a11ye-key-help" className="text-sm text-muted-foreground">Leave blank to keep the existing key. It is never displayed.</p></div>
                <Button type="submit" className="min-h-11">Save connection</Button>
            </ActionForm>
        </Section>
        <Section title="Frontend launcher" description="Choose where the A11yengine button appears for authorized editors on published pages. The WordPress toolbar button remains available.">
            <ActionForm forms={forms} action="placement">
                <fieldset className="space-y-2" key={forms.data.frontendPosition}>
                    <legend className="font-medium">Launcher position</legend>
                    {(['left', 'center', 'right'] as const).map(position => <div key={position} className="flex min-h-11 items-center gap-2">
                        <input id={`a11ye-position-${position}`} name="position" type="radio" value={position} defaultChecked={forms.data.frontendPosition === position} required />
                        <Label htmlFor={`a11ye-position-${position}`}>Bottom {position}</Label>
                    </div>)}
                </fieldset>
                <Button type="submit" className="min-h-11">Save launcher position</Button>
            </ActionForm>
        </Section>
        <Section title="Permissions and activity">
            <p className="text-sm">Users with the WordPress manage_options capability can manage the connection, change issue statuses, request property scans, and generate analyses. Selecting a property does not restrict the API key to that property.</p>
            <p className="text-sm">After a property is selected, users can view results and previews for content they can edit. Rescanning a published page also requires edit_others_posts.</p>
            <p className="text-sm">A11yEngine records WordPress status changes under the API key, not the individual WordPress user. Anyone holding a wordpress-scope API key can use its agency-wide API access independently of these WordPress permissions.</p>
        </Section>
        <Section title="Experimental WebMCP" description="Allow supported browser assistants to read accessibility issues and finding locations for the published page an authorized editor is editing. Your assistant may send this data to its provider. No content is changed.">
            <ActionForm forms={forms} action="webmcp">
                <div className="space-y-2">
                    <div className="flex min-h-11 items-center gap-2">
                        <input id="a11ye-webmcp" name="enabled" type="checkbox" value="1" defaultChecked={forms.data.webmcpEnabled} key={String(forms.data.webmcpEnabled)} aria-describedby="a11ye-webmcp-help" />
                        <Label htmlFor="a11ye-webmcp">Enable WebMCP for editors</Label>
                    </div>
                    <p id="a11ye-webmcp-help" className="text-sm text-muted-foreground">Off by default. Requires a secure page and a browser with WebMCP enabled. Reload editor tabs after changing this setting.</p>
                </div>
                <Button type="submit" className="min-h-11">Save WebMCP setting</Button>
            </ActionForm>
        </Section>
        {properties && <Section title="Property selection" description={`Select the property whose base URL matches this site: ${siteUrl}. Selecting a property is not an API-key access boundary.`}>
            <ResultStatus result={properties} />
            {properties.data && <ActionForm forms={forms} action="property">
                <div className="space-y-2 [&>[data-slot=native-select-wrapper]]:w-full">
                    <Label htmlFor="a11ye-property">Property and base URL</Label>
                    <NativeSelect key={connection.propertyId} id="a11ye-property" name="property_id" required className="h-11" defaultValue={connection.propertyId}>
                        <NativeSelectOption value="">Select a property</NativeSelectOption>
                        {properties.data.data.map(property => <NativeSelectOption key={property.id} value={property.id}>{property.name} ({property.base_url})</NativeSelectOption>)}
                    </NativeSelect>
                </div>
                <Button type="submit" className="min-h-11" disabled={!!properties.staleError}>Confirm property</Button>
            </ActionForm>}
        </Section>}
        {forms.data.diagnostics && <Section title="Diagnostics" description="Checks for why issues might not appear on this site.">
            <ul className="space-y-2">{forms.data.diagnostics.checks.map(check => <li key={check.label} className="border p-3 text-sm break-words">
                <span className="font-semibold">{check.label}: {check.ok ? 'OK' : 'Needs attention'}.</span> {check.detail}
            </li>)}</ul>
            {forms.data.diagnostics.unmatched.length > 0 && <div className="space-y-1 text-sm">
                <h3 className="font-semibold">Unmatched issue URLs (examples)</h3>
                <ul className="list-inside list-disc break-all">{forms.data.diagnostics.unmatched.map(url => <li key={url}>{url}</li>)}</ul>
            </div>}
        </Section>}
        {connection.propertyId && connection.propertySlug && <p><a href={links.overview}>Go to the accessibility overview</a></p>}
    </div>;
}
