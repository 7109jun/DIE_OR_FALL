const { chromium } = require('playwright');
const path = require('path'), fs = require('fs');
const DIR = process.env.TRAILER_DIR || '/tmp/trailer';
const SITE = process.env.SITE || 'file://' + require('path').resolve(__dirname, '../../index.html');
// 화면 위에 도트풍 자막 띠를 띄운다
const CAP_CSS = `position:fixed;left:0;right:0;z-index:99999;display:flex;justify-content:flex-end;padding-right:28px;box-sizing:border-box;pointer-events:none;`;
async function cap(p, text, where = 'bottom') {
  await p.evaluate(([t, w, css]) => {
    let d = document.getElementById('capbar');
    if (!d) { d = document.createElement('div'); d.id = 'capbar'; document.body.appendChild(d); }
    d.style.cssText = css + (w === 'top' ? 'top:18px;' : 'bottom:22px;');
    d.innerHTML = t ? `<span style="background:#0e0d08;color:#ffcd1c;font:900 36px/1.2 'Noto Sans CJK KR','Noto Sans CJK SC',sans-serif;letter-spacing:2px;padding:10px 26px;border:4px solid #ffcd1c;box-shadow:6px 6px 0 #ffcd1c">${t}</span>` : '';
  }, [text, where, CAP_CSS]);
}
// 영상용 화면: 머리말을 숨기고 판을 크게 키운다
const STAGE_CSS = `.top,.track,.gear,.coach{display:none!important}.wrap{max-width:none!important;padding:8px 24px!important}body{zoom:1.12;overflow:hidden}.main{justify-content:center}`;
async function stage(p) { await p.addStyleTag({ content: STAGE_CSS }); }
const marks = {};
async function scene(b, name, init, fn) {
  const T0 = Date.now();
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 }, recordVideo: { dir: DIR, size: { width: 1280, height: 720 } } });
  const p = await ctx.newPage();
  p.mark = () => { marks[name] = (Date.now() - T0) / 1000; fs.writeFileSync(`${DIR}/marks.json`, JSON.stringify({ ...JSON.parse(fs.existsSync(`${DIR}/marks.json`) ? fs.readFileSync(`${DIR}/marks.json`) : '{}'), [name]: marks[name] })); };
  const errors = []; p.on('pageerror', e => errors.push(e.message));
  await p.addInitScript(init);
  await p.goto(SITE, { waitUntil: 'domcontentloaded' });
  await p.waitForTimeout(400);
  const t0 = Date.now();
  await fn(p);
  const dur = (Date.now() - t0) / 1000;
  const v = p.video();
  await ctx.close();
  fs.renameSync(await v.path(), `${DIR}/${name}.webm`);
  console.log(name, dur.toFixed(1), 's', errors);
  return dur;
}
module.exports = { stage, chromium, scene, cap, DIR, SITE };
