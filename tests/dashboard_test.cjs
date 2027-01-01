// Offline smoke test for dashboard rendering and control/event handlers.
// This is a DOM/canvas mock, not a real-browser visual test.
const fs = require("node:fs"),
  vm = require("node:vm"),
  assert = require("node:assert/strict");
const html = fs.readFileSync(process.argv[2] || "outputs/dashboard.html", "utf8");
const script = html.match(/<script>([\s\S]*?)<\/script>/)[1],
  elements = {};
function el(id) {
  return (elements[id] ??= {
    value: id === "window" ? "1440" : id === "mode" ? "actual" : "",
    checked: true,
    clientWidth: 900,
    clientHeight: 330,
    events: {},
    children: [],
    appendChild(e) {
      this.children.push(e);
      if (this.children.length === 1) this.value = e.value;
    },
    addEventListener(n, fn) {
      this.events[n] = fn;
    },
    getContext() {
      return new Proxy({}, { get: (_, key) => key === "createLinearGradient" ? () => ({addColorStop(){}}) : () => {}, set: () => true });
    },
  });
}
const tower = html.includes('id="model"');

const augment = (e) => {
  e.dataset ??= {};
  e.style = { setProperty() {} };
  e.setAttribute = (key, v) => (e[key] = v);
  e.replaceChildren = () => (e.children = []);
  e.querySelector = () => e.children[0];
  e.click = () => e.onclick();
  return e;
};
const body = { dataset: {} };
const document = {
  getElementById: (id) => augment(el(id)),
  createElement: () => augment(el(Symbol())),
  body,
  addEventListener() {},
};
const window = { devicePixelRatio: 1, addEventListener() {} };
const env = {
  document,
  window,
  location: { search: "?selftest" },
  devicePixelRatio: 1,
  innerWidth: 1440,
  ResizeObserver: class {
    observe() {}
  },
  clearTimeout() {},
};
if (tower) {
  el("mapMode").value = "norm";
  el("gain").value = "1000";
}
vm.runInNewContext(script, env);
if (tower) {
  assert.equal(el("sensor").children.length, 24);
  assert.equal(el("scene").children.length, 24);
  el("floors").children[5].click();
  assert.equal(el("sensor").value, "INC-06");
  el("scene").children[22].click();
  assert.equal(el("sensor").value, "STR-06");
  el("mode").value = "residual";
  el("mode").events.change();
  assert.match(el("readout").textContent, /Residual/);
  el("gap").click();
  assert.match(el("validity").textContent, /Missing/);
  el("latest").click();
  assert.match(el("readout").textContent, /UTC/);
  assert.equal(el("stamp").textContent, el("clock").textContent);
  assert.equal(body.dataset.rendered, "true");
  assert.match(el("forecast").innerHTML, /Ridge MAE/);
  assert.match(el("quality").innerHTML, /Gross outliers/);
  console.log("Tower rendering, level, sensor, residual, gap and clock checks passed");
  return;
}
assert.equal(body.dataset.selftest, "true");
assert.equal(body.dataset.rendered, "true");
assert.equal(el("sensor").value, "strain_ue");
assert.equal(el("window").value, "0");
el("chart").events.mousemove({ offsetX: 400 });
assert.match(el("readout").textContent, /UTC/);
el("sensor").value = "temperature_c";
el("mode").value = "actual";
el("sensor").events.change();
assert.equal(body.dataset.rendered, "true");
assert.match(el("forecast").innerHTML, /Ridge MAE/);
assert.match(el("quality").innerHTML, /Gross outliers/);
console.log("Dashboard DOM/canvas rendering, sensor, window, residual and hover controls passed (mock).");
