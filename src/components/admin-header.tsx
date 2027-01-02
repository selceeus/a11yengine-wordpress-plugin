import { useId, useRef, useState, type KeyboardEvent } from 'react';
import {
    Calendar,
    CircleAlert,
    Hexagon,
    MenuIcon,
    RefreshCw,
    Scan,
    ShieldCheck,
    SquareCheck,
    SquareMenu,
} from 'lucide-react';
import { ActionForm, type AdminForms } from '@/components/admin-forms';
import { CommandPanel } from '@/components/command-panel';
import { Button } from '@/components/ui/button';
import type { AdminFormData, Links } from '@/types';

const navigation = [
    { key: 'overview', label: 'Overview', icon: <SquareMenu aria-hidden="true" /> },
    { key: 'issues', label: 'Issues', icon: <CircleAlert aria-hidden="true" /> },
    { key: 'clusters', label: 'Issue Clusters', icon: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor">
        <Hexagon x="7" y="1" size={10} strokeWidth={3} /><Hexagon x="2" y="12" size={10} strokeWidth={3} /><Hexagon x="12" y="12" size={10} strokeWidth={3} />
    </svg> },
    { key: 'priorities', label: 'Risk Priorities', icon: <ShieldCheck aria-hidden="true" /> },
    { key: 'content', label: 'Content Audit', icon: <SquareCheck aria-hidden="true" /> },
    { key: 'scans', label: 'Scans', icon: <Scan aria-hidden="true"><circle cx="12" cy="12" r="3" /></Scan> },
    { key: 'settings', label: 'Settings', icon: <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" /></svg> },
] satisfies { key: keyof Links; label: string; icon: React.ReactNode }[];

export function AdminHeader({ data, forms }: {
    data: AdminFormData & { links: Links };
    forms: Pick<AdminForms, 'data' | 'pending' | 'submit'>;
}) {
    const menuId = useId();
    const titleId = useId();
    const descriptionId = useId();
    const helpId = useId();
    const currentLabel = navigation.find(item => item.key === data.view)?.label ?? 'Overview';
    const [menuOpen, setMenuOpen] = useState(false);
    const dialogRef = useRef<HTMLDialogElement>(null);
    const menuButtonRef = useRef<HTMLButtonElement>(null);

    function closeDialog() {
        dialogRef.current?.close();
    }

    function handleNavigationKeyDown(event: KeyboardEvent<HTMLElement>) {
        if (event.key === 'Escape' && menuOpen) {
            event.preventDefault();
            setMenuOpen(false);
            menuButtonRef.current?.focus();
        }
    }

    return <header className="a11ye-admin-header">
        <div aria-hidden="true" className="a11ye-admin-stripe" />
        <div className="a11ye-admin-brand-row">
            <a className="a11ye-admin-brand" href={data.links.overview} aria-label="A11yEngine overview">
                <img src={data.logoUrl} alt="" width="192" height="30" />
            </a>
            <CommandPanel
                links={data.links}
                canScan={data.propertySelected && forms.pending === null}
                openScan={() => dialogRef.current?.showModal()}
            />
        </div>
        <div className="a11ye-admin-header-inner">
            <Button
                ref={menuButtonRef}
                id={`a11ye-admin-menu-trigger-${menuId}`}
                type="button"
                variant="outline"
                className="a11ye-admin-menu-trigger min-h-11 bg-white"
                aria-controls={menuId}
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen(open => !open)}
                onKeyDown={handleNavigationKeyDown}
            >
                <MenuIcon aria-hidden="true" />
                Menu <span aria-hidden="true">·</span> {currentLabel}
            </Button>
            <nav
                id={menuId}
                className="a11ye-admin-navigation"
                aria-label="A11yEngine"
                data-open={menuOpen}
                onKeyDown={handleNavigationKeyDown}
            >
                <ul>
                    {navigation.map(item => <li key={item.key}>
                        <a href={data.links[item.key]} aria-current={data.view === item.key ? 'page' : undefined}>
                            {item.icon}
                            {item.label}
                        </a>
                    </li>)}
                </ul>
            </nav>
            <div className="a11ye-admin-actions">
                <ActionForm action="refresh" forms={forms}>
                    <Button type="submit" variant="outline" className="a11ye-admin-refresh min-h-11 bg-white"><RefreshCw aria-hidden="true" />Refresh Data</Button>
                </ActionForm>
                <Button
                    type="button"
                    className="a11ye-admin-queue min-h-11"
                    disabled={!data.propertySelected || forms.pending !== null}
                    aria-describedby={!data.propertySelected ? helpId : undefined}
                    onClick={() => dialogRef.current?.showModal()}
                >
                    <Calendar aria-hidden="true" />Queue Scan
                </Button>
                {!data.propertySelected && <span id={helpId} className="a11ye-admin-action-help">Select a property in Settings to queue a scan.</span>}
            </div>
        </div>
        <dialog ref={dialogRef} className="a11ye-admin-dialog" aria-labelledby={titleId} aria-describedby={descriptionId}>
            <h2 id={titleId}>Queue a property scan?</h2>
            <p id={descriptionId}>This queues a scan of the entire selected property using its default configuration. Results are not available until the scan completes.</p>
            <ActionForm action="scan" forms={forms} beforeSubmit={closeDialog}>
                <label className="a11ye-admin-confirmation">
                    <input type="checkbox" name="confirm_scan" value="1" required />
                    <span>I understand this queues a scan of the entire property using its default configuration.</span>
                </label>
                <div className="a11ye-admin-dialog-actions">
                    <Button type="button" variant="outline" autoFocus onClick={closeDialog}>Cancel</Button>
                    <Button type="submit">Confirm and queue scan</Button>
                </div>
            </ActionForm>
        </dialog>
    </header>;
}
