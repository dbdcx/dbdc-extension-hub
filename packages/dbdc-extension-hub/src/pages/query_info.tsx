// The SQL of a query of the registry with its rows and duration, what HyperDB read for a page: a line at the end of the
// page that opens
import * as React from 'react';

import type { QueryResult } from '../registry/registry_client.js';
import { CodeBox } from './code_box.js';
import * as styles from './query_info.module.css';

export function QueryInfo<T>(props: { result: QueryResult<T> }): React.ReactElement {
    const { result } = props;
    return (
        <details className={styles.query} data-testid="query-info">
            <summary className={styles.summary}>
                Read with HyperDB, {result.rows} {result.rows === 1 ? 'row' : 'rows'} in {result.elapsedMs.toFixed(0)} ms
            </summary>
            <CodeBox code={result.sql} copyLabel="Copy the query" />
        </details>
    );
}
