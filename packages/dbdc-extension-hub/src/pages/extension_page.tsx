// An extension of the registry: a build of it with its manifest, the functions, settings and examples, its files, and
// all of its builds. HyperDB reads its dbdcx-extension-versions.parquet.
import * as React from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Button, ButtonSize } from '@akohn/dashql-react/components/button';
import { SegmentedControl, SegmentedControlSize } from '@akohn/dashql-react/components/segmented_control';
import { Placeholder } from './placeholder.js';
import { SymbolIcon, SyncIcon } from '@akohn/dashql-react/components/symbol_icon';
import { Tag, TagVariant } from '@akohn/dashql-react/components/tag';
import { classNames } from '@akohn/dashql-react/dom/classnames';

import { EXTENSIONS_PATH, usePageLocation } from '../app/routes.js';
import { useExtensionBuilds, useExtensions, useRegistryClient, useRegistrySetup } from '../registry/registry_provider.js';
import type { RegistryClient } from '../registry/registry_client.js';
import {
    CHANNELS,
    formatBytes,
    formatSignature,
    isPreRelease,
    shortCommit,
    type Channel,
    type ExtensionBuild,
    type ExtensionExample,
    type ExtensionFunction,
} from '../registry/registry_rows.js';
import { BuildLabel } from './build_label.js';
import { CodeBox } from './code_box.js';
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

const GitHubIcon = SymbolIcon('github');

function GitHubLink(props: { repository: string; path?: string; children: React.ReactNode }): React.ReactElement {
    return (
        <a className={styles.link} href={`https://github.com/${props.repository}${props.path ?? ''}`} target="_blank" rel="noopener noreferrer">
            {props.children}
        </a>
    );
}

/// The repository of an extension as the logo of GitHub, in the header of a section
function RepositoryButton(props: { repository: string }): React.ReactElement {
    const label = `${props.repository} on GitHub`;
    return (
        <a className={styles.repository_button} href={`https://github.com/${props.repository}`} target="_blank" rel="noopener noreferrer" aria-label={label} title={label} data-testid="repository-link">
            <GitHubIcon size={16} />
        </a>
    );
}

function Statements(props: { example: ExtensionExample }): React.ReactElement {
    const sql = props.example.statements.map(statement => (statement.trim().endsWith(';') ? statement : `${statement};`)).join('\n\n');
    return <CodeBox code={sql} copyLabel="Copy the statements" />;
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

/// The code that installs a build with hyperdb-wasm: without a version or a commit it is the newest of the channel. The
/// version latest of npm has no installExtension yet, and the engine refuses to create functions without the setting.
function installCode(build: ExtensionBuild, isNewest: boolean): string {
    const release = build.channel === 'release';
    const options = [
        ...(release ? [] : [`channel: '${build.channel}'`]),
        ...(isNewest ? [] : [release ? `version: '${build.version}'` : `commit: '${build.commit}'`]),
    ];
    return [
        '// npm install hyperdb-wasm@experimental',
        "import { HyperDB } from 'hyperdb-wasm';",
        '',
        'const db = await HyperDB.create({ settings: { experimental_udf_creation: true } });',
        'const connection = await db.connect();',
        `await connection.installExtension('${build.name}'${options.length === 0 ? '' : `, { ${options.join(', ')} }`});`,
    ].join('\n');
}

/// The commands of the shell that install the extension: by its name or by the URL of its directory in the registry, the
/// newest build of the channel, and by the URL of the WebAssembly of a target, the build that the page shows, with its
/// digest as the fragment #sha256=, to check the file against. The last box does it in JavaScript, without the shell.
/// The commands for the newest build are disabled if the page shows another one: they would not install it.
function GetStartedSection(props: { build: ExtensionBuild; newest: ExtensionBuild | null; client: RegistryClient }): React.ReactElement {
    const { build, client } = props;
    const release = build.channel === 'release';
    const buildLabel = (b: ExtensionBuild) => (release ? `v${b.version}` : `main ${shortCommit(b.commit)}`);
    const label = buildLabel(build);
    const isNewest = props.newest != null && buildKey(props.newest) === buildKey(build);
    const newestLabel = release ? 'newest release' : 'newest build of main';
    const newest = isNewest ? newestLabel
        : props.newest == null ? 'only for releases, there is none yet'
            : `only for the ${newestLabel}, ${buildLabel(props.newest)}`;
    const channel = release ? '' : ' main';
    const commands = [
        {
            key: 'name',
            title: `In the shell, by name (${newest})`,
            command: `\\extension install ${build.name}${channel}`,
            disabled: !isNewest,
        },
        {
            key: 'directory',
            title: `In the shell, by base URL (${newest})`,
            command: `\\extension install ${client.fileUrl(`extensions/${build.name}`).href}${channel}`,
            disabled: !isNewest,
        },
        ...build.files.map(file => ({
            key: file.target,
            title: `In the shell, by file URL (exactly ${label}${build.files.length > 1 ? ` for ${file.target}` : ''})`,
            command: `\\extension install ${client.fileUrl(file.file).href}${file.sha256 == null ? '' : `#sha256=${file.sha256}`}`,
            disabled: false,
        })),
    ];
    return (
        <Section title="Get started" data-testid="get-started">
            <div className={styles.commands}>
                {commands.map(({ key, title, command, disabled }) => (
                    <div key={key} className={styles.command}>
                        <span className={styles.command_title}>{title}</span>
                        <CodeBox wrap code={command} copyLabel="Copy the command" disabled={disabled} />
                    </div>
                ))}
                <div className={styles.command}>
                    <span className={styles.command_title}>{`In JavaScript (${isNewest ? newestLabel : `exactly ${label}`})`}</span>
                    <CodeBox wrap code={installCode(build, isNewest)} copyLabel="Copy the code" />
                </div>
            </div>
        </Section>
    );
}

function OverviewTab(props: { build: ExtensionBuild; newest: ExtensionBuild | null; client: RegistryClient }): React.ReactElement {
    const { build, client } = props;
    return (
        <>
            <Section title="About" actions={<RepositoryButton repository={build.repository} />} data-testid="about">
                {build.description !== '' && <p className={styles.about_description}>{build.description}</p>}
                <KeyValueList dense items={[
                    ['Name', <code key="name" className={styles.mono}>{build.name}</code>],
                    ['Repository', <GitHubLink key="repository" repository={build.repository}>{build.repository}</GitHubLink>],
                    ['Channel', build.channel === 'release' ? 'Release' : 'Main'],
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
            <GetStartedSection build={build} newest={props.newest} client={client} />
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
        </>
    );
}

/// What a function does, how a call looks, and its parameters
function FunctionDescription(props: { fn: ExtensionFunction }): React.ReactElement {
    const signature = formatSignature(props.fn);
    const parameters = props.fn.parameters ?? [];
    return (
        <div className={styles.function}>
            <div>{props.fn.description}</div>
            {signature != null && <code className={styles.signature} data-testid="signature">{signature}</code>}
            {parameters.length > 0 && (
                <dl className={styles.parameters} data-testid="parameters">
                    {parameters.map(parameter => (
                        <React.Fragment key={parameter.name}>
                            <dt className={styles.mono}>{parameter.name}</dt>
                            <dd>
                                <span className={styles.parameter_type}>{parameter.type}{parameter.optional && ', optional'}</span>
                                {parameter.description != null && <div>{parameter.description}</div>}
                            </dd>
                        </React.Fragment>
                    ))}
                </dl>
            )}
        </div>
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
                    { key: 'description', header: 'Description', wrap: true, render: fn => <FunctionDescription fn={fn} /> },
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

/// The builds of the channel, one of which the page shows: a row chooses it for all tabs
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
                    {
                        key: 'version', header: 'Build', narrow: 'title', width: '150px', render: build => (
                            <span className={styles.build}>
                                <span className={classNames(styles.radio, buildKey(build) === buildKey(props.selected) && styles.radio_selected)} aria-hidden="true" />
                                <BuildLabel build={build} />
                            </span>
                        ),
                    },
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

/// The build that an install by name takes: the newest of the channel, for releases the newest that is no pre-release
function newestBuild(builds: ExtensionBuild[], channel: Channel): ExtensionBuild | null {
    return builds.find(b => b.channel === channel && (channel !== 'release' || !isPreRelease(b.version))) ?? null;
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
    const pageLocation = usePageLocation();
    const setup = useRegistrySetup();
    const client = useRegistryClient();
    const [extensions] = useExtensions();
    const extension = extensions?.status === 'ready' ? extensions.result.value.find(e => e.name === name) ?? null : null;
    const [builds, reloadBuilds] = useExtensionBuilds(extension);
    const params = usePageParams();

    const all = builds?.status === 'ready' ? builds.result.value : null;
    const build = all == null ? null : selectBuild(all, params.channel, params.commit);
    // The page is about one channel, that of the build: the switch in the header leads to the other one
    const channels = all == null ? [] : CHANNELS.filter(c => all.some(b => b.channel === c));
    const ofChannel = all == null || build == null ? [] : all.filter(b => b.channel === build.channel);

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
                {params.tab === 'overview' && <OverviewTab build={build} newest={newestBuild(all, build.channel)} client={client} />}
                {params.tab === 'functions' && <FunctionsTab build={build} />}
                {params.tab === 'settings' && <SettingsTab build={build} />}
                {params.tab === 'examples' && <ExamplesTab build={build} />}
                {params.tab === 'builds' && (
                    <BuildsTab builds={ofChannel} selected={build} onSelect={selected => params.update({
                        channel: selected.channel === 'release' ? null : selected.channel,
                        commit: selected.commit,
                    })} />
                )}
                <QueryInfo result={builds.result} />
            </>
        );
    }

    const tabs: Tab[] | undefined = all == null || build == null ? undefined : TABS.map(key => ({
        key,
        label: key[0].toUpperCase() + key.slice(1),
        count: key === 'functions' ? build.functions.length
            : key === 'settings' ? build.settings.length
                : key === 'examples' ? build.examples.length
                    : key === 'builds' ? ofChannel.length : undefined,
        selected: key === params.tab,
        onSelect: () => params.update({ tab: key === 'overview' ? null : key }),
    }));

    const actions = extension != null ? (
        <>
            {build != null && channels.length > 1 && (
                <SegmentedControl aria-label="Channel" size={SegmentedControlSize.Small} data-testid="channel-control"
                    onChange={index => params.update({ channel: channels[index], commit: null })}>
                    {channels.map(c => (
                        <SegmentedControl.Button key={c} selected={build.channel === c}>
                            {c === 'release' ? 'Release' : 'Main'}
                        </SegmentedControl.Button>
                    ))}
                </SegmentedControl>
            )}
            <Button size={ButtonSize.Small} leadingVisual={SyncIcon} onClick={reloadBuilds} aria-label="Reload">
                <span className={styles.reload_label}>Reload</span>
            </Button>
        </>
    ) : undefined;

    return (
        <Page
            id="extension"
            back={{ label: 'the extensions', onClick: () => navigate(pageLocation(EXTENSIONS_PATH)) }}
            title={build?.title ?? extension?.title ?? name}
            icon={extension != null && <ExtensionLogo logo={build != null ? build.logo : extension.logo} title={build?.title ?? extension.title} size={22} />}
            badges={(
                <>
                    {extension != null && <span className={styles.title_name}>{extension.name}</span>}
                    {build != null && <BuildLabel className={styles.title_build} build={build} />}
                </>
            )}
            actions={actions}
            tabs={tabs}
        >
            {content}
        </Page>
    );
}
