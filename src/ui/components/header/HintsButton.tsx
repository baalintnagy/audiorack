import { turnOnOff } from '../../format';
import { useHints } from '../../hints/HintsContext';
import { IconButton } from '../Controls';
import { InfoIcon } from '../icons';

/** Turns the hint bubbles on and off in every rack window. */
export function HintsButton() {
    const { enabled, setEnabled } = useHints();
    return (
        <IconButton
            className="header-window hints-switch"
            label="Hints"
            hint={turnOnOff('Hints', enabled)}
            info="hints"
            pressed={enabled}
            onClick={() => setEnabled(!enabled)}
        >
            <InfoIcon />
        </IconButton>
    );
}
