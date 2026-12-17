// An extension of the registry: a build of it with its manifest, the functions, settings and examples, its files, and
// all of its builds. HyperDB reads its dashql-extension-versions.parquet.
import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, ButtonSize, ButtonVariant } from '@akohn/dashql-react/components/button';
import { SegmentedControl, SegmentedControlSize } from '@akohn/dashql-react/components/segmented_control';
import { Placeholder } from './placeholder.js';
import { CodeIcon, SyncIcon } from '@akohn/dashql-react/components/symbol_icon';
import { Tag, TagVariant } from '@akohn/dashql-react/components/tag';

import { useExtensionBuilds, useExtensions, useRegistryClient, useRegistrySetup } from '../registry/registry_provider.js';
import type { RegistryClient } from '../registry/registry_client.js';
import {
    CHANNELS,
    formatBytes,
    isPreRelease,
    shortCommit,
    type Channel,
    type ExtensionBuild,
    type ExtensionExample,
} from '../registry/registry_rows.js';
import { CopyButton } from './copy_button.js';
import { ExtensionLogo } from './extension_logo.js';
import { formatAgo, formatDateTime } from './format.js';
import { KeyValueList, Page, ResponsiveTable, Section, type Tab } from './page.js';
import { QueryInfo } from './query_info.js';
import { SetupStatus } from './setup_status.js';
import * as styles from './extension_page.module.css';

const TABS = ['overview', 'functions', 'settings', 'examples', 'builds'] as const;
type TabKey = (typeof TABS)[number];

/// The key of a build: a channel has a commit once
const buildKey = (build: ExtensionBuild) => `${build.channel}:${build.commit}`;

function GitHubLink(props: { repository: string; path?: string; children: React.ReactNode }): React.ReactElement {
    return (
        <a className={styles.link} href={`https://github.com/${props.repository}${props.path ?? ''}`} target="_blank" rel="noopener noreferrer">
            {props.children}
        </a>
    );
}

/// The tag of the version of a build, e.g. v0.0.1 or main 913e8df
function BuildTag(props: { build: ExtensionBuild }): React.ReactElement {
    const { build } = props;
    return (
        <Tag variant={build.channel === 'release' ? TagVariant.Muted : TagVariant.Outline} className={styles.mono_tag} data-channel={build.channel}>
            {build.channel === 'release' ? `v${build.version}` : `main ${shortCommit(build.commit)}`}
        </Tag>
    );
}

function Statements(props: { example: ExtensionExample }): React.ReactElement {
    const sql = props.example.statements.map(statement => (statement.trim().endsWith(';') ? statement : `${statement};`)).join('\n\n');
    return (
        <div className={styles.code}>
            <div className={styles.code_actions}><CopyButton value={sql} label="Copy the statements" /></div>
            <pre className={styles.code_text}>{sql}</pre>
        </div>
    );
}

function ExampleSection(props: { example: ExtensionExample }): React.ReactElement {
    const { example } = props;
    return (
        <Section title={example.title} data-testid="example">
            {example.description !== '' && <p className={styles.text}>{example.description}</p>}
            {example.function !== '' && (
                <p className={styles.caption}>
                    Calls <code>{example.function}</code>{example.kind != null ? `, the ${example.kind} function` : ''}
                </p>
            )}
            <Statements example={example} />
        </Section>
    );
}

function OverviewTab(props: { build: ExtensionBuild; client: RegistryClient }): React.ReactElement {
    const { build, client } = props;
    return (
        <>
            <Section title="About" data-testid="about">
                <KeyValueList items={[
                    ['Name', <code key="name" className={styles.mono}>{build.name}</code>],
                    ['Repository', <GitHubLink key="repository" repository={build.repository}>{build.repository}</GitHubLink>],
                    ['Channel', build.channel === 'release' ? 'Release, a build of a tag' : 'Main, a build of a commit of main'],
                    ['Version', <span key="version">{build.version}{isPreRelease(build.version) ? ' (pre-release)' : ''}</span>],
                    ['Commit', (
                        <GitHubLink key="commit" repository={build.repository} path={`/commit/${build.commit}`}>
                            <code className={styles.mono}>{shortCommit(build.commit)}</code>
                        </GitHubLink>
                    )],
                    ['Contract', <code key="contract" className={styles.mono}>{build.contract}</code>],
                    ['Published', <span key="published" title={formatAgo(build.published)}>{formatDateTime(build.published)}</span>],
                ]} />
            </Section>
            <Section title="Files" flush data-testid="files">
                <ResponsiveTable
                    aria-label="Files"
                    rows={build.files}
                    rowKey={file => file.target}
                    empty="The build has no files."
                    columns={[
                        { key: 'target', header: 'Target', narrow: 'title', mono: true, render: file => file.target },
                        { key: 'size', header: 'Size', align: 'end', narrow: 'trailing', render: file => (file.size == null ? '–' : formatBytes(file.size)) },
                        {
                            key: 'sha256', header: 'SHA-256', mono: true, fill: true, render: file => (
                                <span className={styles.digest} title={file.sha256 ?? undefined}>{file.sha256 ?? '–'}</span>
                            ),
                        },
                        {
                            key: 'download', header: '', narrow: 'detail', render: file => (
                                <a className={styles.link} href={client.fileUrl(file.file).href} download>Download</a>
                            ),
                        },
                    ]}
                />
            </Section>
            {build.examples.length > 0 && <ExampleSection example={build.examples[0]} />}
        </>
    );
}

function FunctionsTab(props: { build: ExtensionBuild }): React.ReactElement {
    return (
        <Section flush data-testid="functions">
            <ResponsiveTable
                aria-label="Functions"
                rows={props.build.functions}
                rowKey={fn => `${fn.kind}:${fn.name}`}
                empty="The extension has no functions."
                columns={[
                    { key: 'name', header: 'Function', narrow: 'title', mono: true, width: '200px', render: fn => fn.name },
                    { key: 'kind', header: 'Kind', narrow: 'trailing', width: '90px', render: fn => <Tag variant={TagVariant.Outline}>{fn.kind}</Tag> },
                    { key: 'description', header: 'Description', wrap: true, render: fn => fn.description },
                ]}
            />
        </Section>
    );
}

function SettingsTab(props: { build: ExtensionBuild }): React.ReactElement {
    return (
        <Section flush data-testid="settings">
            <ResponsiveTable
                aria-label="Settings"
                rows={props.build.settings}
                rowKey={setting => setting.name}
                empty="The extension has no settings."
                columns={[
                    { key: 'name', header: 'Setting', narrow: 'title', mono: true, width: '200px', render: setting => setting.name },
                    { key: 'description', header: 'Description', wrap: true, render: setting => setting.description },
                ]}
            />
        </Section>
    );
}

function ExamplesTab(props: { build: ExtensionBuild }): React.ReactElement {
    if (props.build.examples.length === 0) {
        return <Section><p className={styles.text}>The extension has no examples.</p></Section>;
    }
    return <>{props.build.examples.map((example, i) => <ExampleSection key={i} example={example} />)}</>;
}

function BuildsTab(props: { builds: ExtensionBuild[]; selected: ExtensionBuild; onSelect: (build: ExtensionBuild) => void }): React.ReactElement {
    return (
        <Section flush data-testid="builds">
            <ResponsiveTable
                aria-label="Builds"
                rows={props.builds}
                rowKey={buildKey}
                selectedKey={buildKey(props.selected)}
                onRowClick={props.onSelect}
                columns={[
                    { key: 'version', header: 'Build', narrow: 'title', width: '150px', render: build => <BuildTag build={build} /> },
                    { key: 'channel', header: 'Channel', width: '90px', render: build => build.channel },
                    { key: 'commit', header: 'Commit', mono: true, width: '100px', render: build => shortCommit(build.commit) },
                    { key: 'contract', header: 'Contract', mono: true, width: '90px', render: build => build.contract },
                    {
                        key: 'size', header: 'Size', align: 'end', width: '90px', render: build => {
                            const size = build.files.reduce((sum, file) => sum + (file.size ?? 0), 0);
                            return size === 0 ? '–' : formatBytes(size);
                        },
                    },
                    { key: 'published', header: 'Published', narrow: 'trailing', fill: true, render: build => <span title={formatDateTime(build.published)}>{formatAgo(build.published)}</span> },
                ]}
            />
        </Section>
    );
}

/// The build that the page shows: the one of the parameters, else the latest of the channel, else the first
function selectBuild(builds: ExtensionBuild[], channel: Channel | null, commit: string | null): ExtensionBuild | null {
    if (commit != null) {
        const build = builds.find(b => b.commit === commit && (channel == null || b.channel === channel));
        if (build != null) return build;
    }
    const ofChannel = builds.filter(b => channel == null || b.channel === channel);
    const candidates = ofChannel.length > 0 ? ofChannel : builds;
    // The latest release is the newest that is no pre-release, as the registry has it
    return candidates.find(b => b.channel !== 'release' || !isPreRelease(b.version)) ?? candidates[0] ?? null;
}

/// The parameters of the page: the channel and the commit of the build, and the tab
function usePageParams() {
    const [params, setParams] = useSearchParams();
    const channelParam = params.get('channel');
    const channel = (CHANNELS as readonly string[]).includes(channelParam ?? '') ? channelParam as Channel : null;
    const tab: TabKey = (TABS as readonly string[]).includes(params.get('tab') ?? '') ? params.get('tab') as TabKey : 'overview';
    const update = React.useCallback((changes: Record<string, string | null>) => setParams(current => {
        const next = new URLSearchParams(current);
        for (const [key, value] of Object.entries(changes)) {
            if (value == null) next.delete(key);
            else next.set(key, value);
        }
        return next;
    }), [setParams]);
    return { channel, commit: params.get('commit'), tab, update };
}

export function ExtensionPage(): React.ReactElement {
    const { name } = useParams();
    const navigate = useNavigate();
    const setup = useRegistrySetup();
    const client = useRegistryClient();
    const [extensions] = useExtensions();
    const [showQuery, setShowQuery] = React.useState(false);
    const extension = extensions?.status === 'ready' ? extensions.result.value.find(e => e.name === name) ?? null : null;
    const [builds, reloadBuilds] = useExtensionBuilds(extension);
    const params = usePageParams();

    const all = builds?.status === 'ready' ? builds.result.value : null;
    const build = all == null ? null : selectBuild(all, params.channel, params.commit);

    let content: React.ReactNode;
    if (setup.status !== 'ready' || client == null) {
        content = <SetupStatus setup={setup} />;
    } else if (extensions == null || extensions.status === 'loading') {
        content = <Section><div className={styles.skeleton}><Placeholder /></div></Section>;
    } else if (extensions.status === 'failed') {
        content = <Section title="The registry could not be read"><pre className={styles.error}>{extensions.error}</pre></Section>;
    } else if (extension == null) {
        content = (
            <Section title="Unknown extension" data-testid="unknown-extension">
                <p className={styles.text}>The registry has no extension <code>{name}</code>.</p>
            </Section>
        );
    } else if (builds == null || builds.status === 'loading') {
        content = <Section><div className={styles.skeleton}><Placeholder /></div></Section>;
    } else if (builds.status === 'failed') {
        content = (
            <Section title="The builds could not be read" data-testid="builds-failed">
                <pre className={styles.error}>{builds.error}</pre>
            </Section>
        );
    } else if (all == null || build == null) {
        content = <Section><p className={styles.text}>The extension has no builds.</p></Section>;
    } else {
        content = (
            <>
                {showQuery && <QueryInfo title="The query of the builds" result={builds.result} />}
                {params.tab === 'overview' && <OverviewTab build={build} client={client} />}
                {params.tab === 'functions' && <FunctionsTab build={build} />}
                {params.tab === 'settings' && <SettingsTab build={build} />}
                {params.tab === 'examples' && <ExamplesTab build={build} />}
                {params.tab === 'builds' && (
                    <BuildsTab builds={all} selected={build} onSelect={selected => params.update({
                        channel: selected.channel === 'release' ? null : selected.channel,
                        commit: selected.commit,
                        tab: null,
                    })} />
                )}
            </>
        );
    }

    const tabs: Tab[] | undefined = all == null || build == null ? undefined : TABS.map(key => ({
        key,
        label: key[0].toUpperCase() + key.slice(1),
        count: key === 'functions' ? build.functions.length
            : key === 'settings' ? build.settings.length
                : key === 'examples' ? build.examples.length
                    : key === 'builds' ? all.length : undefined,
        selected: key === params.tab,
        onSelect: () => params.update({ tab: key === 'overview' ? null : key }),
    }));
    const channels = all == null ? [] : CHANNELS.filter(c => all.some(b => b.channel === c));

    const actions = extension != null ? (
        <>
            {build != null && channels.length > 1 && (
                <SegmentedControl aria-label="Channel" size={SegmentedControlSize.Small} data-testid="channel-control"
                    onChange={index => params.update({ channel: channels[index] === 'release' ? null : channels[index], commit: null })}>
                    {channels.map(c => (
                        <SegmentedControl.Button key={c} selected={build.channel === c}>
                            {c === 'release' ? 'Release' : 'Main'}
                        </SegmentedControl.Button>
                    ))}
                </SegmentedControl>
            )}
            <Button size={ButtonSize.Small} variant={showQuery ? ButtonVariant.Default : ButtonVariant.Invisible}
                leadingVisual={CodeIcon} onClick={() => setShowQuery(show => !show)} aria-pressed={showQuery}>
                Query
            </Button>
            <Button size={ButtonSize.Small} leadingVisual={SyncIcon} onClick={reloadBuilds}>Reload</Button>
        </>
    ) : undefined;

    return (
        <Page
            id="extension"
            back={{ label: 'Extensions', onClick: () => navigate('/') }}
            title={build?.title ?? extension?.title ?? name}
            icon={extension != null && <ExtensionLogo logo={build != null ? build.logo : extension.logo} title={build?.title ?? extension.title} size={28} />}
            badges={(
                <>
                    {extension != null && <span className={styles.title_name}>{extension.name}</span>}
                    {build != null && <BuildTag build={build} />}
                </>
            )}
            description={build?.description ?? extension?.description ?? ''}
            actions={actions}
            tabs={tabs}
        >
            {content}
        </Page>
    );
}
