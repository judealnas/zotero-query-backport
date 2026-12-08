/* SPDX-License-Identifier: AGPL-3.0-or-later */
/* Adapter for Zotero 10's existing Quick Search and temporary Advanced Search filters. */
function installQueryPatch({pane, document, parser, getMode, log}) {
  const original = pane.search;
  let owned = false, active = true, serial = Promise.resolve(), sequence = 0;
  const field = () => document.getElementById('zotero-tb-search');
  const deck = () => document.getElementById('zotero-advanced-search-pane-deck');
  const uiOpen = () => deck()?.state !== 'closed';
  // Native Advanced Search owns the advanced filter when its pane is open.
  const restore = async () => {
    if (!owned) return;
    owned = false;
    if (pane.itemsView && !uiOpen()) await pane.itemsView.setFilter('advanced-search', null);
  };
  function wrapped(runAdvanced) {
    const value = field()?.searchTextbox?.value;
    const ticket = ++sequence;
    const execute = async () => {
      if (!active || ticket !== sequence || value == null || !pane.itemsView) return;
      if (uiOpen()) { owned = false; return original.call(pane, runAdvanced); }
      // Do not run a partly typed quoted phrase.
      if (!runAdvanced && parser.hasOpenQuote(value)) return;
      let query;
      try { query = parser.getSearch(value, {mode: getMode()}); }
      catch (error) { log(error); }
      if (!query) { await restore(); return original.call(pane, runAdvanced); }
      const view = pane.itemsView;
      const spinner = document.getElementById('zotero-tb-search-spinner');
      try {
        spinner?.setAttribute('status', 'animate');
        if (spinner) spinner.style.visibility = 'visible';
        owned = true;
        await view.setFilter('search', '');
        if (ticket !== sequence || !active || pane.itemsView !== view || uiOpen()) return;
        await view.setFilter('advanced-search', query);
        pane.clearItemsPaneMessage?.();
      } catch (error) {
        log(error);
        await restore();
        if (active && ticket === sequence) return original.call(pane, runAdvanced);
      } finally {
        spinner?.style.removeProperty('visibility');
        spinner?.removeAttribute('status');
      }
    };
    const result = serial.then(execute);
    serial = result.catch(log);
    return result;
  }
  pane.search = wrapped;
  return async (refresh = true) => {
    active = false;
    ++sequence;
    if (pane.search === wrapped) pane.search = original;
    if (refresh) { await serial; await restore(); await original.call(pane, true); }
  };
}
