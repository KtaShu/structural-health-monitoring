function draw(cursor) {
  if ($("signals").hidden) return;
  const available = !!data.channels[$("sensor").value].residual.length;
  if ($("mode").options) $("mode").options[1].disabled = !available;
  if (!available && $("mode").value === "residual") $("mode").value = "actual";
  const width = canvas.clientWidth || 900,
    height = canvas.clientHeight || 330,
    dpr = window.devicePixelRatio || 1;
  canvas.width = width * dpr;
  canvas.height = height * dpr;
  ctx.scale(dpr, dpr);
  const c = data.channels[$("sensor").value],
    mode = $("mode").value,
    end = range?.[1] ?? data.timestamps.length,
    start = range?.[0] ?? Math.max(0, end - (+$("window").value || end)),
    s = mode === "residual" && c.residual.length ? c.residual : c.actual;
  const k = Number.isInteger(cursor) ? clamp(cursor, start, end - 1) : clamp(minute, start, end - 1);
  const changed = minute !== k;
  minute = k;
  if (changed && Number.isInteger(cursor)) render();
  if (!Number.isInteger(cursor)) {
    const previous = floor;
    render();
    if (previous !== floor) {
      page = 0;
      showLog();
    }
    $("heading").innerHTML =
      "<b>" +
      c.display +
      (names.indexOf($("sensor").value) % 4 === 0 ? " X" : "") +
      " · " +
      c.unit +
      "</b><small>" +
      data.timestamps[start].slice(0, 16).replace("T", " ") +
      " — " +
      data.timestamps[end - 1].slice(5, 16).replace("T", " ") +
      " UTC</small>";
  }
  const raw = mode !== "residual",
    bounds = raw ? report.example_bounds[$("sensor").value]?.configured : null;
  const series = [[s, "#ffc05a", raw ? "Observed" : "Residual"]];
  if (mode === "actual" && c.ridge.length)
    series.push([c.ridge, "#71caff", "Ridge"], [c.persistence, "#9687c8", "Persistence"]);
  const marks = $("flags").checked
    ? [
        [c.stat, "#dc92ff", "Statistical"],
        [raw ? c.eng : [], "#ff796e", "Outside bounds"],
      ].filter(([v]) => v.length)
    : [];
  $("legend").innerHTML =
    [...series, ...marks]
      .map(([v, color, label]) => '<span><i style="background:' + color + '"></i>' + label + "</span>")
      .join("") +
    (bounds
      ? '<span style="color:#ff9b90">Dashed bounds ' +
        (bounds.lower ?? "−∞") +
        " … " +
        (bounds.upper ?? "∞") +
        " " +
        c.unit +
        "</span>"
      : "");
  $("readout").textContent = "No readings in this window";
  let min = Infinity,
    max = -Infinity;
  for (let [v] of series) {
    for (let k = start; k < end; k++) {
      if (v[k] != null) {
        min = Math.min(min, v[k]);
        max = Math.max(max, v[k]);
      }
    }
  }
  if (!isFinite(min)) {
    $("secondary").textContent = "";
    $("context").width = 1;
    ctx.fillStyle = "#eaf2ff";
    ctx.fillText("No valid values in window", 40, 40);
    state = null;
    return;
  }
  const limits = [bounds?.lower, bounds?.upper].filter(Number.isFinite);
  min = Math.min(min, ...limits);
  max = Math.max(max, ...limits);
  const pad = Math.max((max - min) * 0.08, 0.0001);
  min -= pad;
  max += pad;
  const L = 65,
    R = width - 20,
    T = 20,
    B = height - 45,
    x = (k) => L + ((k - start) / Math.max(1, end - start - 1)) * (R - L),
    y = (v) => B - ((v - min) / (max - min)) * (B - T);
  ctx.clearRect(0, 0, width, height);
  ctx.font = "11px system-ui";
  ctx.fillStyle = "#bab7ae";
  ctx.strokeStyle = "#393933";
  for (let i = 0; i <= 5; i++) {
    let yy = T + (i * (B - T)) / 5;
    ctx.beginPath();
    ctx.moveTo(L, yy);
    ctx.lineTo(R, yy);
    ctx.stroke();
    ctx.fillText(fmt(max - (i * (max - min)) / 5), 5, yy + 4);
  }
  const ticks = width < 520 ? 2 : 4;
  for (let i = 0; i <= ticks; i++) {
    let k = Math.round(start + (i * (end - start - 1)) / ticks);
    ctx.fillText(data.timestamps[k].slice(5, 16).replace("T", " "), Math.min(x(k) - 33, R - 65), B + 22);
  }
  ctx.save();
  ctx.beginPath();
  ctx.rect(L, T, R - L, B - T);
  ctx.clip();
  for (let i = 0; i <= ticks; i++) {
    let xx = L + ((R - L) * i) / ticks;
    ctx.beginPath();
    ctx.moveTo(xx, T);
    ctx.lineTo(xx, B);
    ctx.stroke();
  }
  ctx.setLineDash([5, 4]);
  ctx.strokeStyle = "#ff796e";
  for (const value of limits) {
    ctx.beginPath();
    ctx.moveTo(L, y(value));
    ctx.lineTo(R, y(value));
    ctx.stroke();
  }
  ctx.setLineDash([]);
  for (let [v, color] of [...series].reverse()) {
    ctx.strokeStyle = color;
    ctx.lineWidth = v === s ? 1.4 : 1;
    ctx.beginPath();
    let prev = false;
    for (let k = start; k < end; k++) {
      if (v[k] == null) {
        prev = false;
        continue;
      }
      if (prev) ctx.lineTo(x(k), y(v[k]));
      else ctx.moveTo(x(k), y(v[k]));
      prev = true;
    }
    ctx.stroke();
  }
  if ($("flags").checked) {
    for (const [f, col] of marks) {
      ctx.fillStyle = col;
      for (let k = start; k < end; k++) {
        if (f[k] === 1 && s[k] != null) {
          ctx.beginPath();
          ctx.arc(x(k), y(s[k]), 3, 0, 2 * Math.PI);
          ctx.fill();
        }
      }
    }
  }

  ctx.strokeStyle = "#9c978c";
  ctx.beginPath();
  ctx.moveTo(x(k), T);
  ctx.lineTo(x(k), B);
  ctx.stroke();
  $("readout").textContent = [
    data.timestamps[k].slice(0, 16).replace("T", " ") + " UTC",
    ...series.map(([v, _, label]) => label + " " + fmt(v[k]) + " " + c.unit),
    ...marks.filter(([v]) => v[k] === 1).map((m) => m[2]),
  ].join("  |  ");
  ctx.restore();
  compare(start, end, k, L, R, width, dpr);
  state = { start, end, L, R, s, c, k };
  document.body.dataset.rendered = "true";
}
for (let id of ["sensor", "window", "mode", "flags"]) $(id).addEventListener("change", draw);
$("reset").onclick = () => {
  pauseReplay();
  archive();
  minute = data.timestamps.length - 1;
  range = null;
  $("sensor").selectedIndex = 0;
  $("window").selectedIndex = 0;
  $("mode").selectedIndex = 0;
  $("flags").checked = true;
  draw();
};
function inspect(e) {
  if (!state) return;
  const { start, end, L, R } = state;
  draw(Math.round(start + ((e.offsetX - L) / (R - L)) * (end - start - 1)));
}
canvas.addEventListener("mousemove", (e) => {
  if (!running && anchor == null) inspect(e);
});
canvas.addEventListener("pointerdown", inspect);
canvas.addEventListener("keydown", (e) => {
  if (state && ["ArrowLeft", "ArrowRight"].includes(e.key)) {
    e.preventDefault();
    pauseReplay();
    draw(state.k + (e.key === "ArrowLeft" ? -1 : 1));
  }
});
function focusTime(k) {
  setRange(Math.max(0, k - 90), Math.min(data.timestamps.length, k + 91), k);
}
$("jump").onclick = () => {
  const events = logRows.filter((r) => r.kind === "eng" && Math.floor(r.i / 4) === floor);
  const r = events.find((r) => r.k < minute - 12) || events[0];
  if (r) {
    $("sensor").value = names[r.i];
    $("mode").value = "actual";
    $("flags").checked = true;
    focusTime(r.k);
  }
};
$("gap").onclick = () =>
  focusTime(data.timestamps.findIndex((_, k) => names.every((n) => data.channels[n].actual[k] == null)));
$("latest").onclick = () => {
  pauseReplay();
  archive();
  range = null;
  $("window").value = "1440";
  minute = data.timestamps.length - 1;
  draw();
};
window.addEventListener("resize", draw);
draw();
