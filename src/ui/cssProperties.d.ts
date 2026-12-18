import 'react';

declare module 'react' {
    interface CSSProperties {
        /** Custom properties such as `--slot-color`, which the stylesheets read. */
        [property: `--${string}`]: string | number | undefined;
    }
}
