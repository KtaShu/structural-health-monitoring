// Offline smoke test for dashboard rendering and control/event handlers.
// This is a DOM/canvas mock, not a real-browser visual test.
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const html=fs.readFileSync(process.argv[2]||'outputs/dashboard.html','utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1],elements={};
function el(id){ return elements[id]??=( {value: id==='window'?'1440':id==='mode'?'actual':'',checked:true,clientWidth:900,clientHeight:330,events:{},children:[],appendChild(e){this.children.push(e);if(this.children.length===1)this.value=e.value},addEventListener(n,fn){this.events[n]=fn},getContext(){return new Proxy({},{get:()=>()=>{},set:()=>true})} } ) }
const body={dataset:{}};
const document={getElementById:el,createElement:()=>({}),body};
const window={devicePixelRatio:1,addEventListener(){}};
vm.runInNewContext(script,{document,window,location:{search:'?selftest'}});
assert.equal(body.dataset.selftest,'true');
assert.equal(body.dataset.rendered,'true');
assert.equal(el('sensor').value,'strain_ue');
assert.equal(el('window').value,'0');
el('chart').events.mousemove({offsetX:400});
assert.match(el('readout').textContent,/UTC/);
el('sensor').value='temperature_c';
el('mode').value='actual';el('sensor').events.change();
assert.equal(body.dataset.rendered,'true');
assert.match(el('forecast').innerHTML,/Ridge MAE/);
assert.match(el('quality').innerHTML,/Gross outliers/);
console.log('Dashboard DOM/canvas rendering, sensor, window, residual and hover controls passed (mock).');
