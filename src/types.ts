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
    appUrl?: string | null;
    /** Absent when the app is older than this plugin. */
    last_check?: { scan_id: number; completed_at: string | null; detected: boolean } | null;
};
export type UrlMismatch = { propertyUrl: string; siteUrl: string } | null;
export type Links = Record<'overview' | 'issues' | 'clusters' | 'priorities' | 'content' | 'scans' | 'settings', string>;

export type FormAction = 'connection' | 'property' | 'refresh' | 'scan' | 'generate' | 'webmcp' | 'placement';
export type AdminView = keyof Links;
export type FormNotice = { message: string; error: boolean };
export type AdminFormData = {
    view: AdminView;
    postUrl: string;
    ajaxUrl: string;
    logoUrl: string;
    forms: Partial<Record<FormAction | 'status', string>>;
    notice: FormNotice | null;
    propertySelected: boolean;
    links: Links;
    formQuery?: Record<string, string>;
};
export type FormViewData = AdminFormData & {
    view: 'overview' | 'settings' | 'scans';
    forms: Record<FormAction | 'status', string>;
    connection: { origin: string; hasKey: boolean; propertyId: string; propertySlug: string };
    siteUrl: string;
    appUrl?: string | null;
};
export type ScanItem = {
    id: number;
    status: string;
    active: boolean;
    stalled: boolean;
    scope: string;
    target_url: string | null;
    pages_scanned: number | null;
    pages_discovered: number | null;
    total_violations: number | null;
    created_at: string;
    started_at: string | null;
    completed_at: string | null;
};
export type ScanHistory = ReadResult<{ data: ScanItem[]; generated_at: string }>;
export type OverviewData = FormViewData & {
    view: 'overview';
    risk: ReadResult<{ issue_counts: Record<string, number>; generated_at: string }> | null;
    scans: ScanHistory | null;
    priorities: ReportData<PrioritiesReport> | null;
    clusters: ReportData<ClustersReport> | null;
    content: ReportData<ContentReport> | null;
    urlMismatch?: UrlMismatch;
};
export type ScanReportStatus = {
    resource: string;
    label: string;
    attempt: { status: string; requested_at: string | null } | null;
    generatedAt: string | null;
    hasReport: boolean;
    error: string | null;
};
export type ScansData = FormViewData & {
    view: 'scans';
    scans: ScanHistory | null;
    reports: ScanReportStatus[];
};
export type SettingsData = FormViewData & {
    view: 'settings';
    webmcpEnabled: boolean;
    frontendPosition: 'left' | 'center' | 'right';
    properties: ReadResult<{ data: { id: number; name: string; base_url: string }[]; generated_at: string }> | null;
    diagnostics?: { checks: { label: string; ok: boolean; detail: string }[]; unmatched: string[] };
};

export type IssuesData = AdminFormData & {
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
    report: (T & { generated_at: string | null; truncated: boolean; appUrl?: string | null }) | null;
    generated_at: string;
}>;
type ReportScreen<View extends Exclude<AdminView, 'overview' | 'issues' | 'scans' | 'settings'>, T> = AdminFormData & {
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
    owner?: 'content' | 'developer' | 'both' | null;
};
export type ClustersReport = { issues_analyzed: number; items: ClusterItem[] };
export type ClustersData = ReportScreen<'clusters', ClustersReport> & { risk?: OverviewData['risk'] };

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
export type PrioritiesReport = { issues_analyzed: number; items: PriorityItem[] };
export type PrioritiesData = ReportScreen<'priorities', PrioritiesReport>;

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
export type ContentReport = {
    pages_analyzed: number;
    avg_reading_level: string | null;
    avg_reading_time_seconds: number | string | null;
    items: ContentItem[];
    reading_metrics: { page_url: string; reading_level: string | null; reading_time: string | null; word_count: number | null }[];
};
export type ContentData = ReportScreen<'content', ContentReport>;

export type PageData = {
    view: 'page';
    published: boolean;
    postId: number;
    editor?: 'block' | 'classic';
    logoUrl?: string;
    result: ReadResult<{ data: ListedIssue[]; meta: { total: number }; generated_at: string }> | null;
    counts?: FrontendIssuesData['counts'] | null;
    allUrl: string | null;
    priorities: ReportData<PrioritiesReport> | null;
    clusters: ReportData<ClustersReport> | null;
    content: ReportData<ContentReport> | null;
    freshness: { lastScanAt: string | null; edited: boolean; active: boolean } | null;
    rescan: { ajaxUrl: string; nonce: string } | null;
    webmcp: { ajaxUrl: string; nonce: string } | null;
    urlMismatch?: UrlMismatch;
};
export type ColumnData = { view: 'column'; message: string; total: number | null; editorUrl: string | null };
export type FrontendIssuesData = {
    view: 'frontend-issues';
    issues: ReadResult<{ data: ListedIssue[]; meta: { page: number; total: number; last_page: number }; generated_at: string }>;
    counts: ReadResult<{ data: { counts: Record<'total' | 'critical' | 'high' | 'medium' | 'low', number> }[]; generated_at: string }>;
    previousUrl: string | null;
    nextUrl: string | null;
    closeUrl: string;
    editorUrl: string | null;
};
export type FrontendLauncherData = {
    view: 'frontend-launcher';
    postId: number;
    nonce: string;
    ajaxUrl: string;
    logoUrl: string;
    position: 'left' | 'center' | 'right';
    initialIssues?: Omit<FrontendIssuesData, 'view'> | null;
};
export type ElementContext = {
    blocks: Record<string, { name: string; title: string }>;
    blockEditUrl: string | null;
    selectsBlocks: boolean;
    diviLabels: Record<string, (string | null)[]>;
    visualBuilderUrl: string;
    themeBuilderUrl: string | null;
    postEditUrl: string;
};
export type PreviewData = {
    view: 'preview';
    issueId: number;
    postId: number;
    elements?: ElementContext;
    editorUrl: string;
    error: string | null;
    rescan: PageData['rescan'];
    preview: {
        scan: { id: number; completed_at: string | null; is_journey: boolean } | null;
        data: { id: number; message: string; element_identifier: string | null }[];
        truncated: boolean;
    } | null;
};
/** Present only for users who may change issue statuses. */
export type StatusAction = { ajaxUrl: string; nonce: string };
export type AdminScreenData = OverviewData | SettingsData | ScansData | IssuesData | ClustersData | PrioritiesData | ContentData;
export type Payload = (AdminScreenData | PageData | ColumnData | PreviewData | FrontendIssuesData | FrontendLauncherData) & { statusAction?: StatusAction };
