#!/usr/bin/env -S uv run --script
# /// script
# requires-python = ">=3.12"
# dependencies = ["pyarrow"]
# ///
"""Writes a registry fixture: the Parquet files that registry.py of dbdc-extension-registry publishes to R2, with the
schemas of that script and the manifests of excel, snowflake and tpch. The dev server and the browser test of the app
read it in place of R2.

    tools/registry_fixture/generate.py [<dir>]    by default packages/dbdc-extension-hub/test/registry

The builds are like those of the registry, plus an older release of tpch and a pre-release of snowflake, so that the
pages show more than one build of a channel. The files are not in the fixture: the links to them lead nowhere. The
images of the logos are, those of logos/: the build of main of tpch has a logo for both themes and a monochrome one,
the release 0.0.1 of excel one for a light theme only, and snowflake has none.
"""
import datetime
import json
import shutil
import sys
from pathlib import Path

import pyarrow as pa
import pyarrow.parquet as pq

TARGETS = ("wasm32-wasip1", "wasm64-wasip1")
CHANNELS = ("release", "main")
DEFAULT = Path(__file__).resolve().parents[2] / "packages/dbdc-extension-hub/test/registry"
LOGOS = Path(__file__).resolve().parent / "logos"
LOGO_IMAGES = ("light_theme", "dark_theme", "monochrome")

# The builds with a logo, by name and commit: the images that it has, logos/<name>-<image>.svg
BUILD_LOGOS = {
    ("tpch", "913e8df29b2dd3ea8e4e08e3e99f80dfe5fa63041df8177a34bd4099d635cbf1"): LOGO_IMAGES,
    ("excel", "bee9c37ed253bf4e3008d565281f77e86a2e7bf0"): ("light_theme",),
}

MANIFESTS = {
    "excel": {
        "title": "Excel Files",
        "description": "Reads the worksheets of Excel files (xlsx and xlsm). The files are external sources: the "
                       "database reads them with its own credentials, and the extension sends no requests of its own.",
        "settings": [],
        "functions": [{
            "name": "read_xlsx",
            "kind": "table",
            "description": "The rows of a worksheet: read_xlsx(source, sheet, range, header). The source is one or "
                           "more files; the sheet, the range of cells, e.g. B3:F100, and whether the first row has "
                           "the names of the columns can be left out.",
            "parameters": [
                {"name": "source", "kind": "external_source",
                 "description": "One or more files, e.g. s3_location('s3://bucket/sales.xlsx')."},
                {"name": "sheet", "kind": "scalar", "type": {"name": "varchar"}, "optional": True,
                 "description": "The name of the sheet. Without it, the first sheet."},
                {"name": "range", "kind": "scalar", "type": {"name": "varchar"}, "optional": True,
                 "description": "The range of cells, e.g. B3:F100. Without it, all cells of the sheet."},
                {"name": "header", "kind": "scalar", "type": {"name": "varchar"}, "optional": True},
            ],
        }],
        "examples": [{
            "title": "Read a range of a sheet",
            "description": "Reads the cells B3 to F100 of the sheet Q1 of a file on S3, whose first row has the "
                           "names of the columns.",
            "function": "read_xlsx",
            "statements": ["SELECT *\nFROM read_xlsx(s3_location('s3://bucket/sales.xlsx'), 'Q1', 'B3:F100', 'true')"],
        }],
    },
    "snowflake": {
        "title": "Snowflake",
        "description": "Runs SELECT statements in Snowflake and returns their results, which arrive as Arrow and are "
                       "decoded in parallel while they download.",
        "settings": [
            {"name": "account_url",
             "description": "Required, the URL of the account, e.g. https://myorg-myaccount.snowflakecomputing.com."},
            {"name": "user", "description": "Required, the name that the user logs in with."},
            {"name": "token",
             "description": "Required, a programmatic access token of the user. Settings are not secret: hosts may "
                            "show it."},
            {"name": "warehouse", "description": "The warehouse, by default that of the user."},
            {"name": "database", "description": "The database, by default that of the user."},
            {"name": "schema", "description": "The schema, by default that of the user."},
            {"name": "role", "description": "The role, by default that of the user."},
        ],
        "functions": [{
            "name": "query",
            "kind": "table",
            "description": "Runs a SELECT statement in Snowflake and returns its result: query(sql).",
        }],
        "examples": [{
            "title": "Query a sample table",
            "description": "Reads ten customers of the sample data of Snowflake.",
            "function": "query",
            "statements": ["SELECT *\nFROM query('SELECT c_name, c_acctbal FROM "
                           "snowflake_sample_data.tpch_sf1.customer LIMIT 10')"],
        }],
    },
    "tpch": {
        "title": "TPC-H",
        "description": "Generates the tables of TPC-H, like dbgen in DuckDB: every table has a table function, e.g. "
                       "tpch_lineitem(sf) returns the line items of a scale factor. The rows are those of dbgen, "
                       "generated in parallel.",
        "settings": [],
        "functions": [
            {"name": f"tpch_{table}", "kind": "table",
             "description": f"The rows of the table {table} of TPC-H at a scale factor: tpch_{table}(sf) or "
                            f"tpch_{table}(sf, children, step)."}
            for table in ("customer", "lineitem", "nation", "orders", "part", "partsupp", "region", "supplier")
        ],
        "examples": [{
            "title": "Create the line items of scale factor 1",
            "description": "Creates the table lineitem with the 6 million line items of scale factor 1.",
            "function": "tpch_lineitem",
            "statements": ["CREATE TABLE lineitem AS SELECT * FROM tpch_lineitem(1)"],
        }],
    },
}

# (name, channel, version, commit, sha256 of wasm32-wasip1, size, published, source)
BUILDS = [
    ("excel", "release", "0.0.1", "bee9c37ed253bf4e3008d565281f77e86a2e7bf0",
     "184ab534f3aef47e8a32e7e13ac7138be24905eb5ed901fb7857cca6c4229544", 2_913_411, "2026-11-28T09:12:44",
     "https://github.com/dbdcx/dbdcx-excel/releases/download/v0.0.1/excel-wasm32-wasip1.wasm"),
    ("snowflake", "release", "0.0.2-rc.1", "0f1e9d1c5a3b6e2f4d7c8b9a0e1f2d3c4b5a69788796a5b4c3d2e1f0a9b8c7d6",
     "c5a2e6b1d4f3a8e7c0b9d2f1e4a3c6b5d8e7f0a9c2b1d4e3f6a5c8b7e0d9f2a1", 4_512_330, "2026-12-09T16:40:02",
     "https://github.com/dbdcx/dbdcx-snowflake/releases/download/v0.0.2-rc.1/snowflake-wasm32-wasip1.wasm"),
    ("snowflake", "release", "0.0.1", "e4405b0d19266f1ca398172366776b5588e44dd71d9c0fc5dc91152e9dcb09d9",
     "a57eee1eb9043d4d348c25e03617d326b7bb709de63be18b2354a2acf9786591", 4_498_102, "2026-11-28T09:13:10",
     "https://github.com/dbdcx/dbdcx-snowflake/releases/download/v0.0.1/snowflake-wasm32-wasip1.wasm"),
    ("tpch", "release", "0.0.1", "442cb6842c93740c90b590f5c5940547009007c9b6433fea14f17ef5bdc34704",
     "4307ebc2f3a4dc5ccc72d60a91dbbac30c3d2a02b662e702982d0587724a5448", 1_840_220, "2026-11-28T09:13:51",
     "https://github.com/dbdcx/dbdcx-tpch/releases/download/v0.0.1/tpch-wasm32-wasip1.wasm"),
    ("tpch", "release", "0.0.0", "1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90a",
     "9e8d7c6b5a49382716f5e4d3c2b1a0f9e8d7c6b5a49382716f5e4d3c2b1a0f9e", 1_802_914, "2026-11-14T11:02:37",
     "https://github.com/dbdcx/dbdcx-tpch/releases/download/v0.0.0/tpch-wasm32-wasip1.wasm"),
    ("tpch", "main", "0.0.1", "913e8df29b2dd3ea8e4e08e3e99f80dfe5fa63041df8177a34bd4099d635cbf1",
     "4307ebc2f3a4dc5ccc72d60a91dbbac30c3d2a02b662e702982d0587724a5448", 1_840_220, "2026-12-11T08:27:19",
     "https://api.github.com/repos/dbdcx/dbdcx-tpch/actions/artifacts/17108797932/zip"),
]


def versions_schema() -> pa.Schema:
    """versions_schema() of registry.py"""
    fields = [pa.field(column, pa.string(), False) for column in ("name", "channel", "version", "repository",
                                                                   "commit", "contract", "title", "description")]
    fields.append(pa.field("published", pa.timestamp("ms", tz="UTC"), False))
    fields += [pa.field(column, pa.string(), False) for column in ("settings", "functions", "examples")]
    fields += [pa.field(f"logo_{image}", pa.string()) for image in LOGO_IMAGES]
    for target in TARGETS:
        prefix = target.replace("-", "_")
        fields += [pa.field(f"{prefix}_file", pa.string()), pa.field(f"{prefix}_sha256", pa.string()),
                   pa.field(f"{prefix}_size", pa.int64()), pa.field(f"{prefix}_source", pa.string())]
    return pa.schema(fields)


def extensions_schema() -> pa.Schema:
    """The schema of extensions_parquet() of registry.py"""
    fields = [pa.field(column, pa.string(), False) for column in ("name", "repository", "title", "description",
                                                                   "versions_file")]
    fields += [pa.field(f"logo_{image}", pa.string()) for image in LOGO_IMAGES]
    fields.append(pa.field("published", pa.timestamp("ms", tz="UTC"), False))
    return pa.schema(fields)


def precedence(version: str) -> tuple:
    core, _, pre_release = version.partition("-")
    major, minor, patch = map(int, core.split("."))
    identifiers = tuple((0, int(part), "") if part.isdigit() else (1, 0, part)
                        for part in pre_release.split(".")) if pre_release else ()
    return major, minor, patch, not pre_release, identifiers


def versions_key(name: str) -> str:
    return f"extensions/{name}/dbdcx-extension-versions.parquet"


def main() -> None:
    root = Path(sys.argv[1]) if len(sys.argv) > 1 else DEFAULT
    rows: dict[str, list[dict]] = {name: [] for name in MANIFESTS}
    for name, channel, version, commit, sha256, size, published, source in BUILDS:
        manifest = MANIFESTS[name]
        images = BUILD_LOGOS.get((name, commit), ())
        row = {
            "name": name, "channel": channel, "version": version, "repository": f"dbdcx/{name}", "commit": commit,
            # A manifest has a logo from contract 0.2.0, a monochrome one from 0.3.0
            "contract": "0.3.0" if "monochrome" in images else "0.2.0" if images else "0.1.0",
            "title": manifest["title"], "description": manifest["description"],
            "published": datetime.datetime.fromisoformat(published).replace(tzinfo=datetime.UTC),
        }
        row |= {field: json.dumps(manifest[field], ensure_ascii=False) for field in ("settings", "functions", "examples")}
        for image in LOGO_IMAGES:
            file = f"logo-{image.replace('_', '-')}.svg"
            path = f"extensions/{name}/{channel}/{commit}/{file}" if image in images else None
            row[f"logo_{image}"] = path
            if path is not None:
                (root / path).parent.mkdir(parents=True, exist_ok=True)
                shutil.copyfile(LOGOS / f"{name}-{file.removeprefix('logo-')}", root / path)
        for target in TARGETS:
            prefix = target.replace("-", "_")
            present = target == "wasm32-wasip1"
            row |= {
                f"{prefix}_file": f"extensions/{name}/{channel}/{commit}/{name}-{target}.wasm" if present else None,
                f"{prefix}_sha256": sha256 if present else None,
                f"{prefix}_size": size if present else None,
                f"{prefix}_source": source if present else None,
            }
        rows[name].append(row)

    extension_rows = []
    for name in sorted(rows):
        ordered, latest = [], []  # the latest build of every channel that has one, the release first
        for channel in CHANNELS:
            builds = [row for row in rows[name] if row["channel"] == channel]
            builds.sort(key=(lambda row: precedence(row["version"])) if channel == "release"
                        else (lambda row: row["published"]), reverse=True)
            ordered += builds
            if not builds:
                continue
            latest.append(next((row for row in builds if precedence(row["version"])[3] or channel != "release"),
                               builds[0]))
        logo = next((row for row in latest if row["logo_light_theme"]), latest[0])
        extension_rows.append({
            "name": name, "repository": latest[0]["repository"], "title": latest[0]["title"],
            "description": latest[0]["description"], "versions_file": versions_key(name),
            **{f"logo_{image}": logo[f"logo_{image}"] for image in LOGO_IMAGES},
            "published": max(row["published"] for row in rows[name]),
        })
        path = root / versions_key(name)
        path.parent.mkdir(parents=True, exist_ok=True)
        pq.write_table(pa.Table.from_pylist(ordered, schema=versions_schema()), path)
    pq.write_table(pa.Table.from_pylist(extension_rows, schema=extensions_schema()), root / "dbdcx-extensions.parquet")
    print(f"{len(BUILDS)} builds of {len(rows)} extensions in {root}")


if __name__ == "__main__":
    main()
