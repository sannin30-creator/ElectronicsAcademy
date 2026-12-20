// Проверка геометрии 3D-мастерской: ищет пересечения деталей и провалы под стол. Запуск: KEYS=flash,tv OPEN=1 node tools/check-3d-collisions.js (нужен playwright; без KEYS — все приборы; OPEN=1 — разобранное состояние). Ожидаемое замечание: bot×cord (вилка шнура проходит через стенку блока питания — так задумано).
const { chromium } = require('playwright');
(async () => { const keys = (process.env.KEYS||'').split(',').filter(Boolean), open = process.env.OPEN==='1';
  const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 1280, height: 860 } });
  const allKeys = keys.length ? keys : null;
  const p0 = await ctx.newPage();
  await p0.goto('file:///home/claude/out/Electronics_Academy_v3_3/src/index.html'); await p0.waitForTimeout(300);
  const devs = allKeys || await p0.evaluate(()=>Object.keys(Workshop3DDevs.BP)); await p0.close();
  const MIN = +process.env.MIN || 1.2;
  for (const key of devs) {
    const p = await ctx.newPage(); const errs=[]; p.on('pageerror',e=>errs.push(e.message));
    await p.addInitScript(()=>{localStorage.setItem('ea_tours_v1',JSON.stringify({done:{},offered:true}));localStorage.setItem('ea_guide_v1',JSON.stringify({started:true}));localStorage.setItem('ea_mob_hint','1');localStorage.setItem('ea_friendly','0');});
    await p.goto('file:///home/claude/out/Electronics_Academy_v3_3/src/index.html'); await p.waitForTimeout(400);
    await p.evaluate(()=>document.getElementById('repairBtn').click()); await p.waitForTimeout(200);
    await p.evaluate((key)=>{ const R=window.RepairCore; const o=R.ORDERS.find(o=>o.dev===key); const bt=document.querySelector('[data-act="take"][data-id="'+o.id+'"]'); bt.disabled=false; bt.click(); }, key);
    await p.waitForTimeout(800);
    if (open) { await p.click('[data-w3b="all"]'); await p.waitForTimeout(11000); }
    await p.addStyleTag({content:'.w3-cam *{transition:none!important;animation:none!important}'}); await p.waitForTimeout(300);
    const res = await p.evaluate(([MIN])=>{
      const S = Workshop3D.last.state; const out = { sunk: [], hit: [] }; Object.keys(S.P).forEach((id)=>{ if (S.P[id].el) S.P[id].el.style.display=''; }); /* платы при закрытом корпусе скрыты ради скорости */
      const pm = (e)=>{ const t=getComputedStyle(e).transform; return t==='none'?new DOMMatrix():new DOMMatrix(t); };
      const prims = [];
      Object.keys(S.P).forEach((id)=>{ if (/^(stock|driver|tray|mug|scr\d|shadow)/.test(id)) return; const root = S.P[id].el;
        root.querySelectorAll('[data-bx],[data-cy]').forEach((e)=>{
          let M = new DOMMatrix(); const chain=[]; for (let n=e; n && n!==root.parentNode; n=n.parentNode) chain.push(n); chain.reverse(); chain.forEach(n=>{ M = M.multiply(pm(n)); });
          let w,h,d,hol=0; if (e.dataset.bx){ [w,h,d]=e.dataset.bx.split(',').map(Number);} else { const [r,hh,ho]=e.dataset.cy.split(',').map(Number); w=2*r; d=2*r; h=hh; hol=ho; }
          const pts=[]; for (const x of [-w/2,w/2]) for (const y of [0,-h]) for (const z of [-d/2,d/2]) { const q = M.transformPoint(new DOMPoint(x,y,z)); pts.push([q.x,-q.y,q.z]); }
          const mn=[0,1,2].map(i=>Math.min(...pts.map(p=>p[i]))), mx=[0,1,2].map(i=>Math.max(...pts.map(p=>p[i])));
          prims.push({ id, mn, mx, hol, kind: e.dataset.bx?'b':'c', dims:(e.dataset.bx||e.dataset.cy) });
        }); });
      const seen = {};
      prims.forEach((a)=>{ if (a.mn[1] < -0.3) { const k=a.id; if(!seen['s'+k]) { seen['s'+k]=1; out.sunk.push(k+' y='+a.mn[1].toFixed(1)); } } });
      for (let i=0;i<prims.length;i++) for (let j=i+1;j<prims.length;j++) { const a=prims[i], b=prims[j]; if (a.id===b.id || a.hol || b.hol) continue;
        const ov=[0,1,2].map(k=>Math.min(a.mx[k],b.mx[k])-Math.max(a.mn[k],b.mn[k])); if (ov.every(v=>v>MIN)) { const k=[a.id,b.id].sort().join('×'); if (!seen[k]) { seen[k]=1; out.hit.push(k+' ['+ov.map(v=>v.toFixed(1))+'] '+a.dims+' / '+b.dims); } } }
      return out; }, [MIN]);
    console.log('==', key, open?'OPEN':'ASM', errs.slice(0,2).join('|')); if (res.sunk.length) console.log('  sunk:', res.sunk.join('; ')); res.hit.slice(0,14).forEach(h=>console.log('  hit:',h)); if (res.hit.length>14) console.log('  …ещё',res.hit.length-14);
    await p.close();
  }
  await b.close(); process.exit(0);
})();
