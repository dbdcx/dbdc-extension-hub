// The landing page: the cloud that the blocks of the extensions build, the number of extensions and a search, which
// leads to the list
import * as React from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';

import { EXTENSIONS_PATH, usePageLocation } from '../app/routes.js';
import { SymbolIcon } from '../app/navbar.js';
import { BlockCloud } from '../landing/block_cloud.js';
import { useExtensions, useRegistrySetup } from '../registry/registry_provider.js';
import { matchesSearch, type Extension } from '../registry/registry_rows.js';
import * as styles from './landing_page.module.css';

/// The easter egg: /?hohoho=1 shows a Christmas tree in place of the cloud
const CHRISTMAS_PARAMETER = 'hohoho';

const NO_EXTENSIONS: Extension[] = [];

export function LandingPage(): React.ReactElement {
    const setup = useRegistrySetup();
    const [loadable] = useExtensions();
    const navigate = useNavigate();
    const pageLocation = usePageLocation();
    const [params] = useSearchParams();
    const [search, setSearch] = React.useState('');
    const stage = React.useRef<HTMLDivElement>(null);

    const extensions = loadable?.status === 'ready' ? loadable.result.value : null;
    const matches = React.useMemo(
        () => search.trim() === '' ? null : new Set((extensions ?? []).filter(extension => matchesSearch(extension, search)).map(extension => extension.name)),
        [extensions, search],
    );

    // The list was at / before, a link to a search leads to it
    if (params.has('q')) return <Navigate to={{ pathname: EXTENSIONS_PATH, search: `?${params}` }} replace />;

    const submit = (event: React.FormEvent) => {
        event.preventDefault();
        const location = pageLocation(EXTENSIONS_PATH);
        const query = new URLSearchParams(location.search);
        if (search.trim() !== '') query.set('q', search.trim());
        void navigate({ ...location, search: query.size === 0 ? '' : `?${query}` });
    };

    const unavailable = setup.status === 'failed' || setup.status === 'unconfigured' || loadable?.status === 'failed';
    return (
        <main className={styles.page} data-page="landing">
            <div className={styles.banner}>
                <BlockCloud stage={stage} extensions={extensions ?? NO_EXTENSIONS} matches={matches} christmas={params.get(CHRISTMAS_PARAMETER) === '1'} />
                <div ref={stage} className={styles.stage} />
                <div className={styles.content}>
                    <h1 className={styles.title} data-testid="extension-count" aria-live="polite">
                        {extensions != null
                            ? <><span className={styles.count}>{extensions.length}</span> {extensions.length === 1 ? 'extension' : 'extensions'} available</>
                            : unavailable ? 'The registry is not available' : 'Loading the extensions'}
                    </h1>
                    <form className={styles.search} role="search" onSubmit={submit}>
                        <SymbolIcon className={styles.search_icon} icon="search_16" size={16} />
                        <input
                            className={styles.search_input}
                            type="search"
                            enterKeyHint="search"
                            placeholder="Search the extensions"
                            aria-label="Search the extensions"
                            value={search}
                            onChange={event => setSearch(event.target.value)}
                            data-testid="landing-search"
                        />
                        <button type="submit" className={styles.search_button}>Search</button>
                    </form>
                    <Link className={styles.browse} to={pageLocation(EXTENSIONS_PATH)} data-testid="browse">
                        {unavailable ? 'Show what went wrong' : 'Browse all extensions'}
                    </Link>
                </div>
            </div>
        </main>
    );
}
