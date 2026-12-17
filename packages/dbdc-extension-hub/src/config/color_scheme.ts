// The color scheme of the hub: it follows the OS until the toggle of the bar at the top pins it. The theme is the one of
// @akohn/dashql-react, the hub keeps the pinned scheme in the local storage of the browser.
import * as React from 'react';
import {
    applyColorSchemeToDocument,
    resolveColorScheme,
    useColorScheme,
    type ColorScheme,
} from '@akohn/dashql-react/theme/color_scheme';

const STORAGE_KEY = 'dbdc-extension-hub.color-scheme';

/// Pin the document to the color scheme that the toggle stored, before the first render
export function restoreColorScheme(): void {
    const stored = localStorage.getItem(STORAGE_KEY);
    applyColorSchemeToDocument(stored === 'light' || stored === 'dark' ? stored : null);
}

/// The color scheme and a switch to the other one, which pins it
export function useColorSchemeToggle(): [ColorScheme, () => void] {
    const scheme = useColorScheme();
    const toggle = React.useCallback(() => {
        const next: ColorScheme = resolveColorScheme() === 'dark' ? 'light' : 'dark';
        localStorage.setItem(STORAGE_KEY, next);
        applyColorSchemeToDocument(next);
    }, []);
    return [scheme, toggle];
}
