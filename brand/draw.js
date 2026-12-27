// Draws every icon from brand/logo.html. Needs Playwright with Chrome: node brand/draw.js
const { chromium } = require(process.env.PLAYWRIGHT || 'playwright'), fs = require('fs'), path = require('path');
const root = path.join(__dirname, '..'), res = path.join(root, 'android/app/src/main/res');
const files = [['icon', 1024, 'brand/icon.png'], ['icon', 192, 'web/icon.png'], ['back', 864, res + '/drawable-nodpi/icon_back.png'], ['front', 864, res + '/drawable-nodpi/icon_front.png'], ['mono', 432, res + '/drawable-nodpi/icon_mono.png'], ['note', 96, res + '/drawable-xxxhdpi/note.png']];
(async () => {
  const b = await chromium.launch({ executablePath: process.env.CHROME }), p = await b.newPage();
  await p.goto('file://' + path.join(__dirname, 'logo.html'));
  for (const [k, s, f] of files) {
    await p.setViewportSize({ width: s, height: s });
    await p.evaluate(([k, s]) => { document.body.innerHTML = svg(k, s); }, [k, s]);
    fs.writeFileSync(path.isAbsolute(f) ? f : path.join(root, f), await p.screenshot({ omitBackground: true }));
  }
  await b.close();
})();
