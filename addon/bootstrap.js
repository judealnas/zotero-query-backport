/* SPDX-License-Identifier: AGPL-3.0-or-later */
var parser;
var integration;
var patches = new Map();
function install() {}
function uninstall() {}
function startup({rootURI}) {
  if (Zotero.SearchQuery) return; // Never shadow the native implementation.
  try {
    // Keep the upstream assignment and localization shim private to the plugin.
    let host = Object.create(Zotero);
    let words = {};
    let localeScope = {words};
    Services.scriptloader.loadSubScript(rootURI + 'query-locale.js', localeScope);
    host.ftl = Object.create(Zotero.ftl);
    Object.defineProperty(host.ftl, 'formatValueSync', {value: function(id, args) {
      if (Object.prototype.hasOwnProperty.call(words, id)) return words[id];
      return Zotero.ftl.formatValueSync(id, args);
    }});
    let scope = {Zotero: host};
    Services.scriptloader.loadSubScript(rootURI + 'searchQuery.js', scope);
    parser = host.SearchQuery;
    // Fail closed if the parser cannot compile basic queries against this version.
    for (let text of ['by:Kim', 'title:"trapped ions"', 'year:2024', 'by:Kim (title:ions or title:atoms)']) {
      if (!parser.getSearch(text, {mode: 'fields'})) throw new Error('Unsupported query: ' + text);
    }
    integration = {};
    Services.scriptloader.loadSubScript(rootURI + 'integration.js', integration);
    for (let win of Zotero.getMainWindows()) onMainWindowLoad({window: win});
    Zotero.debug('Query Backport: loaded');
  } catch (error) {
    parser = null;
    Zotero.logError(error);
  }
}
function onMainWindowLoad({window}) {
  if (!parser || patches.has(window)) return;
  const pane = window.ZoteroPane;
  if (!pane || typeof pane.search !== 'function') return;
  const undo = integration.installQueryPatch({pane, document: window.document, parser,
    getMode: () => Zotero.Prefs.get('search.quicksearch-mode'),
    log: error => Zotero.logError(error)});
  patches.set(window, undo);
}
function onMainWindowUnload({window}) {
  patches.get(window)?.(false);
  patches.delete(window);
}
async function shutdown(data, reason) {
  for (let undo of patches.values()) await undo(reason !== APP_SHUTDOWN);
  patches.clear();
  parser = null;
  integration = null;
}
