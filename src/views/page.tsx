import { Badge } from '@/components/ui/badge';
import { Section, Issues, ResultStatus, coverageWarning } from '@/components/view-parts';
import type { PageData, ColumnData } from '@/types';

export function Page({ data }: { data: PageData }) {
    return <div className="a11ye-content py-4"><Section title="Page accessibility" description={coverageWarning} level={3}>
        {!data.published ? <p>No public permalink; coverage unknown.</p> : data.result && <><ResultStatus result={data.result} />{data.result.data && <><p>{data.result.data.data.length} issues in the fetched priority list.</p><Issues issues={data.result.data.data} page /></>}</>}
    </Section></div>;
}

export function Column({ data }: { data: ColumnData }) {
    return <div className="a11ye-content a11ye-column space-y-2"><Badge variant="secondary">Priority list</Badge><p>{data.message}</p>{data.editorUrl && <a href={data.editorUrl}>View accessibility details for this page</a>}</div>;
}
