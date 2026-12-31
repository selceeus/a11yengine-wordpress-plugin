import { useEffect } from 'react';
import { useWebMCP } from 'use-webmcp-tool';
import type { PageData } from '@/types';

type ToolResult = { data: unknown } | { error: string };

export function WebMcpTools({ data }: { data: PageData }) {
    const config = data.webmcp;
    const enabled = !!config && window.isSecureContext;

    async function read(kind: 'issues' | 'findings', signal: AbortSignal, issueId?: number): Promise<ToolResult> {
        if (!config) return { error: 'WebMCP is not enabled for this page.' };
        const body = new FormData();
        body.set('action', 'a11yengine_webmcp_read');
        body.set('_wpnonce', config.nonce);
        body.set('post_id', String(data.postId));
        body.set('kind', kind);
        if (issueId !== undefined) body.set('issue_id', String(issueId));
        try {
            const response = await fetch(config.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, signal, redirect: 'error', headers: { Accept: 'application/json' } });
            if (!response.headers.get('content-type')?.includes('application/json')) {
                return { error: 'The server returned an unexpected response. Reload the page and check your session.' };
            }
            const result: { success?: boolean; data?: unknown } = await response.json();
            if (!response.ok || result.success !== true) {
                const error = result.data;
                return { error: typeof error === 'object' && error !== null && 'message' in error && typeof error.message === 'string' ? error.message : 'The request failed. Reload the page and try again.' };
            }
            if (typeof result.data !== 'object' || result.data === null) {
                return { error: 'The server returned an unexpected response. Reload the page and try again.' };
            }
            return { data: result.data };
        } catch (error) {
            if (signal.aborted) throw error;
            return { error: 'The request could not be completed. Check your connection and try again.' };
        }
    }

    const issues = useWebMCP({
        name: 'a11yengine_get_page_issues',
        description: 'Get active accessibility issues for the published page currently being edited. Results may be stale and do not establish scan coverage.',
        inputSchema: { type: 'object', properties: {}, additionalProperties: false },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        enabled,
        execute: (_input: Record<string, never>, { signal }) => read('issues', signal),
    });
    const findings = useWebMCP({
        name: 'a11yengine_get_issue_findings',
        description: 'Get the latest recorded finding locations for an issue on the published page currently being edited. Locations may be stale and journey findings can require a different page state.',
        inputSchema: { type: 'object', properties: { issueId: { type: 'integer', minimum: 1, description: 'The issue identifier from the page issues.' } }, required: ['issueId'], additionalProperties: false },
        annotations: { readOnlyHint: true, untrustedContentHint: true },
        enabled,
        execute: (input: { issueId?: unknown }, { signal }) => {
            if (typeof input.issueId !== 'number' || !Number.isSafeInteger(input.issueId) || input.issueId < 1) {
                return { error: 'Provide a positive integer issue ID.' };
            }
            return read('findings', signal, input.issueId);
        },
    });

    useEffect(() => {
        if (issues.error) console.error('A11yEngine WebMCP issue tool registration failed:', issues.error);
        if (findings.error) console.error('A11yEngine WebMCP finding tool registration failed:', findings.error);
    }, [issues.error, findings.error]);

    return null;
}
