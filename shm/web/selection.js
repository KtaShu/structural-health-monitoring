function setRange(a, b, k) {
  pauseReplay();
  archive();
  minute = k;
  range = [a, b];
  $("window").value = "custom";
  draw();
  draw(k);
}
$("window").addEventListener("change", () => {
  pauseReplay();
  archive();
  range = null;
});
function indexAt(e) {
  return clamp(
    Math.round(state.start + ((e.offsetX - state.L) / (state.R - state.L)) * (state.end - state.start - 1)),
    state.start,
    state.end - 1,
  );
}
canvas.addEventListener("pointerdown", (e) => {
  pauseReplay();
  if (!state) return;
  anchor = indexAt(e);
  canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener("pointermove", (e) => {
  if (anchor == null || !state) return;
  const k = indexAt(e);
  draw(k);
  const x = state.L + ((anchor - state.start) * (state.R - state.L)) / (state.end - state.start - 1);
  ctx.fillStyle = "#ffc05a33";
  ctx.fillRect(x, 20, e.offsetX - x, canvas.clientHeight - 65);
});
canvas.addEventListener("pointerup", (e) => {
  if (anchor == null || !state) return;
  const k = indexAt(e),
    a = anchor;
  anchor = null;
  if (Math.abs(k - a) >= 5) setRange(Math.min(k, a), Math.max(k, a) + 1, k);
  else draw(k);
});
canvas.onpointercancel = () => (anchor = null);
$("context").onpointermove = (e) => {
  if (!running && state) draw(indexAt(e));
};
