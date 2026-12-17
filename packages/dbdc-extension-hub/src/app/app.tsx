// The entry of the DBDC Extension Hub: the extensions of the registry and a page of every extension, in the chrome of
// DBDC Studio. The routes live in the hash, so the site works under any path.

// The stylesheets of @akohn/dashql-react first: the modules of the pages come after them and win at equal specificity
import '@akohn/dashql-react/style.css';
import '@akohn/dashql-react/fonts/fonts.css';
import '@akohn/dashql-react/styles/colors.css';
import '@akohn/dashql-react/styles/tokens.css';
import '../styles/globals.css';
import '@akohn/dashql-react/styles/flavors/dbcom.css';

import * as React from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';

import { restoreColorScheme } from '../config/color_scheme.js';
import { RegistryProvider } from '../registry/registry_provider.js';
import { ExtensionListPage } from '../pages/extension_list_page.js';
import { ExtensionPage } from '../pages/extension_page.js';
import { NavBarContainer } from './navbar.js';
import * as backdropStyles from './backdrop.module.css';

restoreColorScheme();

const root = createRoot(document.getElementById('root')!);
root.render(
    <React.StrictMode>
        <HashRouter>
            <RegistryProvider>
                <div className={backdropStyles.backdrop}>
                    <NavBarContainer>
                        <Routes>
                            <Route index element={<ExtensionListPage />} />
                            <Route path="/extensions/:name" element={<ExtensionPage />} />
                            <Route path="*" element={<Navigate to="/" replace />} />
                        </Routes>
                    </NavBarContainer>
                </div>
            </RegistryProvider>
        </HashRouter>
    </React.StrictMode>,
);
