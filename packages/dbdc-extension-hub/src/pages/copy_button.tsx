// A button that copies a text, e.g. the statements of an example, with the icon buttons of @akohn/dashql-react
import * as React from 'react';
import { ButtonSize, ButtonVariant, IconButton } from '@akohn/dashql-react/components/button';
import { CheckIcon, CopyIcon } from '@akohn/dashql-react/components/symbol_icon';

export function CopyButton(props: { value: string; label: string }): React.ReactElement {
    const [copied, setCopied] = React.useState(false);
    React.useEffect(() => {
        if (!copied) return;
        const timeout = setTimeout(() => setCopied(false), 2000);
        return () => clearTimeout(timeout);
    }, [copied]);
    const copy = React.useCallback(() => {
        navigator.clipboard.writeText(props.value).then(() => setCopied(true), () => setCopied(false));
    }, [props.value]);
    return (
        <IconButton variant={ButtonVariant.Invisible} size={ButtonSize.Small} aria-label={copied ? 'Copied' : props.label} onClick={copy}>
            {copied ? <CheckIcon size={14} /> : <CopyIcon size={14} />}
        </IconButton>
    );
}
