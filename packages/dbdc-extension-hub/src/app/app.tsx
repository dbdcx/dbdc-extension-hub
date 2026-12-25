// The entry of the DBDC Extension Hub: the landing page, the extensions of the registry and a page of every extension, in
// the chrome of DBDC Studio. The routes are paths, which _redirects rewrites to this page.

// The stylesheets of @akohn/dashql-react first: the modules of the pages come after them and win at equal specificity
import '@akohn/dashql-react/style.css';
import '@akohn/dashql-react/fonts/fonts.css';
import '@akohn/dashql-react/styles/colors.css';
import '@akohn/dashql-react/styles/tokens.css';
import '@akohn/dashql-react/styles/flavors/dbcom.css';
import '../styles/globals.css';

import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { restoreColorScheme } from '../config/color_scheme.js';
import { RegistryProvider } from '../registry/registry_provider.js';
import { ExtensionListPage } from '../pages/extension_list_page.js';
import { ExtensionPage } from '../pages/extension_page.js';
import { LandingPage } from '../pages/landing_page.js';
import { NavBarContainer } from './navbar.js';
import { EXTENSIONS_PATH, LANDING_PATH, usePageLocation } from './routes.js';
import * as backdropStyles from './backdrop.module.css';

restoreColorScheme();

/// An unknown path leads to the extensions
const UnknownPath = () => {
    const pageLocation = usePageLocation();
    return <Navigate to={pageLocation(EXTENSIONS_PATH)} replace />;
};

const root = createRoot(document.getElementById('root')!);
root.render(
    <React.StrictMode>
        <BrowserRouter>
            <RegistryProvider>
                <div className={backdropStyles.backdrop}>
                    <NavBarContainer>
                        <Routes>
                            <Route path={LANDING_PATH} element={<LandingPage />} />
                            <Route path={EXTENSIONS_PATH} element={<ExtensionListPage />} />
                            <Route path="/extensions/:name" element={<ExtensionPage />} />
                            <Route path="*" element={<UnknownPath />} />
                        </Routes>
                    </NavBarContainer>
                </div>
            </RegistryProvider>
        </BrowserRouter>
    </React.StrictMode>,
);
