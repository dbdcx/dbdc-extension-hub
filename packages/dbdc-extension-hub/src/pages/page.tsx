// The parts that the pages of the hub share, those of the service pages of DBDC Studio (src/service/service_page.tsx
// there): the white card of the page with its header, sections, status labels and a table that turns into
// a list of rows when its container is as narrow as a phone.
import * as React from 'react';
import { IndicatorStatus, StatusIndicator } from '@akohn/dashql-react/components/status_indicator';
import { ButtonSize, ButtonVariant, IconButton } from '@akohn/dashql-react/components/button';
import { SymbolIcon } from '@akohn/dashql-react/components/symbol_icon';
import { classNames } from '@akohn/dashql-react/dom/classnames';

import * as styles from './page.module.css';

/// A container narrower than this gets the layout of a phone (NARROW_CONTAINER_WIDTH of DashQL)
export const NARROW_CONTAINER_WIDTH = 600;

/// Is the element narrower than `width`? Follows the size of the element, not the window.
export function useNarrow(ref: React.RefObject<HTMLElement | null>, width = NARROW_CONTAINER_WIDTH): boolean {
    const [narrow, setNarrow] = React.useState(false);
    React.useLayoutEffect(() => {
        const element = ref.current;
        if (element == null) return;
        const update = () => setNarrow(element.getBoundingClientRect().width < width);
        update();
        const observer = new ResizeObserver(update);
        observer.observe(element);
        return () => observer.disconnect();
    }, [ref, width]);
    return narrow;
}

/// A tab of a TabBar
export interface Tab {
    key: string;
    label: string;
    /// A number next to the label, e.g. of the functions
    count?: number;
    selected: boolean;
    onSelect: () => void;
}

/// Tabs with an underline that sits on the line below them, the parts of a page in its header
export function TabBar(props: { tabs: Tab[]; 'aria-label': string; className?: string }): React.ReactElement {
    return (
        <nav className={classNames(styles.tabs, props.className)} aria-label={props['aria-label']}>
            {props.tabs.map(tab => (
                <button key={tab.key} type="button"
                    className={classNames(styles.tab, tab.selected && styles.tab_selected)}
                    data-page-tab={tab.key}
                    aria-current={tab.selected ? 'page' : undefined}
                    onClick={tab.onSelect}>
                    {tab.label}
                    {tab.count != null && <span className={styles.tab_count}>{tab.count}</span>}
                </button>
            ))}
        </nav>
    );
}

interface PageProps {
    /// The id of the page, `data-page` of its root
    id: string;
    title: React.ReactNode;
    /// Left of the title, e.g. a logo
    icon?: React.ReactNode;
    /// Next to the title, e.g. tags
    badges?: React.ReactNode;
    description?: React.ReactNode;
    /// The buttons at the end of the header
    actions?: React.ReactNode;
    /// A button back in front of the title, e.g. from an extension to the list
    back?: { label: string; onClick: () => void };
    /// The parts of a page as tabs below the header
    tabs?: Tab[];
    children: React.ReactNode;
}

const ChevronLeftIcon = SymbolIcon('chevron_left_16');

/// A page: a white card in front of the chrome, its header with the title, and the content
export function Page(props: PageProps): React.ReactElement {
    return (
        <div className={styles.page} data-page={props.id}>
            <div className={styles.card}>
                <header className={styles.header}>
                    <div className={styles.header_text}>
                        <div className={styles.title_row}>
                            {props.back != null && (
                                <IconButton variant={ButtonVariant.Invisible} size={ButtonSize.Small} className={styles.back} aria-label={`Back to ${props.back.label}`} onClick={props.back.onClick} data-testid="back">
                                    <ChevronLeftIcon size={16} />
                                </IconButton>
                            )}
                            {props.icon}
                            <h1 className={styles.title}>{props.title}</h1>
                            {props.badges}
                        </div>
                        {props.description != null && <p className={styles.description}>{props.description}</p>}
                    </div>
                    {props.actions != null && <div className={styles.header_actions}>{props.actions}</div>}
                    {props.tabs != null && <TabBar aria-label="Parts of the page" tabs={props.tabs} />}
                </header>
                <main className={styles.content}>{props.children}</main>
            </div>
        </div>
    );
}

/// A section of a page, a card with a title
export function Section(props: {
    title?: React.ReactNode;
    actions?: React.ReactNode;
    children: React.ReactNode;
    /// No padding, e.g. for a table that reaches the edges
    flush?: boolean;
    className?: string;
    'data-testid'?: string;
}): React.ReactElement {
    return (
        <section className={classNames(styles.section, props.className)} data-testid={props['data-testid']}>
            {(props.title != null || props.actions != null) && (
                <header className={styles.section_header}>
                    {props.title != null && <h2 className={styles.section_title}>{props.title}</h2>}
                    {props.actions != null && <div className={styles.section_actions}>{props.actions}</div>}
                </header>
            )}
            <div className={props.flush ? styles.section_body_flush : styles.section_body}>{props.children}</div>
        </section>
    );
}

/// The states of a thing, their colors are reserved for them
export type Status = 'good' | 'critical' | 'neutral' | 'running';

const STATUS_INDICATORS: Record<Status, IndicatorStatus> = {
    good: IndicatorStatus.Succeeded,
    critical: IndicatorStatus.Failed,
    running: IndicatorStatus.Running,
    neutral: IndicatorStatus.None,
};

/// A state with its glyph and its label, never color alone
export function StatusLabel(props: { status: Status; label: string }): React.ReactElement {
    return (
        <span className={styles.status_label} data-status={props.status}>
            <span className={styles.status_dot} aria-hidden="true">
                <StatusIndicator status={STATUS_INDICATORS[props.status]} width="14px" height="14px" />
            </span>
            {props.label}
        </span>
    );
}

export interface Column<Row> {
    key: string;
    header: string;
    render: (row: Row) => React.ReactNode;
    align?: 'start' | 'end';
    /// The width of the column in a wide table, e.g. '120px'
    width?: string;
    /// Where the column shows in a narrow list: the title line, the line below it, or not at all
    narrow?: 'title' | 'trailing' | 'detail' | 'hidden';
    mono?: boolean;
    /// The column takes the room that the others leave and truncates its text
    fill?: boolean;
    /// The text wraps instead of being truncated, e.g. a description
    wrap?: boolean;
}

interface ResponsiveTableProps<Row> {
    columns: Column<Row>[];
    rows: Row[];
    rowKey: (row: Row) => string;
    onRowClick?: (row: Row) => void;
    selectedKey?: string | null;
    'aria-label': string;
    /// Shown without rows
    empty?: string;
}

/// A table that shows its rows as a list of two lines when its container is as narrow as a phone
export function ResponsiveTable<Row>(props: ResponsiveTableProps<Row>): React.ReactElement {
    const ref = React.useRef<HTMLDivElement>(null);
    const narrow = useNarrow(ref);
    const { columns, rows, rowKey, onRowClick } = props;
    const body = rows.length === 0 ? (
        <div className={styles.table_empty}>{props.empty ?? 'Nothing to show'}</div>
    ) : narrow ? (
        <ul className={styles.list} aria-label={props['aria-label']}>
            {rows.map(row => {
                const key = rowKey(row);
                const cells = (where: Column<Row>['narrow']) => columns.filter(column => (column.narrow ?? 'detail') === where);
                const content = (
                    <>
                        <div className={styles.list_line}>
                            <span className={styles.list_title}>
                                {cells('title').map(column => <span key={column.key} className={column.mono ? styles.mono : undefined}>{column.render(row)}</span>)}
                            </span>
                            <span className={styles.list_trailing}>
                                {cells('trailing').map(column => <span key={column.key}>{column.render(row)}</span>)}
                            </span>
                        </div>
                        <div className={styles.list_detail}>
                            {cells('detail').map(column => (
                                <span key={column.key} className={column.mono ? styles.mono : undefined}>{column.render(row)}</span>
                            ))}
                        </div>
                    </>
                );
                return (
                    <li key={key} className={classNames(styles.list_row, key === props.selectedKey && styles.row_selected)}>
                        {onRowClick != null
                            ? <button type="button" className={styles.list_button} onClick={() => onRowClick(row)}>{content}</button>
                            : content}
                    </li>
                );
            })}
        </ul>
    ) : (
        <table className={styles.table} aria-label={props['aria-label']}>
            <thead>
                <tr>
                    {columns.map(column => (
                        <th key={column.key} style={{ width: column.width }} className={column.align === 'end' ? styles.align_end : undefined}>
                            {column.header}
                        </th>
                    ))}
                </tr>
            </thead>
            <tbody>
                {rows.map(row => {
                    const key = rowKey(row);
                    return (
                        <tr
                            key={key}
                            className={classNames(onRowClick != null && styles.row_clickable, key === props.selectedKey && styles.row_selected)}
                            onClick={onRowClick == null ? undefined : () => onRowClick(row)}
                            tabIndex={onRowClick == null ? undefined : 0}
                            onKeyDown={onRowClick == null ? undefined : event => {
                                if (event.key === 'Enter' || event.key === ' ') {
                                    event.preventDefault();
                                    onRowClick(row);
                                }
                            }}
                        >
                            {columns.map(column => (
                                <td key={column.key} className={classNames(column.align === 'end' && styles.align_end, column.mono && styles.mono, column.fill && styles.cell_fill, column.wrap && styles.cell_wrap)}>
                                    {column.render(row)}
                                </td>
                            ))}
                        </tr>
                    );
                })}
            </tbody>
        </table>
    );
    return <div ref={ref} className={styles.table_container}>{body}</div>;
}

/// A list of label and value pairs, a row each. A dense one has short values: the pairs are next to each other, the
/// label above its value.
export function KeyValueList(props: { items: [string, React.ReactNode][]; dense?: boolean }): React.ReactElement {
    if (props.dense) {
        return (
            <dl className={styles.key_values_dense}>
                {props.items.map(([key, value]) => (
                    <div key={key}>
                        <dt>{key}</dt>
                        <dd>{value}</dd>
                    </div>
                ))}
            </dl>
        );
    }
    return (
        <dl className={styles.key_values}>
            {props.items.map(([key, value]) => (
                <React.Fragment key={key}>
                    <dt>{key}</dt>
                    <dd>{value}</dd>
                </React.Fragment>
            ))}
        </dl>
    );
}

/// A row of controls above the content of a page, it wraps on a narrow window
export function Toolbar(props: { children: React.ReactNode }): React.ReactElement {
    return <div className={styles.toolbar}>{props.children}</div>;
}
