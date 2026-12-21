import { useRef } from 'react';
import type { Backend } from '../../backend';
import { IconButton } from '../Controls';
import { AudioFileIcon } from '../icons';
import type { RunAction } from './runAction';

/** Plays an audio file chosen from disk through the rack. */
export function AudioFileButton({ backend, run }: { backend: Backend; run: RunAction }) {
    const fileInput = useRef<HTMLInputElement>(null);
    return (
        <>
            <IconButton
                className="header-load"
                label="Play an audio file"
                info="audioFile"
                onClick={() => fileInput.current?.click()}
            >
                <AudioFileIcon />
            </IconButton>
            <input
                ref={fileInput}
                type="file"
                accept="audio/*"
                hidden
                onChange={(event) => {
                    const file = event.target.files?.[0];
                    if (file && backend.loadFile) {
                        void run(() => backend.loadFile!(file));
                    }
                    event.target.value = '';
                }}
            />
        </>
    );
}
