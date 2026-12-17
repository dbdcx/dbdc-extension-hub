// The logo of an extension, left of its title: the image of its build for the color scheme of the page, from the
// registry, or a tile with the initial of its title if it has none or the image does not load
import * as React from 'react';
import { useColorScheme } from '@akohn/dashql-react/theme/color_scheme';

import { useRegistryClient } from '../registry/registry_provider.js';
import { logoImage, type ExtensionLogo as Logo } from '../registry/registry_rows.js';
import * as styles from './extension_logo.module.css';

export function ExtensionLogo(props: { logo: Logo | null; title: string; size: number }): React.ReactElement {
    const scheme = useColorScheme();
    const client = useRegistryClient();
    const path = props.logo == null ? null : logoImage(props.logo, scheme);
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
    // The page is cross-origin isolated (COEP require-corp): an image of the registry loads in CORS mode
    return (
        <img className={styles.logo} style={style} src={src} alt="" crossOrigin="anonymous" data-logo={path ?? ''}
            onError={() => setFailed(src)} />
    );
}
