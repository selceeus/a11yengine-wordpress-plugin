import { createContext, useContext, useId, useState, type ReactNode } from 'react';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { NativeSelect, NativeSelectOption } from '@/components/ui/native-select';
import type { StatusAction } from '@/types';

const statuses: Record<string, string> = { open: 'Open', in_progress: 'In progress', resolved: 'Resolved', ignored: 'Ignored', false_positive: 'False positive' };

type Context = { action?: StatusAction; saved: Record<number, string>; setSaved: (id: number, status: string) => void };

const StatusContext = createContext<Context>({ saved: {}, setSaved: () => {} });

export function useCurrentIssueStatus(issue: { id: number; status: string }): string {
    const { saved } = useContext(StatusContext);
    return saved[issue.id] ?? issue.status;
}

/** Keeps every listing of an issue in one view showing the status that was last saved. */
export function StatusProvider({ action, children }: { action?: StatusAction; children: ReactNode }) {
    const [saved, setAll] = useState<Record<number, string>>({});
    const setSaved = (id: number, status: string) => setAll(current => ({ ...current, [id]: status }));
    return <StatusContext.Provider value={{ action, saved, setSaved }}>{children}</StatusContext.Provider>;
}

export function StatusHistoryNotice({ id }: { id: string }) {
    const { action } = useContext(StatusContext);
    return action ? <p id={id} className="text-sm">Status changes are logged in A11yEngine under the API key, not the individual WordPress user.</p> : null;
}

export function IssueStatus({ issue, historyDescriptionId }: { issue: { id: number; status: string }; historyDescriptionId: string }) {
    const { action, saved, setSaved } = useContext(StatusContext);
    const id = useId();
    const current = saved[issue.id] ?? issue.status;
    const [choice, setChoice] = useState<string | null>(null);
    const [state, setState] = useState({ busy: false, error: false, message: '' });
    const selected = choice ?? current;

    if (!action) return <span>{statuses[current] ?? current}</span>;

    async function save() {
        if (!action || state.busy || selected === current) return;
        setState({ busy: true, error: false, message: 'Saving status...' });
        try {
            const body = new FormData();
            body.set('action', 'a11yengine_issue_status');
            body.set('issue_id', String(issue.id));
            body.set('status', selected);
            body.set('_wpnonce', action.nonce);
            const response = await fetch(action.ajaxUrl, { method: 'POST', credentials: 'same-origin', body, redirect: 'error', headers: { Accept: 'application/json' } });
            const result: { success?: boolean; data?: { message?: string } } | null = await response.json();
            const message = result?.data?.message;
            if (!message) throw new Error('Unexpected response.');
            const success = result.success === true && response.ok;
            if (success) {
                setSaved(issue.id, selected);
                setChoice(null);
            }
            setState({ busy: false, error: !success, message });
        } catch {
            setState({ busy: false, error: true, message: 'The status change could not be confirmed. Reload the page to check before trying again.' });
        }
    }

    return <div className="space-y-2">
        <Label htmlFor={id} className="sr-only">Status for issue {issue.id}</Label>
        <div className="flex flex-wrap items-center gap-2">
            <NativeSelect id={id} aria-describedby={historyDescriptionId} className="h-11" value={selected} onChange={event => { setChoice(event.target.value); setState({ busy: false, error: false, message: '' }); }}>
                {Object.entries(statuses).map(([value, name]) => <NativeSelectOption key={value} value={value}>{name}</NativeSelectOption>)}
            </NativeSelect>
            <Button type="button" variant="outline" className="min-h-11 aria-disabled:opacity-50" aria-disabled={state.busy || selected === current} onClick={save}>Save<span className="sr-only"> status for issue {issue.id}</span></Button>
        </div>
        <p role="status" className="max-w-64 text-sm whitespace-normal">{state.error ? '' : state.message}</p>
        {state.error && <p role="alert" className="max-w-64 text-sm whitespace-normal text-destructive">{state.message}</p>}
    </div>;
}
