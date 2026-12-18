// A box with code, selectable, with a button that copies it
import * as React from 'react';
import { classNames } from '@akohn/dashql-react/dom/classnames';

import { CopyButton } from './copy_button.js';
import * as styles from './code_box.module.css';

export function CodeBox(props: {
    code: string;
    /// The label of the button, e.g. Copy the statements
    copyLabel: string;
    /// Long lines wrap instead of being scrolled, e.g. a command with a URL
    wrap?: boolean;
}): React.ReactElement {
    return (
        <div className={styles.box}>
            <div className={styles.actions}><CopyButton value={props.code} label={props.copyLabel} /></div>
            <pre className={classNames(styles.text, props.wrap && styles.text_wrap)}>{props.code}</pre>
        </div>
    );
}
