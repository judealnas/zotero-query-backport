# Zotero Query Backport (experimental source scaffold)

A temporary Zotero 10-only adapter for Zotero 11's upstream `Zotero.SearchQuery` parser. It does not edit records, database schema, or HTTP ports and adds no UI. No production compatibility claim is made.

## Build

Requires Git and either Python 3 or uv. Run either command from the project directory in PowerShell.

```powershell
python .\build.py
uv run .\build.py
```

The script defaults to the pinned Zotero 11.0-beta.4 commit. To override it, pass a full 40-character upstream commit SHA with `--ref`. The script fetches the selected commit from GitHub into a temporary Git repository and removes it after the build, including on failure. It writes `dist/zotero-query-backport.xpi` in the project directory. The build records the exact commit and parser hash, preserves the upstream parser byte-for-byte, and includes its AGPL license. Downloads happen during the build. Zotero loads the packaged parser locally.

To build offline from an existing Zotero checkout, run `python build.py .\upstream`. This uses the checkout's `HEAD`. Pass `--ref` to select a different local commit or tag.

On GitHub, the **Build XPI** workflow runs the adapter tests and the pinned build on pushes and pull requests. You can also start it from **Actions → Build XPI → Run workflow** once the workflow is on the default branch. Download `zotero-query-backport.xpi` from the successful run's **Artifacts** section.

## Try in a disposable Zotero 10 profile

1. Open an isolated profile with a separate data directory and automatic sync disabled.
2. Tools > Plugins > gear menu > Install Plugin From File, select the generated XPI.
3. Use Quick Search with `by:Kim`, `title:"trapped ions"`, `year:2024`, `by:Kim (title:ions or title:atoms)`; compare with manually configured Advanced Search. Test blank search, Escape, normal words, quick-search modes, selection changes, tags, group libraries, and saved searches. Try a quick search while the Advanced Search pane is open (intentionally delegates to native behavior).
4. If queries behave incorrectly, disable/uninstall the plugin and restart Zotero. In Help > Debug Output Logging, look for errors and the "Query Backport: loaded" message. Check ordinary search and Advanced Search again.

Upstream syntax is not extended with an `author:` alias; use `by:`. Advanced Search UI and qualified Quick Search are intentionally mutually exclusive in this prototype. The upstream parser may depend on additional Zotero 11-only APIs; startup validates a few basic queries and declines to patch if compilation fails. Localization of new keywords uses English only; other parser functionality is not guaranteed. Native live-search, collection switches, plugin conflicts and actual results require integration testing in Zotero. No Zotero executable was available in the build environment. Unit tests use mocked interfaces and do not establish runtime compatibility.

Run adapter unit tests: `node --test tests/integration.test.cjs`.

## Sources / licensing

- https://github.com/zotero/zotero/blob/main/chrome/content/zotero/xpcom/searchQuery.js (upstream AGPL-3.0-or-later)
- https://github.com/zotero/zotero/blob/10.0.10/chrome/content/zotero/zoteroPane.js
- https://github.com/zotero/zotero/blob/main/chrome/content/zotero/elements/libraryView.js

Adapter and build files are offered under AGPL-3.0-or-later; upstream copyright and license remain in the packaged parser. The package intentionally targets Zotero 10 only and should be removed once native syntax becomes available.
