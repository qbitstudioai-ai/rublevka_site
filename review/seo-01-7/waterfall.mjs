import {readFile,writeFile} from "node:fs/promises";
import {gunzipSync} from "node:zlib";
import {join} from "node:path";
const out=process.argv[2]??"review";
const parse=async name=>gunzipSync(await readFile(join(out,name+".jsonl.gz"))).toString().trim().split("\n").map(line=>JSON.parse(line));
const rows={base:await parse("baseline"),candidate:await parse("candidate")};
const paths=[...new Set(rows.base.map(r=>r.path))];
const top=[];
function resourceName(row){
 const url=new URL(row.url);
 const photo=url.searchParams.get("url");
 return photo?photo+" (w="+url.searchParams.get("w")+")":url.pathname;
}
for(const profile of ["mobile","desktop"]) for(const route of paths) for(const [kind,runs] of Object.entries(rows)){
 const samples=runs.filter(r=>!r.repeat&&r.profile===profile&&r.path===route).sort((a,b)=>a.LCP-b.LCP);
 if(!samples.length)continue;
 const row=samples[Math.floor(samples.length/2)];
 const phase=row.insights["lcp-breakdown-insight"]?.items?.[0]?.items??[];
 const start=(phase[0]?.duration??0)+(phase[1]?.duration??0);
 const transfer=phase[2]?.duration??0;
 const end=start+transfer;
 const match=(r)=>Math.abs(r.rendererStartTime-start)+Math.abs(r.networkEndTime-end);
 const closest=row.requests.filter(q=>q.resourceType==="Image").sort((a,b)=>match(a)-match(b))[0];
 const lcpResource=transfer>0&&closest&&match(closest)<12?resourceName(closest):null;
 const peers=row.requests.filter(q=>q!==closest&&q.transferSize>0&&q.resourceType!=="Document"&&q.rendererStartTime<=(transfer?end:phase.reduce((a,b)=>a+b.duration,0))&&q.networkEndTime>=start).sort((a,b)=>b.transferSize-a.transferSize).slice(0,4)
  .map(q=>({asset:resourceName(q),bytes:q.transferSize,type:q.resourceType,start:q.rendererStartTime,end:q.networkEndTime,priority:q.priority}));
 top.push({profile,route,kind,lcpResource,discovered:row.insights["lcp-discovery-insight"]?.items?.[0]?.items,concurrent:peers});
}
await writeFile(join(out,"waterfall.json"),JSON.stringify(top,null,2));
const table=["# Ресурсы на пути отрисовки","",
 "Образец для каждого профиля и выпуска — холодный прогон с медианным LCP. Ресурс LCP сопоставлен с фазами трассы по началу и концу загрузки. У текстовых элементов ресурса может не быть. Конкурирующие запросы пересекают окно загрузки LCP-ресурса. В таблицу вошли четыре крупнейших запроса в таком окне. При нулевой длительности загрузки окно расширено до отрисовки LCP.",
 "",
 "| Профиль | Маршрут | Версия | Ресурс LCP | Запросы в том же окне, КБ |",
 "| --- | --- | --- | --- | --- |"];
for(const row of top){
 const peers=row.concurrent.map(p=>"\`"+p.asset+"\` "+(p.bytes/1000).toFixed(1).replace(".",",")).join("<br>");
 table.push("| "+[row.profile,"\`"+row.route+"\`",row.kind==="base"?"Исходная":"Кандидат",row.lcpResource?"\`"+row.lcpResource+"\`":"—",peers||"—"].join(" | ")+" |");
}
await writeFile(join(out,"waterfall.md"),table.join("\n")+"\n");
