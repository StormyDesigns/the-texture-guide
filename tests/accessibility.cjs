// Automated checks only; manual WCAG review is also required.
const {chromium}=require('playwright');
const axe=require('axe-core');
const http=require('node:http'), fs=require('node:fs'), path=require('node:path');
const root=process.cwd(), port=8123;
const mime={'.html':'text/html','.js':'application/javascript','.css':'text/css','.svg':'image/svg+xml','.webp':'image/webp','.jpg':'image/jpeg','.png':'image/png'};
const server=http.createServer((req,res)=>{
  let p=path.resolve(root,'.'+decodeURIComponent(new URL(req.url,'http://localhost').pathname));
  if(!p.startsWith(root+path.sep)&&p!==root){res.writeHead(403);return res.end();}
  if(fs.existsSync(p)&&fs.statSync(p).isDirectory())p=path.join(p,'index.html');
  if(!fs.existsSync(p)){res.writeHead(404);return res.end();}
  res.setHeader('Content-Type',mime[path.extname(p)]||'application/octet-stream');res.end(fs.readFileSync(p));
});
(async()=>{
  await new Promise(r=>server.listen(port,'127.0.0.1',r));
  const base='http://127.0.0.1:'+port;
  const browser=await chromium.launch();
  const results=[];
  try{
    for(const width of [1280,320]){
      const page=await browser.newPage({viewport:{width,height:900},reducedMotion:'reduce'});
      // Avoid sending data or loading real listings during CI.
      await page.route('**/*',route=>route.request().url().startsWith(base)?route.continue():route.abort());
      for(const [name,location] of [['home','/'],['about','/about/'],['studio','/studio/'],['statement','/accessibility/'],['directory','/directory/?launch-preview=1'],['profile','/directory/?profile-demo=1#stylist/nia']]){
        await page.goto(base+location,{waitUntil:'domcontentloaded'});
        if(name==='studio')await page.locator('#studio-service-tags button').first().waitFor({timeout:15000});
        if(name==='directory'||name==='profile')await page.locator('article').first().waitFor({timeout:15000});
        await page.addScriptTag({content:axe.source});
        const scan=async(state)=>{
          const scan=await page.evaluate(()=>axe.run({runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}}));
          const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth+1);
          results.push({name,state,width,overflow,violations:scan.violations.map(v=>({id:v.id,impact:v.impact,help:v.help,nodes:v.nodes.map(n=>({target:n.target,summary:n.failureSummary}))})),incomplete:scan.incomplete.map(v=>({id:v.id,nodes:v.nodes.map(n=>n.target)}))});
        };
        await scan('initial');
        if(name==='studio'){
          await page.getByRole('button',{name:'Add relaxer',exact:true}).click();
          await scan('service editor');
          await page.getByRole('button',{name:'Submit for review'}).click();
          await scan('validation');
        }
        if(name==='directory'){
          if(await page.locator('#filters').isVisible()){await page.locator('#filters').click();await scan('filter dialog');await page.keyboard.press('Escape');}
          const photo=page.locator('.card-enlarge').first();
          if(await photo.isVisible()){await photo.click();await scan('photo dialog');await page.keyboard.press('Escape');}
        }
      }
      await page.close();
    }
  }finally{
    fs.mkdirSync('accessibility-results',{recursive:true});
    fs.writeFileSync('accessibility-results/axe.json',JSON.stringify(results,null,2));
    await browser.close();server.close();
  }
  for(const r of results)console.log(r.name,r.state,r.width,'violations:',r.violations.length,'overflow:',r.overflow,'manual checks:',r.incomplete.length);
  if(results.some(r=>r.violations.length||r.overflow))process.exitCode=1;
})().catch(e=>{console.error(e);server.close();process.exitCode=1;});
