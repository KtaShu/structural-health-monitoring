const $ = (id) => document.getElementById(id),
  names = Object.keys(data.channels),
  report = data.report;
const fmt = (x) => (x == null ? "—" : Number(x).toPrecision(4));
for (const n of names) {
  let el = document.createElement("option");
  el.value = n;
  el.textContent = data.channels[n].display + " · " + data.channels[n].unit;
  $("sensor").appendChild(el);
}
$("cards").innerHTML =
  "<strong>" +
  (report.synthetic ? "SYNTHETIC DEMO" : "IMPORTED DATA") +
  "</strong> <b>" +
  data.timestamps.length.toLocaleString("en-US") +
  " min</b> " +
  names.length +
  " channels <span>Missing minutes <b>" +
  report.quality.missing_minutes +
  "</b></span><span>Duplicates removed <b>" +
  report.quality.duplicate_rows_dropped +
  "</b></span>";
$("comparison").textContent = "+" + report.horizon_minutes + " min · test set";
function switchPage(open) {
  pauseReplay();
  stop();
  $("cards").style.display = open ? "none" : "";
  $("signals").hidden = open;
  $("study").hidden = !open;
  $("monitor").setAttribute("aria-selected", String(!open));
  $("bench").setAttribute("aria-selected", String(open));
  if (!open) draw();
}
$("monitor").onclick = () => switchPage(false);
$("bench").onclick = () => switchPage(true);
$("forecast").innerHTML =
  "<tr><th>Channel</th><th>Test rows</th><th>Persistence MAE</th><th>Ridge MAE</th><th>Persistence RMSE</th><th>Ridge RMSE</th></tr>" +
  Object.entries(report.forecast)
    .map(
      ([n, m]) =>
        '<tr data-level="' +
        Number(n.slice(-2)) +
        '"><td>' +
        data.channels[n].display +
        " · " +
        data.channels[n].unit +
        "</td><td>" +
        m.test_rows +
        "</td><td>" +
        fmt(m.persistence.MAE) +
        "</td><td>" +
        fmt(m.ridge.MAE) +
        "</td><td>" +
        fmt(m.persistence.RMSE) +
        "</td><td>" +
        fmt(m.ridge.RMSE) +
        "</td></tr>",
    )
    .join("");
$("quality").innerHTML =
  "<tr><th>Channel</th><th>Missing on grid</th><th>Invalid / negative</th><th>Gross outliers</th><th>Statistical flags (test)</th><th>Example bound flags (all)</th></tr>" +
  names
    .map((n) => {
      let q = report.quality.sensor_quality[n],
        m = report.statistical[n];
      return (
        '<tr data-level="' +
        Number(n.slice(-2)) +
        '"><td>' +
        data.channels[n].display +
        "</td><td>" +
        q.missing_on_grid +
        "</td><td>" +
        (q.invalid_values + q.negative_rms) +
        "</td><td>" +
        q.gross_outliers +
        "</td><td>" +
        (m?.flags ?? "—") +
        "</td><td>" +
        (report.example_bounds[n]?.flags ?? "not set") +
        "</td></tr>"
      );
    })
    .join("");
for (const id of ["quality", "forecast"]) {
  const rows = $(id).rows;
  if (rows)
    for (const row of [...rows].slice(1))
      for (const cell of row.cells) cell.dataset.key = rows[0].cells[cell.cellIndex].textContent;
}
function selectChannel(index) {
  $("sensor").value = names[index];
  draw();
}
const canvas = $("chart"),
  ctx = canvas.getContext("2d");
let state;
