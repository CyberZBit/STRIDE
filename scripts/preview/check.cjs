// Exercise the offline bundle using React DOM and an in-memory test document.
// This checks navigation and state, not browser layout or native rendering.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const html = fs.readFileSync(path.resolve(__dirname,'../../dist/STRIDE.html'),'utf8');
const script = html.slice(html.indexOf('<script>')+8, html.indexOf('</script>'));

class Element {
  constructor(tag,doc,namespace) {
    this.nodeType=1;
    this.tagName=this.nodeName=tag.toUpperCase();
    this.namespaceURI=namespace || 'http://www.w3.org/1999/xhtml';
    this.ownerDocument=doc;
    this.style={setProperty(k,v){this[k]=v}};
    this.childNodes=[];
    this.attributes={};
    this.events={};
    this.value='';
  }
  setAttribute(k,v){this.attributes[k]=v}
  removeAttribute(k){delete this.attributes[k]}
  addEventListener(name,fn,capture){if(!capture)this.events[name]=fn}
  removeEventListener(){}
  appendChild(el){this.insertBefore(el,null)}
  insertBefore(el,before){
    el.parentNode?.removeChild(el);
    this.childNodes.splice(before?this.childNodes.indexOf(before):this.childNodes.length,0,el);
    el.parentNode=this;
  }
  removeChild(el){this.childNodes.splice(this.childNodes.indexOf(el),1);el.parentNode=null}
  get firstChild(){return this.childNodes[0]??null}
  get lastChild(){return this.childNodes.at(-1)??null}
  get textContent(){return this.nodeType===3?this.nodeValue:this.childNodes.map(n=>n.textContent).join('')}
  set textContent(value){this.childNodes=[];if(value)this.appendChild(this.ownerDocument.createTextNode(value))}
  get nodes(){return [this,...this.childNodes.flatMap(el=>el.nodes)]}
}
const window={addEventListener(){},HTMLIFrameElement:class{},confirm:()=>true};
const fields={};
const document={
  nodeType:9,defaultView:window,addEventListener(){},
  querySelector:key=>fields[key]??=new Element('div',document),
  createElement:tag=>new Element(tag,document),
  createElementNS:(ns,tag)=>new Element(tag,document,ns),
  createTextNode:text=>Object.assign(new Element('text',document),{nodeType:3,nodeValue:text}),
};
window.document=document;
document.body=document.createElement('body');
document.documentElement=document.createElement('html');
const root=document.querySelector('#root');
document.querySelector('#size').value='414,896';
document.querySelector('#data').value='sample';
const errors=[];
const context={window,document,console,location:{protocol:'file:'},innerHeight:900,innerWidth:1300,
  setTimeout,clearTimeout,setInterval,clearInterval,queueMicrotask,performance,navigator:{userAgent:'Test'},
  reportError:error=>{errors.push(error);console.error(error)}};
vm.runInNewContext(script,context,{filename:'preview.js'});
const settle=()=>new Promise(resolve=>setTimeout(resolve,85));
function see(label){
  assert.ifError(errors[0]);
  assert(root.textContent.includes(label),'Expected '+label+' in '+root.textContent.slice(0,320));
}
async function tap(label){
  const button=root.nodes.find(el=>el.tagName==='BUTTON' && (el.attributes['aria-label']===label || el.textContent.includes(label)));
  assert(button,'Missing '+label+' in '+root.textContent.slice(0,320));
  root.events.click({type:'click',target:button,button:0,bubbles:true,preventDefault(){},stopPropagation(){}});
  await settle();
}
async function run(){
  await settle();
  see('Recent walks');
  see('3.84 km');
  const recent = root.nodes.find(el=>el.tagName==='BUTTON' && el.textContent.includes('3.84 km'));
  assert.equal(recent.style.flexDirection, 'row', 'Recent walks must retain their native row layout');
  assert(!root.textContent.includes('undefined'), 'All walk times must be formatted');
  await tap('3.84 km');see('Walk details');
  await tap('Done');await tap('See all');see('Your saved walks');
  await tap('Records');see('LIFETIME DISTANCE');see('Best week');
  for (const label of ['Farthest walk', 'Most steps', 'Milestones']) {
    const row = root.nodes.find(el=>el.tagName==='BUTTON' && el.textContent.includes(label));
    assert.equal(row.style.flexDirection, 'row', label + ' must retain its native row layout');
  }
  await tap('Farthest walk');see('Walk details');await tap('Done');
  await tap('Milestones');see('162 earned');
  await tap('Lifetime');await tap('Total distance');see('Locked');
  await tap('Records');await tap('More');
  await tap('Explored map');see('Mapped walks');see('Areas visited');see('New this month');await tap('This year');
  await tap('This month');await tap('Fit all');await tap('Back');
  await tap('Settings');see('Stockholm time');
  await tap('Distance units');await tap('Miles');await tap('Back');see('Miles');
  await tap('Automatic walks');await tap('Automatic walks');see('Monitoring for walks');
  await tap('10 min');see('10 min');
  await tap('Recover missed walks');await tap('Walk notifications');
  see('Home location');
  await tap('Use current location as home');see('Forget home');
  await tap('Forget home');see('Use current location as home');
  await tap('Automatic walks');see('Detect walks automatically');
  assert(!root.textContent.includes('Minimum walk length'));
  await tap('Back');await tap('Backup & restore');
  await tap('Choose backup folder');see('Backup saved');
  await tap('Back');await tap('Back');await tap('Home');see('2.39 mi');
  await tap('2.39 mi');await tap('Delete walk');
  await tap('More');await tap('Settings');await tap('Backup & restore');await tap('Restore missing walks');see('Restored 1 walk');
  await tap('Restore missing walks');see('No missing walks');
  await tap('Back');await tap('Back');await tap('Home');see('2.39 mi');
  await tap('Start walk');see('Walk in session');
  await tap('Pause');see('Walk paused');
  await tap('Resume');see('Walk in session');
  await tap('End walk');see('Nice work!');await tap('Done');
  for(const pause of [false,true]) {
    fields['#data'].value='automatic';
    fields['#data'].onchange();
    await settle();
    see('Walk in session');see('Fit route');
    const id=window.previewActivity.id;
    assert(id.startsWith('live-'));
    if(pause) {
      await tap('Pause');see('Walk paused');
      assert.equal(window.previewActivity.id,id);
      assert(window.previewActivity.paused);
      await tap('Resume');see('Walk in session');
    }
    await tap('End walk');see('Nice work!');
    assert.equal(window.previewActivity,null);
    await tap('Done');see('Recent walks');
    assert(!root.textContent.includes('Walk in session'));
  }
  for(const mode of ['old','empty']) {
    fields['#data'].value=mode;
    fields['#data'].onchange();
    await settle();
    see('0.00');
    see(mode==='old'?'3.84 km':'Your first walk');
  }
  await tap('Records');see('No personal bests');
  await tap('More');await tap('Explored map');see('Complete a walk with GPS');
  console.log('Passed offline React preview navigation, walking, units, milestone, backup and history checks.');
}
run().then(()=>process.exit(0),error=>{console.error(error);process.exit(1)});
