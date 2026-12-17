// A shimmering placeholder while the registry loads. The Skeleton of @akohn/dashql-react would bring the runtime of
// DashQL into the bundle, through its card placeholder.
import * as React from 'react';

import * as styles from './placeholder.module.css';

export function Placeholder(props: { lines?: number }): React.ReactElement {
    return (
        <div className={styles.placeholder} aria-hidden="true">
            {Array.from({ length: props.lines ?? 3 }, (_, i) => <div key={i} className={styles.line} />)}
        </div>
    );
}
