// The label of a build, e.g. v0.0.1 or main 913e8df: plain text, so that a release and a build of main look alike
import * as React from 'react';
import { classNames } from '@akohn/dashql-react/dom/classnames';

import { shortCommit, type Channel } from '../registry/registry_rows.js';
import * as styles from './build_label.module.css';

export function BuildLabel(props: {
    build: { channel: Channel; version: string; commit: string };
    className?: string;
}): React.ReactElement {
    const { channel, version, commit } = props.build;
    return (
        <span className={classNames(styles.label, props.className)} data-channel={channel}>
            {channel === 'release' ? `v${version}` : `main ${shortCommit(commit)}`}
        </span>
    );
}
