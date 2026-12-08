const {test} = require('node:test');
const assert = require('node:assert/strict');
const vm = require('node:vm');
const fs = require('node:fs');
const scope = {};
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname, '../addon/integration.js'), 'utf8'), scope);
function setup() {
  const calls = [];
  const field = {searchTextbox:{value:''}};
  const deck = {state:'closed'};
  const pane = {search: async () => {calls.push(['native',field.searchTextbox.value]);}, itemsView:{setFilter:async (...args) => {calls.push(args);}}};
  const orig = pane.search;
  const undo = scope.installQueryPatch({pane, document:{getElementById: id => id.includes('pane-deck') ? deck : id==='zotero-tb-search' ? field : null}, parser:{getSearch: x => x.startsWith('by:') ? {query:x} : false, hasOpenQuote:x => x.split('"').length % 2 === 0}, getMode:()=> 'fields', log: e=>{throw e;}});
  return {calls,field,deck,pane,undo,orig};
}
test('qualified search and clearing',async()=>{
  let {calls,field,pane,undo,orig}=setup();
  field.searchTextbox.value='by:Kim'; await pane.search();
  assert.deepEqual(calls,[['search',''],['advanced-search',{query:'by:Kim'}]]);
  field.searchTextbox.value=''; await pane.search();
  assert.deepEqual(calls.slice(2),[['advanced-search',null],['native','']]);
  await undo(false); assert.equal(pane.search,orig);
});
test('ordinary search delegates to native',async()=>{
  let {calls,field,pane}=setup(); field.searchTextbox.value='quantum'; await pane.search();
  assert.deepEqual(calls,[['native','quantum']]);
});
test('open advanced search is not overwritten',async()=>{
  let {calls,field,pane,deck}=setup(); deck.state='open'; field.searchTextbox.value='by:Kim'; await pane.search();
  assert.deepEqual(calls,[['native','by:Kim']]);
});
test('unfinished quote waits',async()=>{
  let {calls,field,pane}=setup(); field.searchTextbox.value='by:"Kim'; await pane.search(); assert.equal(calls.length,0);
});
