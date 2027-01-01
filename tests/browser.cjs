const { chromium } = require("playwright");
const assert = require("node:assert");
(async () => {
  const b = await chromium.launch(
    process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {},
  );
  try {
    const p = await b.newPage();
    p.setDefaultTimeout(2500);
    let errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    p.on("request", (r) => {
      if (!r.url().startsWith("file:")) errors.push(r.url());
    });
    await p.goto(
      require("url").pathToFileURL(require("path").resolve(process.argv[2] || "outputs/dashboard.html")).href,
    );
    await p.setViewportSize({ width: 1440, height: 960 });
    await p.waitForTimeout(450);
    if (process.env.SHM_SCREENSHOTS) await p.screenshot({ path: "outputs/glass-start.png" });
    await p.selectOption("#mapMode", "off");
    if (process.env.SHM_SCREENSHOTS) await p.screenshot({ path: "outputs/glass-clear.png" });
    await p.selectOption("#mapMode", "norm");
    await p.click("#tiltdemo");
    await p.waitForFunction(
      () => document.querySelector("#hint").textContent.includes("Example bound"),
      null,
      { timeout: 6000 },
    );
    await p.click("#play");
    const frozen = await p.innerText("#clock");
    await p.waitForTimeout(400);
    assert.equal(await p.innerText("#clock"), frozen);
    assert.equal(frozen, await p.innerText("#stamp"));
    await p.click("#back");
    await p.click("#forward");
    assert.equal(frozen, await p.innerText("#clock"));

    assert.match(await p.innerText("#validity"), /fault/);
    const v = await p.evaluate(() => shape().result);
    assert.equal(v.length, 7);
    assert.ok(Math.abs(v[6][1]) > 0.01);
    console.log(v[6], await p.innerText("#shift"));
    for (const mode of ["x", "y", "off", "norm"]) await p.selectOption("#mapMode", mode);
    await p.selectOption("#compareMode", "temp");
    await p.selectOption("#compareMode", "y");
    const mm = await p.innerText("#shift");
    const coords = () => p.evaluate(() => hit.map((a) => a[0]));
    const amplified = await coords();
    await p.locator("#gain").press("Home");
    assert.equal(await p.innerText("#shift"), mm);
    assert.notDeepEqual(await coords(), amplified);
    assert.equal(await p.inputValue("#gain"), "0");
    await p.locator("#gain").press("End");
    assert.equal(await p.innerText("#factor"), "×2000");
    await p.click("#deform");
    assert.equal(await p.locator("#gain").isDisabled(), true);
    await p.click("#deform");
    await p.locator("#gain").evaluate((el) => {
      el.value = 1000;
      el.dispatchEvent(new Event("input"));
    });
    assert.deepEqual(await coords(), amplified);
    for (let width of [1440, 768, 390, 320]) {
      await p.setViewportSize({ width, height: 960 });
      await p.waitForTimeout(200);
      for (const [name, count] of [
        ["forecast", 3],
        ["quality", 4],
      ]) {
        await p.click("#" + name + "Tab");
        const rows = p.locator("#" + name + " tr[data-level]:not([hidden])");
        assert.equal(await rows.count(), count);
        assert.equal(await rows.first().getAttribute("data-level"), "4");
        if (process.env.SHM_SCREENSHOTS && [1440, 390].includes(width))
          await p.locator("#events").screenshot({ path: "outputs/" + name + width + ".png" });
        await p.selectOption("#levelScope", "all");
        assert.equal(await rows.count(), count * 6);
        assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
        await p.selectOption("#levelScope", "level");
      }
      await p.click("#eventTab");
      if (process.env.SHM_SCREENSHOTS && [1440, 390].includes(width))
        await p.locator("#events").screenshot({ path: "outputs/events" + width + ".png" });
      await p.evaluate(() => window.scrollTo(0, 0));
      assert.ok(await p.evaluate(() => document.body.scrollWidth <= innerWidth));
      console.log(
        width,
        await p.evaluate(() => [
          document.body.scrollWidth,
          document.body.dataset.rendered,
          document.querySelectorAll(".pin").length,
        ]),
        errors,
      );
      if (process.env.SHM_SCREENSHOTS) await p.screenshot({ path: "outputs/glass" + width + ".png" });
    }
    await p.setViewportSize({ width: 1440, height: 960 });
    await p.click("#ys");
    await p.click("#home");
    await p.click("#solo");
    if (process.env.SHM_SCREENSHOTS) await p.screenshot({ path: "outputs/glassfloor.png" });
    const stamp = await p.innerText("#stamp");
    console.log(await p.innerText("#colors"));
    for (let i = 0; i < 6; i++) {
      await p.locator("#floors button").nth(i).click();
      for (let j = 0; j < 4; j++) {
        await p.locator(".pin:visible").nth(j).click();
        assert.equal(await p.inputValue("#sensor"), ["INC", "ACC", "STR", "TMP"][j] + "-0" + (i + 1));
        assert.equal(await p.innerText("#stamp"), stamp);
        assert.equal(await p.innerText("#logfloor"), "L0" + (i + 1));
      }
    }
    await p.locator("#floors button").nth(5).click();
    await p.locator(".pin:visible").last().click();
    assert.equal(await p.inputValue("#sensor"), "TMP-06");
    await p.click("#gap");
    assert.match(await p.innerText("#validity"), /Missing/);
    assert.match(await p.innerText("#colors"), /Missing 4/);
    await p.click("#solo");
    assert.match(await p.innerText("#colors"), /Missing 24/);
    await p.click("#latest");
    await p.click("#facade");
    await p.click("#explode");
    await p.click("#spin");
    await p.waitForTimeout(250);
    await p.click("#home");
    await p.selectOption("#filter", "eng");
    await p.locator("#list button").first().click();
    assert.equal(await p.inputValue("#window"), "custom");
    await p.click("#latest");
    await p.selectOption("#rate", "360");
    await p.click("#play");
    await p.waitForTimeout(500);
    await p.click("#play");
    console.log(await p.innerText("#clock"));
    assert.equal(await p.innerText("#clock"), await p.innerText("#stamp"));
    await p.locator("#scrub").press("End");
    assert.equal(await p.inputValue("#scrub"), "20159");
    await p.click("#back");
    await p.click("#play");
    await p.waitForTimeout(350);
    assert.match(await p.innerText("#play"), /Play/);
    assert.equal(await p.inputValue("#scrub"), "20159");
    await p.click("#reset");
    await p.locator("#chart").scrollIntoViewIfNeeded();
    const c = await p.locator("#chart").boundingBox();
    await p.mouse.move(c.x + 80, c.y + 55);
    await p.mouse.down();
    await p.mouse.move(c.x + 200, c.y + 55, { steps: 5 });
    await p.mouse.up();
    assert.equal(await p.inputValue("#window"), "custom");
    await p.click("#bench");
    await p.click("#monitor");
    for (const file of process.argv.slice(3)) {
      await p.goto(require("url").pathToFileURL(require("path").resolve(file)).href);
      assert.equal(await p.getAttribute("body", "data-rendered"), "true");
      assert.equal(await p.locator("#model").count(), 0);
      await p.selectOption("#sensor", "strain_ue");
      await p.selectOption("#mode", "residual");
      assert.match(await p.innerText("#readout"), /Residual/);
    }
    assert.deepEqual(errors, []);
    console.log("OK");
  } finally {
    await b.close();
  }
})();
