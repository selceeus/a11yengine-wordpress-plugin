export type ReadResult<T> = {
    data: T | null;
    error: string | null;
    staleError: string | null;
    fetchedAt: number | null;
};
export type ListedIssue = {
    id: number;
    rule_key: string;
    page_url: string;
    severity: string;
    status: string;
    wcag_criteria?: string | null;
    description?: string;
    first_detected_at?: string | null;
    previewUrl?: string | null;
    editUrl?: string | null;
};
export type Links = Record<'overview' | 'issues' | 'clusters' | 'priorities' | 'content' | 'settings', string>;

export type FormAction = 'connection' | 'property' | 'refresh' | 'scan';
export type FormViewData = {
    view: 'overview' | 'settings';
    postUrl: string;
    ajaxUrl: string;
    forms: Record<FormAction, string>;
    connection: { origin: string; hasKey: boolean; propertyId: string; propertySlug: string };
    siteUrl: string;
    links: Links;
    notice: { message: string; error: boolean } | null;
};
export type OverviewData = FormViewData & {
    view: 'overview';
    risk: ReadResult<{ issue_counts: Record<string, number>; generated_at: string }> | null;
};
export type SettingsData = FormViewData & {
    view: 'settings';
    properties: ReadResult<{ data: { id: number; name: string; base_url: string }[]; generated_at: string }> | null;
};

export type IssuesData = {
    view: 'issues';
    configured: boolean;
    links: Links;
    formAction: string;
    filters: { search: string; severity: string; status: string; page_url: string };
    prevUrl: string | null;
    nextUrl: string | null;
    result: ReadResult<{ data: ListedIssue[]; meta: { page: number; per_page: number; total: number; last_page: number }; generated_at: string }> | null;
};

export type ReportData<T> = ReadResult<{
    attempt: { status: string; requested_at: string | null } | null;
    report: (T & { generated_at: string | null; truncated: boolean }) | null;
    generated_at: string;
}>;
type ReportScreen<View extends string, T> = {
    view: View;
    configured: boolean;
    links: Links;
    result: ReportData<T> | null;
};

export type ClusterItem = {
    name: string;
    suspected_component: string | null;
    recommended_fix: string | null;
    severity: string | null;
    priority: string | null;
    wcag_criteria: string[];
    notes: string | null;
    active_issue_count: number;
    resolved_issue_count: number;
    missing_issue_count: number;
    active_page_count: number;
    issues: ListedIssue[];
    issues_truncated: boolean;
};
export type ClustersData = ReportScreen<'clusters', { issues_analyzed: number; items: ClusterItem[] }>;

export type PageLink = { url: string; editUrl: string | null; postId: number };
export type PriorityItem = {
    rank: number;
    title: string;
    rule_key: string | null;
    severity: string | null;
    effort: string | null;
    quick_win: boolean;
    user_impact: string | null;
    compliance_importance: string | null;
    rationale: string | null;
    issue: ListedIssue | null;
    active_page_count: number;
    pages: PageLink[];
};
export type PrioritiesData = ReportScreen<'priorities', { issues_analyzed: number; items: PriorityItem[] }>;

export type ContentItem = {
    page_url: string | null;
    category: string;
    issue_type: string | null;
    severity: string | null;
    wcag_criteria: string | null;
    current_text: string | null;
    problem: string | null;
    suggestion: string | null;
    suggested_alt_text: string | null;
    element_html: string | null;
    writer_note: string | null;
    developer_note: string | null;
    issue: ListedIssue | null;
    page: PageLink | null;
};
export type ContentData = ReportScreen<'content', {
    pages_analyzed: number;
    avg_reading_level: string | null;
    avg_reading_time_seconds: number | string | null;
    items: ContentItem[];
    reading_metrics: { page_url: string; reading_level: string | null; reading_time: string | null; word_count: number | null }[];
}>;

export type PageData = {
    view: 'page';
    published: boolean;
    result: ReadResult<{ data: ListedIssue[]; meta: { total: number }; generated_at: string }> | null;
    allUrl: string | null;
};
export type ColumnData = { view: 'column'; message: string; total: number | null; editorUrl: string | null };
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
export type Payload = OverviewData | SettingsData | IssuesData | ClustersData | PrioritiesData | ContentData | PageData | ColumnData | PreviewData;
