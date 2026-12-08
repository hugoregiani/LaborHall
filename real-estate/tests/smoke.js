/* Teste de fumaça da Análise de Real Estate.
   Uso: node real-estate/tests/smoke.js [arquivo.html] [pasta-das-capturas]
   Abre o HTML no Chromium (WebGL por software), passa por todas as páginas, abre a planta 3D
   em tela cheia, seleciona uma área, testa o gráfico PSL × mês e confere os totais.
   Sai com código 1 se houver erro de JavaScript ou total divergente. */
const { chromium } = require('playwright');
const path = require('path');
const fs = require('fs');
(async () => {
  const file = path.resolve(process.argv[2] || path.join(__dirname, '..', '..', 'Analise_Real_Estate_Macae_2026-01_a_2026-10.html'));
  const shots = process.argv[3] ? path.resolve(process.argv[3]) : null;
  if (shots) fs.mkdirSync(shots, {recursive:true});
  const browser = await chromium.launch({args:['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']});
  const page = await browser.newPage({viewport:{width:1600, height:1000}});
  const errs = [];
  page.on('pageerror', e => errs.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errs.push('console: ' + m.text()); });
  const shot = async n => { if (shots) await page.screenshot({path:path.join(shots, n + '.png')}); };
  await page.goto('file://' + file);
  await page.evaluate(() => localStorage.clear());
  await page.reload(); await page.waitForTimeout(700);
  for (const v of ['home', 'mes', 'psl', 'areas', 'base', 'planta']){
    await page.evaluate(v => { RealEstate.state.view = v; RealEstate.render(); }, v);
    await page.waitForTimeout(v === 'planta' ? 4000 : 500); await shot('p_' + v);
  }
  const tot = await page.evaluate(() => { const A = RealEstate.agg(); return {tot:A.tot, meses:A.ks.length, out:A.byM['2026-10'] ? A.byM['2026-10'].tot : null}; });
  await page.evaluate(() => { RealEstate.state.ui.fs = true; RealEstate.render(true); }); await page.waitForTimeout(4000); await shot('fs');
  await page.evaluate(() => RealEstate.select3d('R008015|B34', true)); await page.waitForTimeout(2500); await shot('fs_b34');
  const sel = await page.evaluate(() => [RealEstate.state.ui.fs, RealEstate.state.ui.sel3d, document.querySelectorAll('.v3-map canvas').length]);
  // zoom no cursor: a roda aproxima e o alvo da câmera anda na direção do ponto sob o cursor
  await page.evaluate(() => { RealEstate.v3Fit(false); }); await page.waitForTimeout(800);
  const cv = await page.$('.v3fs .v3d-wrap canvas'), bb = await cv.boundingBox();
  const zx = bb.x + bb.width * 0.3, zy = bb.y + bb.height * 0.62;
  const P = await page.evaluate(([x, y]) => RealEstate.worldAt(x, y), [zx, zy]);
  const c0 = await page.evaluate(() => RealEstate.camState());
  await page.mouse.move(zx, zy); for (let i = 0; i < 3; i++){ await page.mouse.wheel(0, -240); await page.waitForTimeout(120); }
  await page.waitForTimeout(500);
  const c1 = await page.evaluate(() => RealEstate.camState());
  const dd = (a, b) => Math.hypot(a[0] - b[0], a[2] - b[2]);
  const zoomOk = !!P && c1.d < c0.d * 0.8 && dd(c1.t, P) < dd(c0.t, P) * 0.8;
  await shot('fs_zoom');
  // duplo clique: a vista anda até o ponto, sem mudar a seleção
  const sx = bb.x + bb.width * 0.62, sy = bb.y + bb.height * 0.5;
  const P2 = await page.evaluate(([x, y]) => RealEstate.worldAt(x, y), [sx, sy]);
  const selBefore = await page.evaluate(() => RealEstate.state.ui.sel3d);
  await page.mouse.dblclick(sx, sy); await page.waitForTimeout(1300);
  const c2 = await page.evaluate(() => RealEstate.camState());
  const selAfter = await page.evaluate(() => [RealEstate.state.ui.sel3d, RealEstate.state.ui.fs]);
  const flyOk = !!P2 && dd(c2.t, P2) < 3 && selAfter[0] === selBefore && selAfter[1] === true;
  await shot('fs_dblclick');
  console.log('zoom no cursor:', zoomOk, '· duplo clique:', flyOk);
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await page.evaluate(() => { RealEstate.state.view = 'home'; RealEstate.state.ui.sel3d = null; RealEstate.render(); }); await page.waitForTimeout(600);
  const trend = await page.evaluate(() => ({segs:document.querySelectorAll('.tr-seg').length, curvas:document.querySelectorAll('g.tr-s').length}));
  await browser.close();
  console.log(JSON.stringify({arquivo:file, totais:tot, telaCheia:sel, graficoPSL:trend}, null, 1));
  // referência: planilha 900204_RES Macaé 2026 V02 (jan–out/26)
  const ok = Math.abs(tot.tot - 8501011.59) < 1 && Math.abs(tot.out - 803124.92) < 1 && sel[0] && sel[1] === 'R008015|B34' && sel[2] === 1 && trend.segs > 0 && trend.curvas > 0 && zoomOk && flyOk;
  if (errs.length) console.log('ERROS:\n' + errs.join('\n'));
  if (errs.length || !ok){ console.log('FALHOU'); process.exit(1); }
  console.log('OK');
})();
