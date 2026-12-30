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
        {connection.propertyId && connection.propertySlug && <p><a href={links.overview}>Go to the accessibility overview</a></p>}
    </div>;
}
