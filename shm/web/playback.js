const last = data.timestamps.length - 1;
let running = false,
  timer = 0,
  remaining = 0,
  prior = 0,
  cache = "",
  view = null;
const tracks = [...Array(7)].map(() => new Uint8Array(last + 1));
names.forEach((name, i) => {
  const c = data.channels[name],
    track = tracks[Math.floor(i / 4)];
  for (let k = 0; k <= last; k++) {
    const bits = (c.stat[k] === 1 ? 1 : 0) | (c.eng[k] === 1 ? 2 : 0) | (c.actual[k] == null ? 4 : 0);
    track[k] |= bits;
    tracks[6][k] |= bits;
  }
});
const track = () => tracks[isolated ? floor : 6];
const limits = () => view || [0, last];
function paintTime() {
  const [a, b] = limits(),
    bar = $("scrub"),
    w = $("bands").clientWidth;
  if (!w) return;
  const label = data.timestamps[minute].slice(0, 16).replace("T", " ") + " UTC";
  $("clock").textContent = label;
  bar.setAttribute("aria-valuetext", label);
  const key = [a, b, w, isolated ? floor : 6].join("/");
  if (cache !== key) {
    cache = key;
    bar.min = a;
    bar.max = b;
    const date = (k) => data.timestamps[k].slice(5, 16).replace("T", " ");
    $("from").textContent = date(a);
    $("to").textContent = date(b);
    const p = $("bands").getContext("2d");
    p.canvas.width = w;
    p.canvas.height = 22;
    p.fillStyle = "#303735";
    p.fillRect(0, 0, w, 22);
    const flags = track(),
      unit = Math.ceil(w / (b - a + 1));
    for (let k = a; k <= b; k++) {
      const x = Math.floor(((w - 2) * (k - a)) / Math.max(1, b - a));
      if (k % 1440 === 0) {
        p.fillStyle = "#606864";
        p.fillRect(x, 0, 1, 22);
      }
      if (flags[k] & 1) {
        p.fillStyle = "#dc92ff";
        p.fillRect(x, 9, Math.max(2, unit), 5);
      }
      if (flags[k] & 2) {
        p.fillStyle = "#ff7769";
        p.fillRect(x, 0, Math.max(3, unit), 9);
      }
      if (flags[k] & 4) {
        p.fillStyle = "#a2afbc";
        p.fillRect(x, 15, Math.max(3, unit), 7);
      }
    }
  }
  bar.value = minute;
  const bits = track()[minute];
  $("hint").textContent =
    (isolated ? "L0" + (floor + 1) : "All floors") +
    " · " +
    (bits & 2
      ? "Example bound"
      : bits & 4
        ? "Missing data"
        : bits & 1
          ? "Statistical flag"
          : "Slows at bounds & gaps");
}
function pauseReplay() {
  running = false;
  clearTimeout(timer);
  $("play").textContent = "▶ Play";
}
function archive() {
  view = null;
  $("scope").value = "archive";
}
function seek(k) {
  const [a, b] = limits();
  k = clamp(k, a, b);
  if (!view && (!state || k < state.start || k >= state.end)) {
    const size = Math.max(181, state ? state.end - state.start : 1440);
    const start = clamp(k - Math.floor(size / 3), 0, Math.max(0, last + 1 - size));
    range = [start, Math.min(last + 1, start + size)];
    $("window").value = "custom";
    minute = k;
    draw();
  } else draw(k);
}
function advance() {
  if (!running) return;
  const now = performance.now(),
    flags = track(),
    b = limits()[1];
  const speed = +$("rate").value;
  remaining += (Math.min(300, now - prior) * (flags[minute] & 6 ? Math.min(speed, 4) : speed)) / 1000;
  prior = now;
  let next = minute;
  while (remaining >= 1 && next < b) {
    remaining--;
    next++;
    if (flags[next] & 6) {
      remaining = 0;
      break;
    }
  }
  if (next !== minute) seek(next);
  if (minute >= b) {
    pauseReplay();
    return;
  }
  timer = setTimeout(advance, 55);
}
function startReplay() {
  pauseReplay();
  if (minute >= limits()[1]) seek(limits()[0]);
  running = true;
  remaining = 0;
  prior = performance.now();
  $("play").textContent = "Ⅱ Pause";
  advance();
}
$("play").onclick = () => (running ? pauseReplay() : startReplay());
$("back").onclick = () => {
  pauseReplay();
  seek(minute - 1);
};
$("forward").onclick = () => {
  pauseReplay();
  seek(minute + 1);
};
$("scrub").onpointerdown = pauseReplay;
$("scrub").oninput = (e) => {
  pauseReplay();
  seek(+e.target.value);
};
$("scope").onchange = () => {
  pauseReplay();
  view =
    $("scope").value === "view"
      ? range
        ? [range[0], range[1] - 1]
        : [Math.max(0, last + 1 - (+$("window").value || last + 1)), last]
      : null;
  paintTime();
};
$("demo").onclick = () => replayExample(false);
$("tiltdemo").onclick = () => replayExample(true);
function replayExample(tilt) {
  if (tilt) {
    $("deform").checked = true;
    if (+$("gain").value === 0) $("gain").value = 1000;
    $("outline").checked = true;
  }
  const r = logRows.find(
    (r) => r.kind === "eng" && Math.floor(r.i / 4) === floor && (!tilt || r.i % 4 === 0),
  );
  if (!r) return;
  $("sensor").value = names[r.i];
  $("mode").value = "actual";
  $("flags").checked = true;
  const start = clamp(r.k - 40, 0, last - 80);
  setRange(start, start + 81, start + 10);
  $("scope").value = "view";
  view = [start, start + 80];
  $("rate").value = "10";
  paintTime();
  startReplay();
}
document.addEventListener("visibilitychange", () => {
  if (document.hidden) pauseReplay();
});
new ResizeObserver(paintTime).observe($("rail"));
