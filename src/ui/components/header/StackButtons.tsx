import { IconButton } from '../Controls';
import { CheckIcon, CopyIcon, PasteIcon } from '../icons';

/** Copying and pasting the whole stack, here or in another tab. */
export interface StackTransfer {
    done: 'copy' | 'paste' | undefined;
    available: boolean;
    copy: () => void;
    paste: () => void;
}

/** Copies the stack, or pastes the one copied last. */
export function StackButtons({ stack, busy }: { stack: StackTransfer; busy: boolean }) {
    return (
        <div className="header-actions">
            <IconButton
                className="header-window"
                label="Copy the stack"
                info="copyStack"
                hint={
                    stack.done === 'copy'
                        ? 'Copied'
                        : 'Copy the stack\nThe effects with their settings and on/off, the panel pins and whether this tab is processing'
                }
                onClick={stack.copy}
            >
                {stack.done === 'copy' ? <CheckIcon /> : <CopyIcon />}
            </IconButton>
            <IconButton
                className="header-window"
                label="Paste the copied stack"
                info="pasteStack"
                hint={
                    stack.done === 'paste'
                        ? 'Pasted'
                        : stack.available
                          ? 'Paste the copied stack\nReplaces this rack, its panel pins and whether this tab is processing'
                          : 'Nothing copied yet: copy a stack here or in another tab first'
                }
                disabled={!stack.available || busy}
                onClick={stack.paste}
            >
                {stack.done === 'paste' ? <CheckIcon /> : <PasteIcon />}
            </IconButton>
        </div>
    );
}
