const logRows = [];
for (const [i, n] of names.entries())
  for (const kind of ["stat", "eng"])
    data.channels[n][kind].forEach((flag, k) => {
      if (flag === 1) logRows.push({ i, k, kind });
    });
logRows.sort((a, b) => b.k - a.k);
let page = 0;
function showLog() {
  const all = $("levelScope").value === "all";
  for (const id of ["forecast", "quality"]) {
    const rows = $(id).rows;
    if (rows) {
      for (const row of [...rows].slice(1)) {
        row.hidden = !all && Number(row.dataset.level) !== floor + 1;
      }
      $(id + "View").scrollTop = 0;
    }
  }
  $("logfloor").textContent = "L0" + (floor + 1);
  const rows = logRows
    .filter((r) => all || Math.floor(r.i / 4) === floor)
    .filter((r) => $("filter").value === "all" || r.kind === $("filter").value);
  const bounded = logRows.filter((r) => r.kind === "eng" && Math.floor(r.i / 4) === floor);
  $("demo").disabled = $("jump").disabled = !bounded.length;
  $("tiltdemo").disabled = !bounded.some((r) => r.i % 4 === 0);
  $("list").replaceChildren();
  if (!rows.length) $("list").textContent = "No matching events";
  $("page").textContent =
    (rows.length ? page + 1 : 0) + "–" + Math.min(page + 5, rows.length) + " / " + rows.length;
  $("prev").disabled = !page;
  $("next").disabled = page + 5 >= rows.length;
  for (const { i, k, kind } of rows.slice(page, page + 5)) {
    const b = document.createElement("button"),
      c = data.channels[names[i]];
    b.innerHTML =
      "<span>" +
      data.timestamps[k].slice(0, 16).replace("T", " ") +
      "</span><span>" +
      sites[i][0] +
      '</span><strong class="' +
      (kind === "eng" ? "bound" : "") +
      '">' +
      (kind === "eng" ? "Example bound" : "Statistical") +
      "</strong><span>" +
      fmt(c.actual[k]) +
      " " +
      c.unit +
      "</span><span>↗</span>";
    b.onclick = () => {
      $("sensor").value = names[i];
      $("mode").value = "actual";
      $("flags").checked = true;
      setRange(Math.max(0, k - 90), Math.min(data.timestamps.length, k + 91), k);
      $("heading").scrollIntoView({ block: "center" });
    };
    $("list").appendChild(b);
  }
}
$("prev").onclick = () => {
  page -= 5;
  showLog();
};
$("next").onclick = () => {
  page += 5;
  showLog();
};
$("filter").onchange = () => {
  page = 0;
  showLog();
};
showLog();

$("levelScope").onchange = () => {
  page = 0;
  showLog();
};
for (const name of ["event", "forecast", "quality"]) {
  $(name + "Tab").onclick = () => {
    for (const key of ["event", "forecast", "quality"]) {
      $(key + "Tab").setAttribute("aria-pressed", String(key === name));
      $(key + "View").hidden = key !== name;
    }
    $("eventTools").hidden = name !== "event";
    $("comparison").hidden = name !== "forecast";
    $("qualityNote").hidden = name !== "quality";
  };
}
