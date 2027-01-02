import { useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react';
import type { AdminFormData, FormAction } from '@/types';

const actionLabels: Record<FormAction, string> = {
    connection: 'Saving connection',
    property: 'Selecting property',
    refresh: 'Refreshing data',
    scan: 'Requesting scan',
    generate: 'Requesting analysis',
    webmcp: 'Saving WebMCP setting',
    placement: 'Saving launcher position',
};

const uncertain: Partial<Record<FormAction, string>> = {
    scan: 'The scan may nevertheless have been queued; check the Scans screen before trying again.',
    generate: 'The analysis may nevertheless have been queued; reload the page to check before trying again.',
};

export function useAdminForms<T extends AdminFormData>(initialData: T) {
    const [data, setData] = useState(initialData);
    const [pending, setPending] = useState<FormAction | null>(null);
    const inFlight = useRef(false);
    const noticeRef = useRef<HTMLDivElement>(null);
    const focusResult = useRef(false);

    useEffect(() => {
        if (!pending && focusResult.current) {
            focusResult.current = false;
            noticeRef.current?.focus();
        }
    }, [data, pending]);

    async function submit(event: FormEvent<HTMLFormElement>, action: FormAction) {
        event.preventDefault();
        if (inFlight.current) return;
        const form = event.currentTarget;
        const body = new FormData(form);
        inFlight.current = true;
        setPending(action);
        setData(current => ({ ...current, notice: null }));
        try {
            const response = await fetch(data.ajaxUrl, {
                method: 'POST',
                credentials: 'same-origin',
                body,
                redirect: 'error',
                headers: { Accept: 'application/json' },
            });
            if (!response.headers.get('content-type')?.includes('application/json')) {
                throw new Error('The server did not return JSON. Your session may have expired; reload the page before trying again.');
            }
            const result: { success?: boolean; data?: T & { message?: string } } | null = await response.json();
            if (typeof result?.success !== 'boolean' || result.data?.view !== data.view || !result.data.notice) {
                throw new Error(result?.data?.message || 'The server returned an unexpected response. Reload the page before trying again.');
            }
            if (result.success !== response.ok || result.success === result.data.notice.error) {
                throw new Error('The server returned an inconsistent response. Reload the page before trying again.');
            }
            setData(result.data);
            if (result.success) {
                const key = form.elements.namedItem('api_key');
                if (key instanceof HTMLInputElement) key.value = '';
                const confirmation = form.elements.namedItem('confirm_scan');
                if (confirmation instanceof HTMLInputElement) confirmation.checked = false;
            }
        } catch (error) {
            const detail = error instanceof Error ? error.message : 'The request could not be completed.';
            setData(current => ({
                ...current,
                notice: {
                    error: true,
                    message: `${detail} ${uncertain[action] ?? 'Your changes may have been saved. Reload the page to check before trying again.'}`,
                },
            }));
        } finally {
            inFlight.current = false;
            focusResult.current = true;
            setPending(null);
        }
    }

    return { data, setData, pending, noticeRef, submit };
}

export type AdminForms<T extends AdminFormData = AdminFormData> = ReturnType<typeof useAdminForms<T>>;

export function FormStatus({ forms }: { forms: Pick<AdminForms, 'data' | 'pending' | 'noticeRef'> }) {
    const { data, pending, noticeRef } = forms;
    return <>
        <div role="status" aria-atomic="true">{pending ? `${actionLabels[pending]}...` : ''}</div>
        <div ref={noticeRef} tabIndex={-1} data-admin-action-notice role={data.notice?.error ? 'alert' : 'status'} aria-atomic="true" className={data.notice ? `border p-4 text-sm ${data.notice.error ? 'border-destructive text-destructive' : ''}` : undefined}>
            {data.notice?.message}
        </div>
    </>;
}

export function ActionForm<Action extends FormAction>({ action, children, forms, beforeSubmit }: {
    action: Action;
    children: ReactNode;
    forms: Pick<AdminForms, 'data' | 'pending' | 'submit'>;
    beforeSubmit?: () => void;
}) {
    const { data, pending, submit } = forms;
    const nonce = data.forms[action];
    if (!nonce) throw new Error(`Missing the form nonce for "${action}".`);
    return <form method="post" action={data.postUrl} onSubmit={event => { beforeSubmit?.(); void submit(event, action); }} aria-busy={pending === action} className="space-y-4">
        <input type="hidden" name="action" value={`a11yengine_${action}`} />
        <input type="hidden" name="_wpnonce" value={nonce} />
        <input type="hidden" name="screen" value={data.view} />
        {Object.entries(data.formQuery ?? {}).map(([name, value]) => <input key={name} type="hidden" name={name} value={value} />)}
        <fieldset disabled={pending !== null} className="space-y-4">{children}</fieldset>
    </form>;
}
