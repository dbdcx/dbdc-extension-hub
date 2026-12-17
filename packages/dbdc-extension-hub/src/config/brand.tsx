// The brand of the hub, the one of DBDC Studio: the Database.com flavor of the tokens of @akohn/dashql-react, whose
// theme is styles/flavors/dbcom.css, and its wordmark. The document carries data-flavor="dbcom" from its html.
import * as React from 'react';
import symbols from '@akohn/dashql-svg-symbols';

export const APP_NAME = 'Extension Hub';

/// The wordmark of Database.com in the symbol atlas of @akohn/dashql-react
const WORDMARK = { symbol: 'dbcom_wordmark', aspectRatio: 6135 / 714 };

/// The wordmark, sized by its height
export function BrandLogo(props: { height: number }): React.ReactElement {
    return (
        <svg width={`${props.height * WORDMARK.aspectRatio}px`} height={`${props.height}px`} aria-hidden="true">
            <use xlinkHref={`${symbols}#${WORDMARK.symbol}`} />
        </svg>
    );
}
