import type { ReactNode } from 'react';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Card, CardHeader, CardContent, CardDescription } from '@/components/ui/card';
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell, TableCaption } from '@/components/ui/table';
import type { Issue, ReadResult } from '@/types';

export function Section({ title, description, children, level = 2 }: { title: string; description?: string; children: ReactNode; level?: 2 | 3 }) {
    const Heading = level === 2 ? 'h2' : 'h3';
    return <Card><CardHeader><Heading className="text-lg font-semibold">{title}</Heading>{description && <CardDescription>{description}</CardDescription>}</CardHeader><CardContent className="space-y-4">{children}</CardContent></Card>;
}

export function Message({ children, error = false }: { children: ReactNode; error?: boolean }) {
    return <Alert role={error ? 'alert' : 'note'} variant={error ? 'destructive' : 'default'}><AlertDescription className={error ? 'text-destructive' : ''}>{children}</AlertDescription></Alert>;
}

export function ResultStatus({ result }: { result: ReadResult<{ generated_at: string }> }) {
    return <>{result.error && <Message error>{result.error}</Message>}{result.staleError && <Message error>Refresh failed: {result.staleError} Showing stale cached data.</Message>}{result.data && <p className="text-sm text-muted-foreground">Fetched: {result.fetchedAt === null ? 'Unknown' : new Date(result.fetchedAt * 1000).toLocaleString()} | API generated: {result.data.generated_at}</p>}</>;
}

export const coverageWarning = 'At most the top 50 active issues for the property are fetched; page completeness and scan coverage are unknown.';

export function Issues({ issues, page = false }: { issues: Issue[]; page?: boolean }) {
    if (!issues.length) return <p className="text-sm">No {page ? '' : 'unmatched '}issues in the fetched priority list; coverage unknown.</p>;
    return <Table containerLabel={page ? 'Scrollable page priority issues' : 'Scrollable unmatched priority issues'}>
        <TableCaption>{page ? 'Priority issues for this page' : 'Unmatched priority issues'}</TableCaption>
        <TableHeader><TableRow>{['Issue ID', 'Page URL', 'Rule', 'Severity', 'WCAG', 'Status', 'Description', 'First detected', ...(page ? ['Location'] : [])].map(title => <TableHead key={title} scope="col">{title}</TableHead>)}</TableRow></TableHeader>
        <TableBody>{issues.map((issue, index) => <TableRow key={`${issue.id}-${index}`}>
            <TableCell>{issue.id}</TableCell><TableCell className="max-w-64 whitespace-normal break-all">{issue.page_url}</TableCell><TableCell>{issue.rule_key}</TableCell>
            <TableCell><Badge variant="secondary">{issue.severity}</Badge></TableCell><TableCell>{issue.wcag_criteria || 'Not available'}</TableCell><TableCell>{issue.status}</TableCell>
            <TableCell className="min-w-48 max-w-96 whitespace-normal">{issue.description}</TableCell><TableCell>{issue.first_detected_at || 'Not available'}</TableCell>
            {page && <TableCell className="whitespace-normal">{issue.previewUrl ? <a href={issue.previewUrl}>Preview locations for issue {issue.id}</a> : 'Location unavailable.'}</TableCell>}
        </TableRow>)}</TableBody>
    </Table>;
}
