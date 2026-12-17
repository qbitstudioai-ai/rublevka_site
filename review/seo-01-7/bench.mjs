import lighthouse,{desktopConfig} from "lighthouse";
import {launch} from "chrome-launcher";
import {appendFile,readFile} from "node:fs/promises";
const [name,port,count="5",profileOnly,first]=process.argv.slice(2);
const url="http://127.0.0.1:"+port;
const routes=["/","/karta","/prozhivanie/cottage","/galereya","/meropriyatiya","/meropriyatiya/event/novogodnyaya-noch","/prozhivanie","/banketnye-zaly","/banya","/partnery","/blog","/blog/zagolovok-zapisi"];
const targets=process.env.PERF_PATH?routes.filter(route=>route===process.env.PERF_PATH):first?routes.slice(0,Number(first)):routes;
const output=new URL("./perf-"+name+".jsonl",import.meta.url);
const existing=await readFile(output,"utf8").catch(()=> "");
const recordings=existing.trim().split("\n").filter(Boolean).map(JSON.parse);
const profiles=profileOnly?[profileOnly]:["mobile","desktop"];
for(const profile of profiles) for(const path of targets){
 for(let trial=0;trial<Number(count);trial++){
  if(recordings.some(row=>row.profile===profile&&row.path===path&&row.trial===trial))continue;
  const chrome=await launch({chromePath:process.env.CHROME_PATH??"C:/Program Files/Google/Chrome/Application/chrome.exe",chromeFlags:["--headless=new","--disable-extensions","--no-first-run"]});
  try{
   for(const repeat of trial===0?[false,true]:[false]){
    const flags={port:chrome.port,onlyCategories:["performance"],logLevel:"error",disableStorageReset:repeat,blockedUrlPatterns:["https://*","http://127.0.0.1:39788/*"]};
    const start=await lighthouse(url+path,flags,profile==="desktop"?desktopConfig:undefined);
    const {lhr}=start;
    if(lhr.runtimeError)throw Error(JSON.stringify(lhr.runtimeError));
    const a=lhr.audits, requests=a["network-requests"].details.items;
    const metric=id=>a[id]?.numericValue??null;
    const bytes=type=>requests.filter(r=>r.resourceType===type).reduce((sum,r)=>sum+(r.transferSize??0),0);
    const insights=Object.fromEntries(["lcp-discovery-insight","lcp-breakdown-insight","network-dependency-tree-insight","mainthread-work-breakdown","long-tasks"].map(id=>[id,a[id]?.details]));
    const row={profile,path,trial,repeat,score:lhr.categories.performance.score*100,FCP:metric("first-contentful-paint"),LCP:metric("largest-contentful-paint"),CLS:metric("cumulative-layout-shift"),TBT:metric("total-blocking-time"),SI:metric("speed-index"),TTFB:metric("server-response-time"),bytes:metric("total-byte-weight"),count:requests.length,js:bytes("Script"),images:bytes("Image"),version:lhr.lighthouseVersion,agent:lhr.userAgent,settings:lhr.configSettings,insights,requests};
    await appendFile(output,JSON.stringify(row)+"\n");
    console.log(profile,path,trial,repeat?"warm":"cold",Math.round(row.LCP),row.score,row.bytes);
   }
  }finally{await chrome.kill();}
 }
}
