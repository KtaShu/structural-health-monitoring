const inclinations = names.filter((n) => n.startsWith("INC-")).map((n) => data.channels[n]);
// A separate deterministic transverse component, with the same availability mask.
inclinations.forEach((c, f) => {
  c.transverse = c.actual.map((a, k) => {
    if (a == null) return null;
    const t = (2 * Math.PI * k) / 1440;
    return (
      (0.074 + 0.006 * f) * Math.cos(t - 0.07 * f) +
      0.023 * Math.sin(3 * t + 0.3 * f) +
      0.009 * Math.sin(0.083 * k + f)
    );
  });
});
const sequential = ["#1c337f", "#236ab8", "#03b6ce", "#55d7a4", "#e9d64b", "#ff703e"];
const diverging = ["#294ba2", "#2188d1", "#5dd1ee", "#dce5e4", "#fed286", "#ff9054", "#cd4359"];
function palette(valid) {
  const mode = $("mapMode").value,
    mag = mode === "norm",
    colors = mag ? sequential : diverging;
  const steps = mag ? [0, 0.5, 1, 2, 4, 8] : [-8, -3, -1, 0, 1, 3, 8];
  const ticks = steps.map((x) => x / (isolated ? 5 : 1));
  const key = mode + isolated + valid;
  if ($("ramp").dataset.key !== key) {
    $("ramp").dataset.key = key;
    $("ramp").style.background =
      valid && mode !== "off" ? "linear-gradient(to right," + colors.join(",") + ")" : "#414141";
    $("ticks").innerHTML = !valid
      ? "No tilt data"
      : mode === "off"
        ? "Architectural materials"
        : ticks.map((v) => "<span>" + v + "</span>").join("");
  }
  if (mode === "off" || !valid) return null;
  const rgb = colors.map((hex) =>
    hex
      .slice(1)
      .match(/../g)
      .map((x) => parseInt(x, 16)),
  );
  return (x, y) => {
    const value = mag ? Math.hypot(x, y) : mode === "x" ? x : y;
    let i = 0;
    while (i < ticks.length - 2 && value > ticks[i + 1]) i++;
    const u = clamp((value - ticks[i]) / (ticks[i + 1] - ticks[i]), 0, 1);
    return "rgb(" + rgb[i].map((v, j) => Math.round(v * (1 - u) + rgb[i + 1][j] * u)).join(",") + ")";
  };
}
$("mapMode").onchange = () => render();
$("compareMode").onchange = () => draw();
$("ys").onclick = () => {
  stop();
  az = -Math.PI / 2;
  el = 0.12;
  zoom = 1;
  render();
};
function shape() {
  const selected = isolated ? [inclinations[floor]] : inclinations;
  const angles = selected.map((c) => c.actual[minute]);
  const valid = angles.every(Number.isFinite);
  const flagged = selected.some((c) => c.eng[minute] === 1);
  const result = [[0, 0]];
  if (valid)
    selected.forEach((c) => {
      const [x, y] = result.at(-1);
      result.push([x + 3.4 * c.actual[minute], y + 3.4 * c.transverse[minute]]);
    });
  const [ux, uy] = result.at(-1);
  const enabled = $("deform").checked;
  const gain = enabled && valid ? Number($("gain").value) : 0;
  $("gain").disabled = !enabled;
  $("factor").textContent = enabled ? "×" + $("gain").value : "Off";
  $("shift").textContent =
    (isolated ? "L0" + (floor + 1) + " relative" : "Roof") +
    " · " +
    (valid
      ? "X " + ux.toFixed(2) + "  Y " + uy.toFixed(2) + "  |Uxy| " + Math.hypot(ux, uy).toFixed(2) + " mm"
      : "—");
  $("measure").dataset.warn = String(!valid || flagged);
  $("validity").textContent = !valid
    ? "Missing tilt · reference only"
    : flagged
      ? "Simulated sensor fault · apparent shift"
      : "Illustrative · synthetic tilt";
  return { result, gain, color: palette(valid) };
}
for (const id of ["deform", "gain", "outline"]) $(id).addEventListener("input", render);
$("side").onclick = () => {
  stop();
  az = 0;
  el = 0.12;
  zoom = 1;
  render();
};
