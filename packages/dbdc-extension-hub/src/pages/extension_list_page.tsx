// The extensions of the registry: dbdcx-extensions.parquet as cards, with a search
import * as React from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Button, ButtonSize, ButtonVariant } from '@akohn/dashql-react/components/button';
import { Placeholder } from './placeholder.js';
import { SearchIcon, SyncIcon, CodeIcon } from '@akohn/dashql-react/components/symbol_icon';
import { TextInput } from '@akohn/dashql-react/components/text_input';

import { useExtensions, useRegistrySetup } from '../registry/registry_provider.js';
import { matchesSearch, type Extension } from '../registry/registry_rows.js';
import { ExtensionLogo } from './extension_logo.js';
import { formatAgo, formatDate } from './format.js';
import { Page, Section, Toolbar } from './page.js';
import { QueryInfo } from './query_info.js';
import { SetupStatus } from './setup_status.js';
import * as styles from './extension_list_page.module.css';

/// The path of the page of an extension
function extensionPath(name: string): string {
    return `/extensions/${encodeURIComponent(name)}`;
}

/// An extension as a card, a link to its page
function ExtensionCard(props: { extension: Extension }): React.ReactElement {
    const { extension } = props;
    const published = Math.max(...extension.channels.map(channel => channel.published.getTime()));
    return (
        <Link to={extensionPath(extension.name)} className={styles.card} data-extension={extension.name}
            title={`Last published ${formatAgo(new Date(published))}, on ${formatDate(new Date(published))}`}>
            <ExtensionLogo logo={extension.logo} title={extension.title} size={24} />
            <h2 className={styles.card_title}>{extension.title}</h2>
            <span className={styles.card_name}>{extension.name}</span>
        </Link>
    );
}

/// The cards while the extensions load
function CardSkeletons(): React.ReactElement {
    return (
        <div className={styles.grid} aria-busy="true">
            {[0, 1, 2].map(i => (
                <div key={i} className={styles.card_skeleton}><Placeholder lines={1} /></div>
            ))}
        </div>
    );
}

export function ExtensionListPage(): React.ReactElement {
    const setup = useRegistrySetup();
    const [extensions, reload] = useExtensions();
    const [params, setParams] = useSearchParams();
    const search = params.get('q') ?? '';
    const [showQuery, setShowQuery] = React.useState(false);

    const updateSearch = (value: string) => setParams(current => {
        const next = new URLSearchParams(current);
        if (value === '') next.delete('q');
        else next.set('q', value);
        return next;
    }, { replace: true });

    const ready = extensions?.status === 'ready' ? extensions.result : null;
    const shown = React.useMemo(
        () => (ready?.value ?? []).filter(extension => matchesSearch(extension, search)),
        [ready, search],
    );

    const actions = setup.status === 'ready' ? (
        <>
            <Button size={ButtonSize.Small} variant={showQuery ? ButtonVariant.Default : ButtonVariant.Invisible}
                leadingVisual={CodeIcon} onClick={() => setShowQuery(show => !show)} aria-pressed={showQuery}>
                Query
            </Button>
            <Button size={ButtonSize.Small} leadingVisual={SyncIcon} onClick={reload} disabled={extensions?.status === 'loading'}>
                Reload
            </Button>
        </>
    ) : undefined;

    return (
        <Page
            id="extensions"
            title="Extensions"
            description="The extensions of the registry of Database.com, with their functions, settings, examples and builds. HyperDB reads them in this browser, from the Parquet files that the registry publishes."
            actions={actions}
        >
            {setup.status !== 'ready' && <SetupStatus setup={setup} />}
            {setup.status === 'ready' && (extensions == null || extensions.status === 'loading') && <CardSkeletons />}
            {extensions?.status === 'failed' && (
                <Section title="The registry could not be read" data-testid="extensions-failed">
                    <pre className={styles.error}>{extensions.error}</pre>
                </Section>
            )}
            {ready != null && (
                <>
                    {showQuery && <QueryInfo title="The query of the extensions" result={ready} />}
                    <Toolbar>
                        <div className={styles.search}>
                            <TextInput
                                block
                                leadingVisual={SearchIcon}
                                placeholder="Search the extensions"
                                aria-label="Search the extensions"
                                value={search}
                                onChange={event => updateSearch(event.target.value)}
                                data-testid="extension-search"
                            />
                        </div>
                    </Toolbar>
                    {shown.length === 0
                        ? <div className={styles.empty}>No extension matches.</div>
                        : (
                            <div className={styles.grid} data-testid="extension-grid">
                                {shown.map(extension => <ExtensionCard key={extension.name} extension={extension} />)}
                            </div>
                        )}
                </>
            )}
        </Page>
    );
}
