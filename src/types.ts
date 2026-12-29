export type ReadResult<T> = {
    data: T | null;
    error: string | null;
    staleError: string | null;
    fetchedAt: number | null;
};
export type Issue = {
    id: number;
    rule_key: string;
    page_url: string;
    severity: string;
    wcag_criteria: string | null;
    description: string;
    status: string;
    first_detected_at: string | null;
    previewUrl?: string | null;
};
export type IssueData = { data: Issue[]; generated_at: string; priorityCount?: number };
export type OverviewData = {
    view: 'overview';
    postUrl: string;
    ajaxUrl: string;
    forms: Record<'connection' | 'property' | 'refresh' | 'scan', string>;
    connection: { origin: string; hasKey: boolean; propertyId: string; propertySlug: string };
    siteUrl: string;
    notice: { message: string; error: boolean } | null;
    properties: ReadResult<{ data: { id: number; name: string; base_url: string }[]; generated_at: string }> | null;
    risk: ReadResult<{ risk_score: number | null; snapshot_date: string | null; issue_counts: Record<string, number>; generated_at: string }> | null;
    issues: ReadResult<IssueData> | null;
};
export type PageData = { view: 'page'; published: boolean; result: ReadResult<IssueData> | null };
export type ColumnData = { view: 'column'; message: string; editorUrl: string | null };
export type PreviewData = {
    view: 'preview';
    editorUrl: string;
    error: string | null;
    preview: {
        scan: { id: number; completed_at: string | null; is_journey: boolean } | null;
        data: { id: number; message: string; element_identifier: string | null }[];
        truncated: boolean;
    } | null;
};
export type Payload = OverviewData | PageData | ColumnData | PreviewData;
