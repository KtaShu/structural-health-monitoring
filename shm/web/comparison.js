let range = null,
  anchor = null;
function compare(start, end, k, L, R, width, dpr) {
  const tilt = names.indexOf($("sensor").value) % 4 === 0;
  $("compareMode").hidden = !tilt;
  const n = names[4 * floor + (names.indexOf($("sensor").value) % 4 === 3 ? 0 : 3)],
    c =
      tilt && $("compareMode").value === "y"
        ? {
            display: "INC-0" + (floor + 1) + " · Synthetic Y",
            unit: "mrad",
            actual: inclinations[floor].transverse,
          }
        : data.channels[n];
  const plot = $("context"),
    p = plot.getContext("2d");
  plot.width = width * dpr;
  plot.height = 88 * dpr;
  p.scale(dpr, dpr);
  const a = c.actual.slice(start, end).filter(Number.isFinite);
  $("secondary").textContent = c.display + " · " + fmt(c.actual[k]) + " " + c.unit + "  /  same time window";
  if (!a.length) return;
  const low = Math.min(...a),
    high = Math.max(...a),
    x = (i) => L + ((i - start) * (R - L)) / Math.max(1, end - start - 1);
  p.fillStyle = "#bab7ae";
  p.font = "11px Consolas";
  p.fillText(fmt(high), 5, 17);
  p.fillText(fmt(low), 5, 77);
  p.strokeStyle = "#393933";
  p.strokeRect(L, 10, R - L, 64);
  let pen = false;
  p.strokeStyle = "#71caff";
  p.beginPath();
  for (let i = start; i < end; i++) {
    const v = c.actual[i];
    if (v == null) {
      pen = false;
      continue;
    }
    const y = 74 - ((v - low) * 64) / (high - low || 1);
    if (pen) p.lineTo(x(i), y);
    else p.moveTo(x(i), y);
    pen = true;
  }
  p.stroke();
  p.strokeStyle = "#ffc05a";
  p.beginPath();
  p.moveTo(x(k), 0);
  p.lineTo(x(k), 84);
  p.stroke();
}
