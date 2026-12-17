// What a page shows until the registry is there: the steps of the setup of HyperDB, or why it failed
import * as React from 'react';
import { ProgressBar } from '@akohn/dashql-react/components/progress_bar';

import { REGISTRY_PARAMETER } from '../config/app_config.js';
import type { RegistrySetup, SetupStep } from '../registry/registry_provider.js';
import { formatBytes } from '../registry/registry_rows.js';
import { KeyValueList, Section, StatusLabel, type Status } from './page.js';
import * as styles from './setup_status.module.css';

const STEPS: [SetupStep, string][] = [
    ['config', 'Read the config of the hub'],
    ['isolation', 'Check the cross-origin isolation for the threads of HyperDB'],
    ['hyperdb', 'Start HyperDB'],
    ['registry', 'Connect to the registry'],
];

function stepStatus(setup: RegistrySetup, step: SetupStep): Status {
    if (setup.status !== 'running' && setup.status !== 'failed') return 'good';
    const current = STEPS.findIndex(([s]) => s === setup.step);
    const index = STEPS.findIndex(([s]) => s === step);
    if (index < current) return 'good';
    if (index > current) return 'neutral';
    return setup.status === 'failed' ? 'critical' : 'running';
}

/// The setup of the registry while it runs, failed, or without a registry in the config
export function SetupStatus(props: { setup: RegistrySetup }): React.ReactElement | null {
    const { setup } = props;
    if (setup.status === 'ready') return null;
    if (setup.status === 'unconfigured') {
        return (
            <Section title="No registry" data-testid="setup-unconfigured">
                <p className={styles.text}>
                    The config of this deployment names no registry. Set <code>registry.url</code> of{' '}
                    <code>static/config.json</code> to the public URL of the bucket of the registry, where{' '}
                    <code>dashql-extensions.parquet</code> is, or open the hub with{' '}
                    <code>?{REGISTRY_PARAMETER}=&lt;url&gt;</code>.
                </p>
            </Section>
        );
    }
    const progress = setup.status === 'running' && setup.step === 'hyperdb' ? setup.progress : null;
    return (
        <Section title={setup.status === 'failed' ? 'The setup failed' : 'Starting HyperDB'} data-testid={`setup-${setup.status}`}>
            <ul className={styles.steps}>
                {STEPS.map(([step, label]) => (
                    <li key={step} data-step={step}>
                        <StatusLabel status={stepStatus(setup, step)} label={label} />
                        {step === 'hyperdb' && progress != null && progress.bytesTotal > 0 && (
                            <div className={styles.progress}>
                                <ProgressBar progress={Math.min(1, progress.bytesLoaded / progress.bytesTotal)} />
                                <span>{formatBytes(progress.bytesLoaded)} of {formatBytes(progress.bytesTotal)}</span>
                            </div>
                        )}
                    </li>
                ))}
            </ul>
            {setup.status === 'failed' && (
                <div className={styles.error}>
                    <KeyValueList items={[['Error', <pre key="error" className={styles.error_text}>{setup.error}</pre>]]} />
                </div>
            )}
        </Section>
    );
}
