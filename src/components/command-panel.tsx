import { useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { Mic, Monitor } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { Links } from '@/types';

type RecognitionEvent = Event & { results: SpeechRecognitionResultList };
type RecognitionError = Event & { error: string };
type Recognition = {
    continuous: boolean;
    interimResults: boolean;
    lang: string;
    onresult: ((event: RecognitionEvent) => void) | null;
    onerror: ((event: RecognitionError) => void) | null;
    onend: (() => void) | null;
    start: () => void;
    abort: () => void;
};
type RecognitionWindow = Window & {
    SpeechRecognition?: new () => Recognition;
    webkitSpeechRecognition?: new () => Recognition;
};

const destinations: { key: keyof Links; label: string; commands: string[] }[] = [
    { key: 'overview', label: 'Overview', commands: ['overview', 'go to overview', 'open overview'] },
    { key: 'issues', label: 'Issues', commands: ['issues', 'go to issues', 'open issues'] },
    { key: 'clusters', label: 'Issue Clusters', commands: ['issue clusters', 'go to issue clusters', 'open issue clusters'] },
    { key: 'priorities', label: 'Risk Priorities', commands: ['risk priorities', 'go to risk priorities', 'open risk priorities'] },
    { key: 'content', label: 'Content Audit', commands: ['content audit', 'go to content audit', 'open content audit'] },
    { key: 'scans', label: 'Scans', commands: ['scans', 'go to scans', 'open scans'] },
    { key: 'settings', label: 'Settings', commands: ['settings', 'go to settings', 'open settings'] },
];

export function CommandPanel({ links, canScan, openScan }: {
    links: Links;
    canScan: boolean;
    openScan: () => void;
}) {
    const id = useId();
    const dialogRef = useRef<HTMLDialogElement>(null);
    const headingRef = useRef<HTMLHeadingElement>(null);
    const triggerRef = useRef<HTMLButtonElement>(null);
    const recognitionRef = useRef<Recognition | null>(null);
    const [open, setOpen] = useState(false);
    const [consent, setConsent] = useState(false);
    const [listening, setListening] = useState(false);
    const [command, setCommand] = useState('');
    const [destination, setDestination] = useState<keyof Links | null>(null);
    const [message, setMessage] = useState('');
    const recognitionWindow = window as RecognitionWindow;
    const RecognitionConstructor = recognitionWindow.SpeechRecognition ?? recognitionWindow.webkitSpeechRecognition;

    useEffect(() => () => {
        const recognition = recognitionRef.current;
        if (recognition) {
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            recognition.abort();
            recognitionRef.current = null;
        }
    }, []);

    function stopListening() {
        const recognition = recognitionRef.current;
        recognitionRef.current = null;
        if (recognition) {
            recognition.onresult = null;
            recognition.onerror = null;
            recognition.onend = null;
            recognition.abort();
        }
        setListening(false);
    }

    function close(restoreFocus: boolean) {
        stopListening();
        dialogRef.current?.close();
        setOpen(false);
        setConsent(false);
        setMessage('');
        setDestination(null);
        if (restoreFocus) triggerRef.current?.focus();
    }

    function startListening() {
        if (!RecognitionConstructor || !consent || recognitionRef.current) return;
        let recognition: Recognition;
        try {
            recognition = new RecognitionConstructor();
        } catch {
            setMessage('Speech recognition could not start. Check microphone permissions or type a command.');
            return;
        }
        recognitionRef.current = recognition;
        recognition.continuous = false;
        recognition.interimResults = false;
        recognition.lang = document.documentElement.lang || navigator.language;
        recognition.onresult = event => {
            const transcript = event.results[0]?.[0]?.transcript;
            if (transcript) {
                setCommand(transcript);
                setDestination(null);
                setMessage('Speech recognized. Review the command and select Run command.');
            } else {
                setMessage('No speech was recognized. Try again or type a command.');
            }
        };
        recognition.onerror = event => {
            stopListening();
            setMessage(`Speech recognition failed (${event.error}). Try again or type a command.`);
        };
        recognition.onend = () => {
            if (recognitionRef.current === recognition) recognitionRef.current = null;
            setListening(false);
        };
        try {
            recognition.start();
            setListening(true);
            setMessage('Listening. Select Stop listening to stop.');
        } catch {
            recognitionRef.current = null;
            setListening(false);
            setMessage('Speech recognition could not start. Check microphone permissions or type a command.');
        }
    }

    function runCommand(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        const normalized = command.trim().toLowerCase().replace(/[.!?]+$/, '').trim();
        setDestination(null);
        if (['start a scan', 'start scan', 'queue a scan', 'queue scan'].includes(normalized)) {
            if (!canScan) {
                setMessage('A scan cannot be queued now. Select a property in Settings and wait for any pending action to finish.');
                return;
            }
            close(true);
            openScan();
            return;
        }
        const match = destinations.find(item => item.commands.includes(normalized));
        if (match) {
            setDestination(match.key);
            setMessage(`Command recognized. Select Open ${match.label} to continue.`);
        } else {
            setMessage('Command not recognized. Choose an option above or try a screen name.');
        }
    }

    return <>
        <Button
            ref={triggerRef}
            type="button"
            variant="ghost"
            className="a11ye-command-trigger min-h-11"
            aria-haspopup="dialog"
            aria-expanded={open}
            aria-controls={id}
            onClick={() => {
                dialogRef.current?.show();
                setOpen(true);
                headingRef.current?.focus();
            }}
        >
            <Monitor aria-hidden="true" /><span>Command</span>
        </Button>
        <dialog
            ref={dialogRef}
            id={id}
            className="a11ye-command-panel"
            aria-labelledby={`${id}-title`}
            onKeyDown={event => {
                if (event.key === 'Escape') {
                    event.preventDefault();
                    close(true);
                }
            }}
            onBlur={event => {
                if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) close(false);
            }}
        >
            <div className="a11ye-command-heading">
                <h2 ref={headingRef} id={`${id}-title`} tabIndex={-1}>Voice command</h2>
                <Button type="button" variant="outline" onClick={() => close(true)}>Close</Button>
            </div>
            <p>Move around the app by voice. The microphone is off until you start it.</p>
            {RecognitionConstructor ? <>
                <label className="a11ye-command-consent">
                    <input type="checkbox" checked={consent} onChange={event => {
                        setConsent(event.target.checked);
                        if (!event.target.checked) stopListening();
                    }} />
                    <span>I agree to use my browser's speech recognition. Audio may be sent to the browser provider for processing.</span>
                </label>
                <Button type="button" className="a11ye-command-listen" disabled={!consent && !listening} onClick={() => {
                    if (listening) {
                        stopListening();
                        setMessage('Listening stopped.');
                    } else {
                        startListening();
                    }
                }}>
                    <Mic aria-hidden="true" />{listening ? 'Stop listening' : 'Start listening'}
                </Button>
            </> : <p>Voice recognition is not available in this browser. Type or select a command instead.</p>}
            <p className="a11ye-command-examples-label">Try saying, or select:</p>
            <div className="a11ye-command-examples">
                <a href={links.issues}>Go to Issues</a>
                <a href={links.clusters}>Open Issue Clusters</a>
                <a href={links.content}>Open Content Audit</a>
                <Button type="button" variant="outline" disabled={!canScan} onClick={() => {
                    close(true);
                    openScan();
                }}>Start a scan</Button>
            </div>
            <form onSubmit={runCommand}>
                <label htmlFor={`${id}-input`}>Or type a command</label>
                <input id={`${id}-input`} value={command} onChange={event => {
                    setCommand(event.target.value);
                    setDestination(null);
                }} />
                <Button type="submit" variant="outline">Run command</Button>
            </form>
            <p role="status" className="a11ye-command-status">{message}</p>
            {destination && <a className="a11ye-command-result" href={links[destination]}>
                Open {destinations.find(item => item.key === destination)?.label}
            </a>}
            <p className="a11ye-command-note">Commands never start a scan or change content without a confirmation.</p>
        </dialog>
    </>;
}
