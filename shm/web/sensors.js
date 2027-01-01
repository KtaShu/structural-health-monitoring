const model = $("model"),
  g = model.getContext("2d"),
  scene = $("scene");

let facade = true,
  floor = 0,
  isolated = false,
  minute = data.timestamps.length - 1,
  priorView;
const categories = [
  ["#52e4b1", "No flag"],
  ["#dc92ff", "Statistical"],
  ["#ff7769", "Example bound"],
  ["#a2afbc", "Missing"],
  ["#73beff", "Reading only"],
];
function statusAt(i) {
  const c = data.channels[names[i]];
  return c.actual[minute] == null
    ? 3
    : c.eng[minute] === 1
      ? 2
      : c.stat[minute] === 1
        ? 1
        : c.stat[minute] == null
          ? 4
          : 0;
}
function refresh() {
  const counts = categories.map(() => 0);
  names.forEach((_, i) => {
    if (!isolated || Math.floor(i / 4) === floor) counts[statusAt(i)]++;
  });
  $("stamp").textContent = data.timestamps[minute].slice(0, 16).replace("T", " ") + " UTC";
  $("colors").innerHTML = categories
    .map(([color, label], i) => '<span style="--key:' + color + '">' + label + " " + counts[i] + "</span>")
    .join("");
}

const sites = names.map((code, i) => {
  const f = Math.floor(i / 4),
    j = i % 4;
  return [
    code,
    ["Inclination", "Acceleration", "Strain", "Temperature"][j],
    "L0" + (f + 1) + " · " + ["Column", "Slab", "Column base", "Perimeter"][j],
    [-9, 3, -3, 9][j],
    [6, 1, 6, 5][j],
    f + [0.69, 1, 0.18, 0.55][j],
  ];
});
const floors = Array.from({ length: 6 }, (_, f) => {
  const b = document.createElement("button");
  b.textContent = "L0" + (f + 1);
  b.onclick = () => selectChannel(4 * f + (names.indexOf($("sensor").value) % 4));
  $("floors").appendChild(b);
  return b;
});
$("facade").onclick = () => {
  facade = !facade;
  $("facade").textContent = facade ? "Structure" : "Façade";
  render();
};
$("sensor").value = "INC-04";
const solo = document.createElement("button");
solo.id = "solo";
solo.textContent = "Isolate";
solo.setAttribute("aria-pressed", "false");
$("floors").appendChild(solo);
function isolate(on) {
  stop();
  isolated = on;
  if (on) {
    priorView = [az, el, zoom, spread];
    az = 0.48;
    el = 0.88;
    zoom = 1;
    spread = false;
  } else if (priorView) [az, el, zoom, spread] = priorView;
  solo.textContent = on ? "All floors" : "Isolate";
  solo.setAttribute("aria-pressed", on);
  $("facade").hidden = $("explode").hidden = on;
  render();
}
solo.onclick = () => isolate(!isolated);
const pins = sites.map(([code, label], i) => {
  const b = document.createElement("button");
  b.className = "pin";
  b.innerHTML = code + "<small>" + label + "</small>";
  b.onclick = () => {
    selectChannel(i);
    if (innerWidth <= 1000) $("heading").scrollIntoView({ block: "start" });
  };
  scene.appendChild(b);
  return b;
});
const hit = [];
let down;
let az = 0.59,
  el = 0.38,
  zoom = 1,
  spread = false,
  rotating = false,
  drag = null;
const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
