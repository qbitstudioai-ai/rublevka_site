import {mkdir,readFile,writeFile} from "node:fs/promises";
import {join} from "node:path";
import {gzipSync} from "node:zlib";
const out=process.argv[2]??"review";
await mkdir(out,{recursive:true});
const load=async file=>(await readFile(file,"utf8")).trim().split("\n").map(line=>JSON.parse(line));
const base=(await load("perf-base.jsonl")).filter(row=>row.path!=="/blog/zagolovok-zapisi"&&row.path!=="/blog");
base.push(...await load("perf-base-blog.jsonl"),...await load("perf-base-note.jsonl"));
const candidate=await load("perf-candidate.jsonl");
const metricNames=["score","FCP","LCP","CLS","TBT","SI","TTFB","bytes","count","js","images"];
const basePaths=[...new Set(base.map(r=>r.path))];
const sum=(values)=>values.reduce((a,b)=>a+b,0);
const sorted=(values)=>values.filter(Number.isFinite).sort((a,b)=>a-b);
function stats(values){
 const list=sorted(values);
 if(!list.length)return {median:null,min:null,max:null};
 const middle=Math.floor(list.length/2);
 return {median:list.length%2?list[middle]:(list[middle-1]+list[middle])/2,min:list[0],max:list.at(-1)};
}
function reduce(rows){
 const metrics=Object.fromEntries(metricNames.map(name=>[name,stats(rows.map(row=>row[name]))]));
 const phases=["timeToFirstByte","resourceLoadDelay","resourceLoadDuration","elementRenderDelay"];
 const lcp=rows.map(r=>r.insights["lcp-breakdown-insight"]?.items?.[1]?.selector).filter(Boolean);
 const phase=Object.fromEntries(phases.map(p=>[p,stats(rows.map(row=>row.insights["lcp-breakdown-insight"]?.items?.[0]?.items?.find(i=>i.subpart===p)?.duration))]));
 const longTasks=stats(rows.map(row=>row.insights["long-tasks"]?.items?.length??0));
 const failed=[...new Set(rows.flatMap(row=>row.requests.filter(r=>r.statusCode>=400).map(r=>r.statusCode+" "+r.url)))];
 return {n:rows.length,metrics,lcp:[...new Set(lcp)],phase,longTasks,failed};
}
const matrix=[];
for(const profile of ["mobile","desktop"]) for(const path of basePaths) for(const repeat of [false,true]){
 const matches=row=>row.profile===profile&&row.path===path&&row.repeat===repeat;
 const before=reduce(base.filter(matches));
 const after=reduce(candidate.filter(matches));
 const delta=Object.fromEntries(metricNames.map(name=>{
  const a=before.metrics[name].median,b=after.metrics[name].median;
  const absolute=a===null||b===null?null:b-a;
  return [name,{absolute,percent:absolute===null||!a?null:100*absolute/a}];
 }));
 matrix.push({profile,path,repeat,before,after,delta});
}
const csv=["profile,route,cache,metric,baseline_n,baseline_median,baseline_min,baseline_max,candidate_n,candidate_median,candidate_min,candidate_max,delta,delta_percent"];
for(const r of matrix) for(const key of metricNames){
 const a=r.before.metrics[key],b=r.after.metrics[key],d=r.delta[key];
 csv.push([r.profile,r.path,r.repeat?"repeat":"cold",key,r.before.n,a.median,a.min,a.max,r.after.n,b.median,b.min,b.max,d.absolute,d.percent].join(","));
}
await writeFile(join(out,"performance.csv"),csv.join("\n")+"\n");
await writeFile(join(out,"performance.json"),JSON.stringify(matrix,null,2));
for(const [name,rows] of Object.entries({baseline:base,candidate})){
 await writeFile(join(out,name+".jsonl.gz"),gzipSync(rows.map(row=>JSON.stringify(row)).join("\n")+"\n"));
}
const md=[];
const fmt=(x,div=1,precision=0)=>x==null?"—":(x/div).toFixed(precision).replace(".",",");
const pair=(r,k,div=1,precision=0)=>[r.before,r.after].map(x=>fmt(x.metrics[k].median,div,precision)).join(" → ");
const pct=x=>x==null?"—":fmt(x,1,1)+"%";
for(const repeat of [false,true]) for(const profile of ["mobile","desktop"]){
 md.push("## "+(repeat?"Повторная загрузка":"Холодная загрузка")+" · "+profile,"",
  "| Маршрут | Performance | FCP, с | LCP, с | CLS | TBT, мс | Speed Index, с | TTFB, мс | Трафик, КБ | Запросы | JS, КБ | Изображения, КБ | Δ LCP | Δ трафика |",
  "| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |");
 for(const r of matrix.filter(r=>r.profile===profile&&r.repeat===repeat)){
  md.push("| "+[
   "\`"+r.path+"\`",pair(r,"score"),pair(r,"FCP",1000,2),pair(r,"LCP",1000,2),pair(r,"CLS",1,3),pair(r,"TBT"),pair(r,"SI",1000,2),pair(r,"TTFB"),
   pair(r,"bytes",1000,1),pair(r,"count"),pair(r,"js",1000,1),pair(r,"images",1000,1),pct(r.delta.LCP.percent),pct(r.delta.bytes.percent)
  ].join(" | ")+" |");
 }
 md.push("");
}
md.push("## LCP и длительные задачи","",
"Фазы относятся к диагностической трассе Lighthouse. Их сумма может отличаться от моделируемого LCP в таблице. Число длительных задач взято из аудита Long tasks.",
"",
"| Профиль | Маршрут | LCP-элемент до → после | TTFB / начало / передача / отрисовка, мс | Длительные задачи |",
"| --- | --- | --- | --- | ---: |");
for(const r of matrix.filter(r=>!r.repeat)){
 const phase=x=>Object.values(x.phase).map(p=>fmt(p.median)).join(" / ");
 const lcp=x=>x.lcp.map(node=>"\`"+node+"\`").join(", ")||"—";
 md.push("| "+[r.profile,"\`"+r.path+"\`",lcp(r.before)+" → "+lcp(r.after),phase(r.before)+" → "+phase(r.after),fmt(r.before.longTasks.median)+" → "+fmt(r.after.longTasks.median)].join(" | ")+" |");
}
const counts={base:base.length,candidate:candidate.length,coldBase:base.filter(r=>!r.repeat).length,coldCandidate:candidate.filter(r=>!r.repeat).length};
const warnings=matrix.filter(r=>!r.repeat&&(r.before.n!==5||r.after.n!==5||r.before.failed.length||r.after.failed.length));
const toplines={counts,warnings:warnings.map(row=>({profile:row.profile,path:row.path,before:row.before.n,after:row.after.n,errors:[...row.before.failed,...row.after.failed]}))};
const total=(list,metric)=>sum(list.map(r=>r.metrics[metric].median??0));
for(const profile of ["mobile","desktop"]){
 const selected=matrix.filter(r=>r.profile===profile&&!r.repeat);
 toplines[profile]={beforeBytes:total(selected.map(r=>r.before),"bytes"),afterBytes:total(selected.map(r=>r.after),"bytes")};
}
console.log(JSON.stringify(toplines));
await writeFile(join(out,"matrix.md"),"## Производительность SEO-01.7\n\nВ строке указаны медианы до и после. CSV и JSON содержат минимумы, максимумы, абсолютные и процентные изменения по всем метрикам. Время в CSV хранится в миллисекундах, трафик в байтах. Сжатые JSONL содержат трассировочные сводки и список запросов каждого замера.\n\n"+md.join("\n")+"\n");
