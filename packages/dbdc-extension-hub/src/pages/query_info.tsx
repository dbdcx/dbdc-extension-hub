// The SQL of a query of the registry with its rows and duration: the pages show what HyperDB read
import * as React from 'react';

import type { QueryResult } from '../registry/registry_client.js';
import { CopyButton } from './copy_button.js';
import { Section } from './page.js';
import * as styles from './query_info.module.css';

export function QueryInfo<T>(props: { result: QueryResult<T>; title: string }): React.ReactElement {
    const { result } = props;
    return (
        <Section
            title={props.title}
            data-testid="query-info"
            actions={(
                <>
                    <span className={styles.meta}>
                        {result.rows} {result.rows === 1 ? 'row' : 'rows'} in {result.elapsedMs.toFixed(0)} ms
                    </span>
                    <CopyButton value={result.sql} label="Copy the query" />
                </>
            )}
        >
            <pre className={styles.sql}>{result.sql}</pre>
        </Section>
    );
}
