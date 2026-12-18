// A box with code, selectable, with a button that copies it
import * as React from 'react';

import { CopyButton } from './copy_button.js';
import * as styles from './code_box.module.css';

export function CodeBox(props: {
    code: string;
    /// The label of the button, e.g. Copy the statements
    copyLabel: string;
}): React.ReactElement {
    return (
        <div className={styles.box}>
            <div className={styles.actions}><CopyButton value={props.code} label={props.copyLabel} /></div>
            <pre className={styles.text}>{props.code}</pre>
        </div>
    );
}
