// The cloud of the landing page: the canvas with its blocks, and a link on the block of every extension
import * as React from 'react';
import { Link } from 'react-router-dom';

import { extensionPath, usePageLocation } from '../app/routes.js';
import { ExtensionLogo } from '../pages/extension_logo.js';
import type { Extension } from '../registry/registry_rows.js';
import { BlockCloudRenderer, FACE_SIZE } from './block_cloud_renderer.js';
import { cloudShape } from './cloud_blocks.js';
import { treeShape } from './tree_blocks.js';
import * as styles from './block_cloud.module.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

function subscribeReducedMotion(listener: () => void): () => void {
    const query = window.matchMedia(REDUCED_MOTION);
    query.addEventListener('change', listener);
    return () => query.removeEventListener('change', listener);
}

function useReducedMotion(): boolean {
    return React.useSyncExternalStore(subscribeReducedMotion, () => window.matchMedia(REDUCED_MOTION).matches);
}

/// Covers its container, the cloud is in the middle of `stage`. `matches` are the names that a search finds, null
/// without a search. `christmas` puts a tree in the place of the cloud.
export function BlockCloud(props: {
    stage: React.RefObject<HTMLElement | null>;
    extensions: Extension[];
    matches: ReadonlySet<string> | null;
    christmas?: boolean;
}): React.ReactElement {
    const { stage, extensions, matches, christmas = false } = props;
    const pageLocation = usePageLocation();
    const still = useReducedMotion();
    const canvas = React.useRef<HTMLCanvasElement>(null);
    const faces = React.useRef(new Map<string, HTMLElement>());
    const [renderer, setRenderer] = React.useState<BlockCloudRenderer | null>(null);

    React.useEffect(() => {
        const created = new BlockCloudRenderer(christmas ? treeShape() : cloudShape(), canvas.current!, stage.current!, name => faces.current.get(name) ?? null, still);
        setRenderer(created);
        return () => created.dispose();
    }, [christmas, stage, still]);
    React.useEffect(() => renderer?.setExtensions(extensions.map(extension => extension.name)), [renderer, extensions]);
    React.useEffect(() => renderer?.setMatches(matches), [renderer, matches]);

    return (
        <div className={styles.cloud} data-testid="block-cloud" data-shape={christmas ? 'tree' : 'cloud'}>
            <canvas ref={canvas} className={styles.canvas} aria-hidden="true" />
            {extensions.map(({ name, title, logo }) => (
                <Link
                    key={name}
                    ref={element => {
                        if (element == null) return;
                        faces.current.set(name, element);
                        return () => { faces.current.delete(name); };
                    }}
                    to={pageLocation(extensionPath(name))}
                    className={styles.face}
                    style={{ width: FACE_SIZE, height: FACE_SIZE }}
                    aria-label={title}
                    title={title}
                    data-cloud-extension={name}
                    onPointerEnter={() => renderer?.setHovered(name)}
                    onPointerLeave={() => renderer?.setHovered(null)}
                    onFocus={() => renderer?.setHovered(name)}
                    onBlur={() => renderer?.setHovered(null)}
                >
                    <ExtensionLogo logo={logo} title={title} size={FACE_SIZE * 0.84} scheme="dark" monochrome />
                </Link>
            ))}
        </div>
    );
}
