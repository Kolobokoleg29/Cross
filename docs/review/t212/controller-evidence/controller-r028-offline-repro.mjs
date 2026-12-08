import { chromium } from 'playwright';
import crypto from 'node:crypto';
const origin=process.argv[2];
const output=process.argv[3];
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM_EXECUTABLE_PATH,args:['--no-sandbox']});
const context=await browser.newContext({viewport:{width:390,height:844},serviceWorkers:'allow'});
const page=await context.newPage();
const errors=[],failed=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('console',m=>{if(m.type()==='error')errors.push(m.text())});
page.on('requestfailed',r=>failed.push({url:r.url(),error:r.failure()?.errorText}));
await page.goto(origin,{waitUntil:'networkidle',timeout:60000});
await page.waitForFunction(()=>document.querySelector('canvas')?.width>0,null,{timeout:30000});
await page.waitForFunction(()=>navigator.serviceWorker.controller!==null,null,{timeout:30000});
await page.waitForFunction(async()=>{const eligible=performance.getEntriesByType('resource').map(({name})=>name).filter(name=>{try{const u=new URL(name);return u.origin===location.origin&&/\.(?:js|mjs|css|html|png|jpe?g|webp|svg|ico|ttf|woff2?|wav|ogg)$/iu.test(u.pathname)&&!u.pathname.endsWith('/sw.js')}catch{return false}});const keys=await (await caches.open('word-cross-web-shell-v1')).keys();const cached=new Set(keys.map(k=>k.url));return eligible.length>=8&&eligible.every(u=>cached.has(u));},null,{timeout:30000});
const cache=await page.evaluate(async()=>({keys:await caches.keys(),urls:(await (await caches.open('word-cross-web-shell-v1')).keys()).map(r=>r.url)}));
await context.setOffline(true);
await page.reload({waitUntil:'domcontentloaded',timeout:45000});
let canvas=false;
try{await page.waitForFunction(()=>document.querySelector('canvas')?.width>0,null,{timeout:15000});canvas=true;}catch{}
let visualStateChanged=null;
if(canvas){await page.waitForTimeout(2500);const before=crypto.createHash('sha256').update(await page.locator('canvas').screenshot()).digest('hex');const box=await page.locator('canvas').boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height*0.92);await page.waitForTimeout(1200);const after=crypto.createHash('sha256').update(await page.locator('canvas').screenshot()).digest('hex');visualStateChanged=before!==after;}
const result={result:canvas&&visualStateChanged?'PASS':'FAIL',origin,serve:'vite preview --mode web (Vite emits Vary: Origin)',onlineCanvas:true,cache,offlineCanvas:canvas,visualStateChanged,errors,failedRequests:failed};
console.log(JSON.stringify(result,null,2));
if(output){const fs=await import('node:fs/promises');await fs.writeFile(output,JSON.stringify(result,null,2)+'\n');}
await browser.close();
