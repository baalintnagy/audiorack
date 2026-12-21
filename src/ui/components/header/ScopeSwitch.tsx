import type { RackScope } from '../../../shared/storage';
import { Segmented } from '../Controls';
import { AllTabsIcon, ThisTabIcon } from '../icons';

/** Switches the tab between a rack of its own and the rack shared by all tabs. */
export function ScopeSwitch({
    scope,
    onChange,
}: {
    scope: RackScope;
    onChange: (scope: RackScope) => void;
}) {
    return (
        <div className="scope-switch">
            <Segmented
                value={scope}
                info="scope"
                options={[
                    {
                        value: 'tab',
                        label: 'This tab',
                        icon: <ThisTabIcon />,
                        title: 'This tab: a rack of its own, started from a copy of the All tabs rack',
                    },
                    {
                        value: 'shared',
                        label: 'All tabs',
                        icon: <AllTabsIcon />,
                        title: 'All tabs: follow the rack shared by every tab set to it',
                    },
                ]}
                onChange={onChange}
            />
        </div>
    );
}
