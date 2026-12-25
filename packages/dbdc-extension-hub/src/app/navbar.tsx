// The chrome of the hub: a dark bar at the top with the brand of DBDC Studio (src/app/navbar.tsx there), the registry on
// GitHub and the color scheme, and the page below it.
import * as React from 'react';
import symbols from '@akohn/dashql-svg-symbols';
import { useLocation, useNavigate } from 'react-router-dom';

import { APP_NAME, BrandLogo } from '../config/brand.js';
import { useColorSchemeToggle } from '../config/color_scheme.js';
import { useRegistrySetup } from '../registry/registry_provider.js';
import { LANDING_PATH, usePageLocation } from './routes.js';
import * as styles from './navbar.module.css';

/// An icon of the symbol atlas
export const SymbolIcon = (props: { icon: string; size?: number; className?: string }) => (
    <svg className={props.className} width={`${props.size ?? 16}px`} height={`${props.size ?? 16}px`} aria-hidden="true">
        <use xlinkHref={`${symbols}#${props.icon}`} />
    </svg>
);

/// The brand in the top left corner, a click leads to the landing page
const Brand = () => {
    const navigate = useNavigate();
    const pageLocation = usePageLocation();
    return (
        <button type="button" className={styles.brand} aria-label={`${APP_NAME}, home`} data-testid="brand-home" onClick={() => navigate(pageLocation(LANDING_PATH))}>
            <BrandLogo height={13} />
            <span className={styles.brand_separator} aria-hidden="true" />
            <span className={styles.brand_name}>{APP_NAME}</span>
        </button>
    );
};

/// The lists of the registry on GitHub
const RegistryLink = () => {
    const setup = useRegistrySetup();
    if (setup.status !== 'ready' && setup.status !== 'unconfigured') return null;
    const label = 'The registry on GitHub';
    return (
        <a className={styles.top_bar_button} href={`https://github.com/${setup.config.registry.repository}`} target="_blank" rel="noopener noreferrer" aria-label={label} title={label}>
            <SymbolIcon icon="github" size={16} />
        </a>
    );
};

/// Switches between the light and the dark color scheme, the icon shows the scheme that a click switches to
const ColorSchemeButton = () => {
    const [scheme, toggle] = useColorSchemeToggle();
    const label = scheme === 'dark' ? 'Switch to light mode' : 'Switch to dark mode';
    return (
        <button type="button" className={styles.top_bar_button} onClick={toggle} aria-label={label} title={label} data-testid="color-scheme-toggle">
            <SymbolIcon icon={scheme === 'dark' ? 'sun_16' : 'moon_16'} size={14} />
        </button>
    );
};

/// The bar at the top and the page below it. The landing page is always dark, it has no switch of the color scheme.
export function NavBarContainer(props: { children: React.ReactNode }): React.ReactElement {
    const { pathname } = useLocation();
    return (
        <div className={styles.container}>
            <header className={styles.top_bar}>
                <Brand />
                <nav className={styles.top_bar_actions} aria-label="Links">
                    <RegistryLink />
                    {pathname !== LANDING_PATH && <ColorSchemeButton />}
                </nav>
            </header>
            <div className={styles.page_container}>{props.children}</div>
        </div>
    );
}
