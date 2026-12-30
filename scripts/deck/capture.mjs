import { preview } from 'vite';
import { mkdir } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';

const media=fileURLToPath(new URL('../../media/',import.meta.url));

export async function capture(browser,faresOnly=false) {
  await mkdir(media+'shots',{recursive:true});
  const server=await preview({preview:{host:'127.0.0.1',port:4183,strictPort:true}});
  const page=await browser.newPage({viewport:{width:1600,height:900},deviceScaleFactor:1});
  try {
    const url=server.resolvedUrls.local[0];
    await page.route('**/*',route=>{
      const request=route.request().url();
      if(!request.startsWith(url)) return route.abort();
      if(request.startsWith(url+'api/')) return route.fulfill({status:204});
      return route.continue();
    });
    await page.goto(url+'?film=1&auto=1');
    await page.waitForFunction(()=>window.hwindi);
    const ready=()=>page.evaluate(async()=>{await document.fonts.ready;});
    const snap=async(name,clip)=>{
      await ready();
      await page.screenshot({path:media+`shots/${name}.jpg`,quality:96,clip});
    };
    const drive=(day,seed,time)=>page.evaluate(async({day,seed,time})=>{
      hwindi.hud(false);
      hwindi.start({day,seed});
      hwindi.frame(time);
      while(hwindi.game.haggle&&hwindi.game.t<time-.02) {
        await hwindi.talk('Deal');
        document.querySelector('[data-do=continue]').click();
        hwindi.frame(time-hwindi.game.t);
      }
    },{day,seed,time});
    const angle=async(name,offset,target=[0,1,0],fov=42,roll=0)=>{
      await page.evaluate(options=>hwindi.camera('pursuit',options),{offset,target,fov,roll});
      await snap(name);
    };
    if(faresOnly) return await cast();
    await page.addStyleTag({content:`.cover nav,.utilities,.cover-foot{display:none}
      .title-menu{margin:0 0 29vh 4.5vw}.brand{font-size:27vh}`});
    await ready();
    await page.screenshot({path:media+'cover.png'});
    await drive(0,9,59.5);
    await angle('heights',[-17,23,-27],[0,1,7],53);
    await angle('bend',[4.2,1.05,7],[-2.55,1.32,1],42,-.05);
    await drive(0,9,44.94);
    await angle('no-hurry',[-3.3,1.1,8.4],[-1.95,1.2,.4],36,-.04);
    await drive(0,7,51.08);
    await angle('fast-lane',[4.1,1.23,-12.5],[.25,1.15,-4.2],37,.04);
    await drive(0,9,6.8);
    await angle('rank',[4.2,1.05,7],[0,1.2,.6],39,-.05);
    await drive(2,6,2.9);
    await angle('rain',[-17,23,-27],[0,1,7],53);
    await page.evaluate(()=>{hwindi.camera();hwindi.hud(true);});
    await page.setViewportSize({width:1280,height:720});
    await page.evaluate(()=>{hwindi.start({seed:9,day:0});hwindi.frame(2.11);});
    await snap('shift');
    await page.evaluate(()=>{hwindi.show('change');hwindi.frame(.21);});
    await snap('zig');
    await cast();
    async function cast() {
      await page.setViewportSize({width:1280,height:720});
      for(const [seed,beat] of [[2,.67],[3,1.57],[6,.35],[7,2.24],[9,1.43],[10,.52]]) {
        const id=await page.evaluate(([seed,beat])=>{
          hwindi.start({day:1,seed});hwindi.frame(8);hwindi.frame(beat);
          return hwindi.game.haggle.persona;
        },[seed,beat]);
        await snap(id,{x:171,y:36,width:412,height:412});
        if(id==='gogo') await snap('offer');
        if(id==='vendor') {
          await page.evaluate(async()=>{
            const random=Math.random;
            try {Math.random=()=>.25;await hwindi.talk('Two dollars?');}
            finally {Math.random=random;}
            hwindi.frame(.47);
          });
          await snap('counter');
        }
      }
    }
  } finally {
    await page.close();
    await server.close();
  }
}
