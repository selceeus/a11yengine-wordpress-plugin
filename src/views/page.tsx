import { Badge } from '@/components/ui/badge';
import { Issues, ResultStatus, Section } from '@/components/view-parts';
import type { PageData, ColumnData } from '@/types';

export function Page({ data }: { data: PageData }) {
    const list = data.result?.data;
    return <div className="a11ye-content py-4"><Section title="Page accessibility" description="Active issues reported for this page's exact URL. Scan coverage is unknown." level={3}>
        {!data.published ? <p>No public permalink; coverage unknown.</p> : !data.result ? <p>Connect a11yengine and select a property to see issues for this page.</p> : <>
            <ResultStatus result={data.result} />
            {list && (list.data.length ? <>
                <p>{list.meta.total} active {list.meta.total === 1 ? 'issue' : 'issues'}{list.meta.total > list.data.length ? `; showing the first ${list.data.length}` : ''}.</p>
                <Issues issues={list.data} caption="Issues for this page" />
            </> : <p>No active issues matched this URL; coverage unknown.</p>)}
            {data.allUrl && <p><a href={data.allUrl}>View all issues for this page</a></p>}
        </>}
    </Section></div>;
}

export function Column({ data }: { data: ColumnData }) {
    return <div className="a11ye-content a11ye-column space-y-2">
        {data.total !== null && data.total > 0 && <Badge variant="secondary">{data.total} active</Badge>}
        <p>{data.message}</p>
        {data.editorUrl && <a href={data.editorUrl}>View accessibility details for this page</a>}
    </div>;
}
