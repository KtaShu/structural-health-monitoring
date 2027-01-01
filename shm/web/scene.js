function render() {
  const idx = names.indexOf($("sensor").value);
  floor = Math.floor(idx / 4);
  refresh();
  paintTime();
  floors.forEach((b, f) => b.setAttribute("aria-pressed", f === floor));
  const W = scene.clientWidth,
    H = scene.clientHeight;
  if (!W || !H) return;
  const d = devicePixelRatio || 1;
  if (model.width !== Math.round(W * d) || model.height !== Math.round(H * d)) {
    model.width = Math.round(W * d);
    model.height = Math.round(H * d);
  }
  g.setTransform(d, 0, 0, d, 0, 0);
  g.clearRect(0, 0, W, H);
  const pitch = spread ? 5 : 3.4,
    C = Math.cos(az),
    S = Math.sin(az),
    A = Math.cos(el),
    B = Math.sin(el);
  const { result, gain, color: fieldColor } = shape();
  const ratio = gain / 1000;
  const room = isolated ? 0 : 12;
  const scale = isolated
    ? zoom * Math.min(W / 29, H / 26)
    : zoom * Math.min(W / ((W < 450 ? 36 : 35) + room), H / (6 * pitch * A + (23 + room) * B + 5));
  const depth = (x, y) => x * S + y * C;
  function offset(z) {
    if (result.length < 2) return [0, 0];
    const h = z - (isolated ? floor * pitch : 0);
    const i = clamp(Math.floor(h / pitch), 0, result.length - 2);
    const part = clamp((h - i * pitch) / 3.4, 0, 1);
    return result[i].map((v, j) => v + (result[i + 1][j] - v) * part);
  }
  function P(x, y, z, reference = false) {
    const [dx, dy] = reference ? [0, 0] : offset(z);
    const u = x + dx * ratio - (isolated ? 0 : 4.4);
    y += dy * ratio;
    return [
      W / 2 + (u * C - y * S) * scale,
      H / 2 + scale * (depth(u, y) * B - (z - (isolated ? floor * pitch + 1.5 : 3 * pitch)) * A),
    ];
  }
  function path(points, stroke, fill, weight = 0.8) {
    g.beginPath();
    points.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y)));
    if (fill) {
      g.closePath();
      g.fillStyle = fill;
      g.fill();
    }
    if (stroke) {
      g.strokeStyle = stroke;
      g.lineWidth = weight;
      g.stroke();
    }
  }
  function box(x, y, z, w, l, h, colors) {
    if (fieldColor && z >= 0) {
      const tint = fieldColor(...offset(z + h / 2));
      colors = [tint, tint, fieldColor(...offset(z + h)), "#a6dcf18a"];
    }
    const slab = w === 19 && l === 13 && z >= 0;
    if (slab && facade && !isolated && z < 5 * pitch) {
      g.save();
      g.globalAlpha = 0.63;
    }
    const edge = colors[3],
      base = [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ].map(([u, v]) => [x + (u * w) / 2, y + (v * l) / 2]);
    const bottom = base.map((q) => P(...q, z)),
      top = base.map((q) => P(...q, z + h));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      if (depth((base[i][0] + base[j][0]) / 2 - x, (base[i][1] + base[j][1]) / 2 - y) > 0)
        path([bottom[i], bottom[j], top[j], top[i]], edge, colors[i % 2], 0.55);
    }
    path(top, edge, colors[2], 0.7);
    if (slab && facade && !isolated && z < 5 * pitch) g.restore();
  }
  const gridZ = isolated ? floor * pitch - 0.5 : -1;
  for (let n = -42; n <= 42; n += 3) {
    for (const a of [0, 1])
      path(
        [-42, 42].map((t) => (a ? P(t, n, gridZ) : P(n, t, gridZ))),
        n === 0 ? "#57615e" : "#363e3d",
        null,
        0.65,
      );
  }
  if (!isolated)
    path(
      [
        [-10, -7],
        [10, -7],
        [13, 9],
        [-7, 9],
      ].map((p) => P(...p, -0.94)),
      null,
      "#0006",
    );
  if (isolated) box(0, 0, floor * pitch - 0.32, 19, 13, 0.32, ["#87949a", "#516370", "#75868b", "#cbdadd"]);
  else box(0, 0, -0.95, 20, 14, 0.95, ["#545c5d", "#373f44", "#7a8586", "#adbbbc"]);
  const columns = [];
  for (const x of [-9, -3, 3, 9]) for (const y of [-6, 0, 6]) columns.push([x, y]);
  columns.sort((a, b) => depth(...a) - depth(...b));
  for (let f = 0; f < 6; f++) {
    if (isolated && f !== floor) continue;
    const z = f * pitch;
    if (isolated) {
      for (let x = -9; x <= 9; x += 1.5) path([P(x, -6, z), P(x, 6, z)], "#91a4ad");
      for (let y = -6; y <= 6; y += 1.5) path([P(-9, y, z), P(9, y, z)], "#91a4ad");
    }
    const parts = [...columns, [0, 0]].sort((a, b) => depth(...a) - depth(...b));
    for (const [x, y] of parts) {
      if (x === 0) box(0, 0, z, 4.6, 4, 3.15, ["#486471", "#324754", "#7194a0", "#90b2bc"]);
      else box(x, y, z, 0.52, 0.52, 3.15, ["#7497ad", "#456781", "#c1dfeb", "#bcddeb"]);
    }
    const roof = z + 3.4;
    if (!isolated)
      box(0, 0, roof - 0.3, 19, 13, 0.3, ["#567a95", "#385674", f === 5 ? "#829dac" : "#3f6580", "#a2d7eb"]);
    if (!isolated) for (const x of [-9, -3, 3, 9]) path([P(x, -6, roof), P(x, 6, roof)], "#43586099");
    if (!isolated) for (const y of [-6, 0, 6]) path([P(-9, y, roof), P(9, y, roof)], "#43586099");
    if (!isolated && f === 5) box(0, 0, roof, 4.6, 4, 1.2, ["#627e89", "#405861", "#c9d6d6", "#e0eded"]);
    if (isolated) {
      g.setLineDash([5, 4]);
      path(
        [
          [-9, -6],
          [9, -6],
          [9, 6],
          [-9, 6],
          [-9, -6],
        ].map((q) => P(...q, roof)),
        "#c7dde0",
        "#a2cfdd19",
      );
      g.setLineDash([]);
    }
    if (!isolated && facade) {
      for (const side of [0, 1]) {
        const sign = Math.sign(side ? S : C),
          half = side ? 6.5 : 9.5,
          count = side ? 8 : 12;
        const point = (u, h) => (side ? P(sign * 9.5, u, z + h) : P(u, sign * 6.5, z + h));
        function rect(a, b, h, t, fill, stroke = null) {
          path([point(a, h), point(b, h), point(b, t), point(a, t)], stroke, fill, 0.5);
        }
        if (Math.abs(side ? S : C) < 0.001) continue;
        const step = (2 * half) / count;
        const glass = g.createLinearGradient(...point(-half, 3.4), ...point(half, 0));
        glass.addColorStop(0, side ? "#588fb04a" : "#a1cfe449");
        glass.addColorStop(0.42, "#35577930");
        glass.addColorStop(0.48, "#b7deef4a");
        glass.addColorStop(0.69, "#86b9d42c");
        glass.addColorStop(1, "#24436565");
        rect(-half, half, 0, 3.4, glass);
        if (fieldColor) {
          g.save();
          g.globalAlpha = 0.27;
          rect(-half, half, 0, 3.4, fieldColor(...offset(z + 1.7)));
          g.restore();
        }
        for (let j = 0; j < count; j++) {
          const x = -half + j * step;
          if ((j + side) % 4 === 1) rect(x, x + step, 0.12, 3.08, "#c3e9ff12");
          path([point(x, 0), point(x, 3.4)], "#abd0ea4a", null, 0.65);
        }
        rect(-half, half, 2.56, 2.62, "#a8cde855");
        rect(-half, half, 3.08, 3.36, "#0f284f7a");
        const selected = floor === f;
        g.save();
        g.shadowColor = selected ? "#ffe0a4" : "#9bbac5";
        g.shadowBlur = selected ? 4 : 2;
        path(
          [point(-half, 3.4), point(half, 3.4)],
          selected ? "#ffe4ac" : "#a0d4ed",
          null,
          selected ? 1.65 : 1,
        );
        for (let j = 0; j <= count; j += 4) {
          const x = -half + j * step;
          path([point(x, 0), point(x, 3.4)], "#bfe6faac", null, 1.1);
        }
        g.restore();
      }
      if (!f && C > 0 && !fieldColor) {
        box(0, 7.55, 2.81, 5, 2.25, 0.16, ["#7198ae", "#3a5165", "#90afbf", "#c4e1f2"]);
        for (let j = 0; j < 3; j++)
          box(0, 7.15 + j * 0.56, -0.32 - j * 0.3, 5, 0.6, 0.32, [
            "#73787a",
            "#666866",
            "#bbbcb8",
            "#858685",
          ]);
      }
    }
    if (!isolated && f === 5 && !fieldColor) {
      const curb = ["#858989", "#555e63", "#e3e2d8", "#b8bbb9"];
      for (const t of [-1, 1]) {
        box(0, t * 6.4, roof, 19, 0.2, 0.52, curb);
        box(t * 9.4, 0, roof, 0.2, 12.6, 0.52, curb);
      }
      for (const x of [-6, -3.9]) {
        box(x, 1, roof, 1.8, 3, 0.92, curb);
        for (const y of [0.35, 1.65]) {
          const ring = Array.from({ length: 20 }, (_, i) =>
            P(x + 0.55 * Math.cos((i * Math.PI) / 10), y + 0.55 * Math.sin((i * Math.PI) / 10), roof + 0.94),
          );
          path(ring, "#72797c", "#34454e");
          for (let i = 0; i < 10; i += 2) path([ring[i], ring[i + 10]], "#87959b");
        }
      }
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 3; j++) {
          const x = 3 + i * 1.38,
            y = -4 + j * 2.4;
          path(
            [
              P(x, y, roof + 0.58),
              P(x + 1.31, y, roof + 0.58),
              P(x + 1.31, y + 2.27, roof + 0.1),
              P(x, y + 2.27, roof + 0.1),
            ],
            "#b0c9d2",
            "#274963",
          );
        }
    }
  }
  if (gain && $("outline").checked) {
    g.save();
    g.setLineDash([5, 4]);
    const ink = "#ddf5ff";
    const corners = [
      [-9.5, -6.5],
      [9.5, -6.5],
      [9.5, 6.5],
      [-9.5, 6.5],
    ];
    for (let f = isolated ? floor : 0; f < (isolated ? floor + 1 : 6); f++) {
      const bottom = f * pitch,
        top = bottom + 3.4;
      for (let i = 0; i < 4; i++) {
        const a = corners[i],
          b = corners[(i + 1) % 4];
        if (depth(a[0] + b[0], a[1] + b[1]) < 0) continue;
        path(
          [P(...a, bottom, true), P(...a, top, true), P(...b, top, true), P(...b, bottom, true)],
          ink,
          null,
          1.2,
        );
      }
    }
    g.restore();
  }
  sites.forEach(([code, label, loc, x, y, f], i) => {
    const active = i === idx,
      [col, labelState] = categories[statusAt(i)],
      b = pins[i];
    if (isolated && Math.floor(i / 4) !== floor) {
      hit[i] = [Infinity, Infinity];
      b.hidden = true;
      return;
    }
    b.style.setProperty("--key", col);
    const message =
      labelState + (statusAt(i) === 2 && data.channels[code].stat[minute] === 1 ? " + stat" : "");
    if (!b.querySelector("em")) b.appendChild(document.createElement("em"));
    b.querySelector("em").textContent = message
      .replace("Example bound", "Bound")
      .replace("Statistical", "Stat.");
    b.setAttribute("aria-pressed", active);
    const [u, v] = P(x, y, f * 3.4 + (pitch - 3.4) * Math.max(0, Math.ceil(f) - 1));
    hit[i] = [u, v];
    b.hidden = Math.floor(i / 4) !== floor;
    if (b.hidden) {
      g.beginPath();
      g.arc(u, v, statusAt(i) === 2 ? 6 : 4, 0, Math.PI * 2);
      g.fillStyle = col;
      g.fill();
      g.strokeStyle = "#162835";
      g.lineWidth = 1;
      g.stroke();
      return;
    }
    const left = i % 4 === 0 || i % 4 === 2,
      tx = left ? 9 : W - b.offsetWidth - 9,
      ty = H * [0.16, 0.09, 0.77, 0.68][i % 4];
    b.style.left = tx + "px";
    b.style.top = ty + "px";
    const end = left ? tx + b.offsetWidth : tx,
      mid = ty + b.offsetHeight / 2;
    path(
      [
        [u, v],
        [end + (left ? 12 : -12), mid],
        [end, mid],
      ],
      col,
      null,
      active ? 1.8 : 1,
    );
    g.beginPath();
    g.arc(u, v, active ? 9 : 6, 0, Math.PI * 2);
    g.fillStyle = "#151717";
    g.fill();
    g.strokeStyle = col;
    g.stroke();
    g.fillStyle = col;
    g.fillRect(u - 4, v - 4, 8, 8);
    if (active) $("place").textContent = code + " / " + loc;
  });
  g.fillStyle = "#dbdcca";
  g.font = "11px Consolas";
  g.fillText(isolated ? "L0" + (floor + 1) + " / CUTAWAY" : "SYNTHETIC / 24 SENSORS", 12, 20);
  for (const [x, y, z, c, t] of [
    [1, 0, 0, "#ff907c", "X"],
    [0, 1, 0, "#9cddba", "Y"],
    [0, 0, 1, "#83c7ff", "Z"],
  ]) {
    const dx = (x * C - y * S) * 21,
      dy = (depth(x, y) * B - z * A) * 21;
    path(
      [
        [W - 40, H - 32],
        [W - 40 + dx, H - 32 + dy],
      ],
      c,
      null,
      1.5,
    );
    g.fillStyle = c;
    g.fillText(t, W - 43 + dx * 1.4, H - 29 + dy * 1.4);
  }
}
function orbit(x, y) {
  az += x;
  el = clamp(el + y, 0.09, 1.26);
  render();
}
function stop() {
  rotating = false;
  $("spin").textContent = "Rotate";
}
model.onpointerdown = (e) => {
  stop();
  model.setPointerCapture(e.pointerId);
  drag = down = [e.clientX, e.clientY];
};
model.onpointermove = (e) => {
  if (drag) {
    orbit((e.clientX - drag[0]) * 0.009, (e.clientY - drag[1]) * 0.006);
    drag = [e.clientX, e.clientY];
  }
};
model.onlostpointercapture = () => (drag = null);
model.onkeydown = (e) => {
  const move = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[
    e.key
  ];
  if (move) {
    e.preventDefault();
    stop();
    orbit(...move);
  }
};
$("plus").onclick = () => {
  zoom = Math.min(1.65, zoom * 1.12);
  render();
};
$("minus").onclick = () => {
  zoom = Math.max(0.55, zoom / 1.12);
  render();
};
$("explode").onclick = () => {
  spread = !spread;
  $("explode").setAttribute("aria-pressed", spread);
  render();
};
$("home").onclick = () => {
  if (isolated) isolate(false);
  stop();
  az = 0.59;
  el = 0.38;
  zoom = 1;
  facade = true;
  $("facade").textContent = "Structure";
  spread = false;
  $("explode").setAttribute("aria-pressed", false);
  render();
};
let frame;
$("spin").onclick = () => {
  if (rotating) return stop();
  rotating = true;
  $("spin").textContent = "Pause";
  cancelAnimationFrame(frame);
  let last = performance.now();
  function tick(t) {
    if (!rotating) return;
    orbit(Math.min(50, t - last) * 0.00042, 0);
    last = t;
    frame = requestAnimationFrame(tick);
  }
  frame = requestAnimationFrame(tick);
};
new ResizeObserver(render).observe(scene);

model.onpointerup = (e) => {
  if (!down || Math.hypot(e.clientX - down[0], e.clientY - down[1]) > 6) return;
  const distances = hit.map(([x, y]) => Math.hypot(x - e.offsetX, y - e.offsetY));
  const d = Math.min(...distances);
  if (d < 17) pins[distances.indexOf(d)].click();
};
