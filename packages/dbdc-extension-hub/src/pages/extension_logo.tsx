// The logo of an extension, left of its title: the image of its build for the color scheme of the page, from the
// registry, or a tile with the initial of its title if it has none or the image does not load
import * as React from 'react';
import { useColorScheme, type ColorScheme } from '@akohn/dashql-react/theme/color_scheme';

import { useRegistryClient } from '../registry/registry_provider.js';
import { logoImage, type ExtensionLogo as Logo } from '../registry/registry_rows.js';
import * as styles from './extension_logo.module.css';

/// `scheme` is the one of a background that does not follow the page. `monochrome` draws the logo in the color of the
/// text, if it has an image for that.
export function ExtensionLogo(props: {
    logo: Logo | null;
    title: string;
    size: number;
    scheme?: ColorScheme;
    monochrome?: boolean;
}): React.ReactElement {
    const pageScheme = useColorScheme();
    const scheme = props.scheme ?? pageScheme;
    const client = useRegistryClient();
    const mask = props.monochrome ? props.logo?.monochrome ?? null : null;
    const path = mask ?? (props.logo == null ? null : logoImage(props.logo, scheme));
    const src = path == null || client == null ? null : client.fileUrl(path).href;
    // The image that failed to load, so that another one is tried
    const [failed, setFailed] = React.useState<string | null>(null);
    const style = { width: props.size, height: props.size };
    if (src == null || src === failed) {
        return (
            <span className={styles.initial} style={{ ...style, fontSize: props.size * 0.5 }} aria-hidden="true" data-logo="">
                {props.title.trim().charAt(0).toUpperCase()}
            </span>
        );
    }
    if (mask != null) {
        // A mask reports no errors, the hidden image in it does. The browser loads both in CORS mode.
        return (
            <span className={styles.monochrome} style={{ ...style, maskImage: `url("${src}")` }} aria-hidden="true" data-logo={mask}>
                <img src={src} alt="" crossOrigin="anonymous" onError={() => setFailed(src)} />
            </span>
        );
    }
    // The page is cross-origin isolated (COEP require-corp): an image of the registry loads in CORS mode
    return (
        <img className={styles.logo} style={style} src={src} alt="" crossOrigin="anonymous" data-logo={path ?? ''}
            onError={() => setFailed(src)} />
    );
}
