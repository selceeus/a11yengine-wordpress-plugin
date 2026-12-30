import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import { Issues, NotConfigured, ResultStatus, ScreenHeader, Section } from '@/components/view-parts';
import type { IssuesData } from '@/types';

export function IssuesScreen({ data }: { data: IssuesData }) {
    const { configured, links, formAction, filters, prevUrl, nextUrl, result } = data;
    const filtered = Object.values(filters).some(Boolean);
    const list = result?.data;
    return <div className="a11ye-content mx-auto max-w-6xl space-y-6 py-6">
        <ScreenHeader title="Issues">Open and in-progress issues for the selected property.</ScreenHeader>
        {!configured ? <NotConfigured settingsUrl={links.settings} /> : <>
            <Section title="Filter issues">
                <form method="get" action={formAction} role="search" aria-label="Filter issues" className="flex flex-wrap items-end gap-4">
                    <input type="hidden" name="page" value="a11yengine-issues" />
                    {filters.page_url && <input type="hidden" name="page_url" value={filters.page_url} />}
                    <div className="min-w-48 flex-1 space-y-2"><Label htmlFor="a11ye-search">Search</Label><Input className="h-11" type="search" id="a11ye-search" name="a11ye_search" maxLength={100} defaultValue={filters.search} /></div>
                    <div className="space-y-2"><Label htmlFor="a11ye-severity">Severity</Label><div><NativeSelect id="a11ye-severity" name="severity" className="h-11" defaultValue={filters.severity}>
                        <NativeSelectOption value="">All severities</NativeSelectOption>
                        {['critical', 'high', 'medium', 'low'].map(value => <NativeSelectOption key={value} value={value}>{value}</NativeSelectOption>)}
                    </NativeSelect></div></div>
                    <div className="space-y-2"><Label htmlFor="a11ye-status">Status</Label><div><NativeSelect id="a11ye-status" name="status" className="h-11" defaultValue={filters.status}>
                        <NativeSelectOption value="">Open and in progress</NativeSelectOption>
                        <NativeSelectOption value="open">Open</NativeSelectOption>
                        <NativeSelectOption value="in_progress">In progress</NativeSelectOption>
                    </NativeSelect></div></div>
                    <Button type="submit" className="min-h-11">Apply filters</Button>
                    {filtered && <Button asChild variant="outline" className="min-h-11"><a href={links.issues}>Clear filters</a></Button>}
                </form>
                {filters.page_url && <p className="text-sm break-all">Showing issues for {filters.page_url}</p>}
            </Section>
            {result && <Section title="Results">
                <ResultStatus result={result} />
                {list && <>
                    <p className="text-sm">{list.meta.total} matching {list.meta.total === 1 ? 'issue' : 'issues'}. Page {list.meta.page} of {Math.max(1, list.meta.last_page)}.</p>
                    {list.data.length ? <Issues issues={list.data} caption="Matching issues" /> : <p className="text-sm">No issues match on this page. This does not confirm that the site is accessible.</p>}
                </>}
                {(prevUrl || nextUrl) && <nav aria-label="Pagination" className="flex gap-3">
                    {prevUrl && <Button asChild variant="outline" className="min-h-11"><a href={prevUrl}>Previous page</a></Button>}
                    {nextUrl && <Button asChild variant="outline" className="min-h-11"><a href={nextUrl}>Next page</a></Button>}
                </nav>}
            </Section>}
        </>}
    </div>;
}
