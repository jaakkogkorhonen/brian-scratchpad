const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');

class Element {
 constructor(tag='div') { this.tagName=tag;this.children=[];this.dataset={};this.attributes={};this.classNames=new Set();this.classList={add:name=>this.classNames.add(name)};this._text=''; }
 set textContent(value) { this._text=String(value);this.children=[]; }
 get textContent() { return this._text+this.children.map(child=>child.textContent ?? String(child)).join(''); }
 setAttribute(name,value) { this.attributes[name]=String(value); }
 append(...children) { this.children.push(...children); }
}
const window={};
vm.runInNewContext(fs.readFileSync('web/status.js','utf8'),{window,document:{createElement:tag=>new Element(tag)}});

test('shared status renders a clear message, next action, state, and accessible live region',()=>{
 const host=new Element();
 window.scratchStatus.render(host,{state:'unknown',message:'Kuittausta ei saatu.',action:'Tarkista tila ennen jatkamista.'});
 assert.equal(host.dataset.state,'unknown');
 assert.equal(host.textContent,'Kuittausta ei saatu. Tarkista tila ennen jatkamista.');
 assert.equal(host.attributes.role,'status');
 assert.equal(host.attributes['aria-live'],'polite');
 assert.equal(host.attributes['aria-atomic'],'true');
 assert.ok(host.classNames.has('scratch-status'));
});

test('shared status replaces prior detail and places technical text behind disclosure',()=>{
 const host=new Element();
 window.scratchStatus.render(host,{state:'error',message:'Päivitys epäonnistui.',detail:'HTTP 502'});
 assert.equal(host.children.length,1);
 assert.equal(host.children[0].tagName,'details');
 assert.equal(host.children[0].children[0].textContent,'Lisätiedot');
 assert.match(host.textContent,/HTTP 502/);
 window.scratchStatus.render(host,{state:'saved',message:'Tallennettu tällä laitteella.'});
 assert.equal(host.dataset.state,'saved');
 assert.equal(host.textContent,'Tallennettu tällä laitteella.');
 assert.equal(host.children.length,0);
});

test('idle draft status leaves the host untouched',()=>{
 const host=new Element();
 window.scratchStatus.draft(host,'idle');
 assert.equal(host.textContent,'');
 assert.equal(host.attributes.role,undefined);
});
