import { useState } from 'react';
import type { Backend, BackendStatus } from '../../backend';
import { shortTabTitle } from '../../format';
import { PowerIcon } from '../icons';
import type { RunAction } from './runAction';

/**
 * Starts and stops processing. It blinks when the window opens, until the blink ends or it is
 * clicked.
 */
export function CaptureButton({
    backend,
    status,
    busy,
    run,
}: {
    backend: Backend;
    status: BackendStatus;
    busy: boolean;
    run: RunAction;
}) {
    const [blink, setBlink] = useState(true);
    return (
        <button
            type="button"
            className={`capture ${status.active ? 'on' : ''} ${blink ? 'blink' : ''}`}
            disabled={busy}
            onAnimationEnd={() => setBlink(false)}
            onClick={() => {
                setBlink(false);
                void run(() => (status.active ? backend.stop() : backend.start()));
            }}
        >
            <PowerIcon />
            <span className="capture-text">
                <span className="capture-state">
                    {status.active
                        ? 'Processing'
                        : backend.kind === 'local'
                          ? 'Play demo'
                          : 'Process tab'}
                </span>
                <span className="capture-label">{shortTabTitle(status.label)}</span>
            </span>
        </button>
    );
}
