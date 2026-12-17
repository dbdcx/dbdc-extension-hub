# Logo

The hub has the logo of DBDC Studio (`../dbdc-studio/misc/logo`): the squircle of Petrol with its glyph as the
favicon, and the wordmark `dbcom_wordmark` of the symbol atlas of `@akohn/dashql-react` in the bar at the top.

| File | Source |
|---|---|
| `favicon.svg` | `misc/logo/favicon.svg` of DBDC Studio |
| `banner-light-theme.svg`, `banner-dark-theme.svg` | The banner of the README: `svg/logo/dbcom-wordmark.svg` of `@akohn/dashql-react` above "Extensions" in Figtree SemiBold as outlines, in the ink and accent of the Database.com flavor for each theme |
| `favicon.ico`, `apple-touch-icon.png` | `bazel build //misc/logo:favicons` of DBDC Studio, which rasterizes `favicon.svg` and `app_icons_ios.svg` with the pinned Chromium of its browser tests |

Update them together when the artwork of DBDC Studio changes.
