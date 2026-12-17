import {mkdir,readFile,writeFile,copyFile} from "node:fs/promises";
import {join} from "node:path";
const out=process.argv[2]??"review";
const raw=process.argv[3]??"review";
const framesDir=join(out,"frames");
await mkdir(framesDir,{recursive:true});
const load=async file=>JSON.parse(await readFile(join(raw,file),"utf8"));
const [winter,other,extra]=await Promise.all([load("winter.json"),load("other.json"),load("extra.json")]);
const all=[...winter.visual,...other.visual];
if(all.length!==180||winter.errors.length||other.errors.length)throw Error(JSON.stringify({pairs:all.length,errors:[...winter.errors,...other.errors]}));
const artifactNames=new Set([...all.flatMap(row=>[...row.names,...(row.diffName?[row.diffName]:[])]),...extra.frames]);
await Promise.all([...artifactNames].map(name=>copyFile(join(raw,name),join(framesDir,name))));
const impact=all.filter(r=>r.noticeable>0).sort((a,b)=>b.noticeable/b.pixels-a.noticeable/a.pixels);
const visualMd=[
 "# Сравнение оформления",
 "",
 "Файлы WebP сохранены без потерь из скриншотов Chromium. В столбце «Разница» — доля пикселей, у которых хотя бы один цветовой канал отличается больше чем на 20 единиц из 255. Карта разницы усиливает отклонение в 5 раз. Разрешение, масштаб браузера и фон согласованы в каждой паре.",
 "",
 "Сравнены закрытая обложка, начало открытия, все пять разворотов, оглавление и перелистывание. Для карты сняты обзор, приближение с панорамированием и открытая карточка. Для галереи сняты сетка и два снимка в просмотре.",
 "",
 "Крупные отличия в кадрах перелистывания появляются, когда исходная сборка ещё показывает рамку без иллюстрации, а кандидат уже отрисовал заранее декодированное фото. После завершения перелистывания фото и геометрия совпадают в пределах растровой разницы. Мобильная обложка, подложка и миниатюры отличаются деталями ресемплинга и сжатия. Для зимней фотографии галереи на 390 px совпадают SHA-256 исходника, размеры, координаты, crop и результат контрольной отрисовки Canvas. Скриншот страницы отражает также различия растеризации Chromium. При увеличении карты и при открытии галереи кандидат использует исходные файлы. [Проверка исходника зимней фотографии](gallery-hero-proof.json)",
 "",
 "| Сезон и ширина | Кадр | Исходная | Кандидат | Разница |",
 "| --- | --- | --- | --- | ---: |",
];
const captions={cover:"Обложка",opening:"Открытие",spread:"Первый разворот",contents:"Оглавление",turn:"Перелистывание",second:"Второй разворот",third:"Третий разворот",fourth:"Четвёртый разворот",fifth:"Пятый разворот",map:"Карта",zoom:"Приближение",card:"Карточка",gallery:"Галерея",viewer:"Просмотр", "viewer-next":"Следующее фото"};
const link=(text,name)=>"["+text+"](frames/"+name+")";
for(const row of all){
 const pct=(100*row.noticeable/row.pixels).toFixed(2).replace(".",",")+" %";
 visualMd.push("| "+[row.prefix,captions[row.state]??row.state,link("До",row.names[0]),link("После",row.names[1]),row.diffName?link(pct,row.diffName):pct].join(" | ")+" |");
}
visualMd.push("","## Афиша и медленная сеть","",
 "| Ширина | Вертикальная афиша | Полноразмерная афиша |","| --- | --- | --- |");
for(const width of [1440,390,320])visualMd.push("| "+width+" px | "+link("До","winter-"+width+"-base-poster.webp")+" · "+link("После","winter-"+width+"-candidate-poster.webp")+" | "+link("До","winter-"+width+"-base-poster-full.webp")+" · "+link("После","winter-"+width+"-candidate-poster-full.webp")+" |");
visualMd.push("","Кадры через 300 мс после первого действия при задержке фактуры на 1,5 с. "+link("Исходная сборка","winter-390-base-slow-open.webp")+" · "+link("Кандидат","winter-390-candidate-slow-open.webp"),"");
if(extra.frames.includes("winter-390-candidate-miniapp.webp"))visualMd.push(link("Карточка события в Mini App с заглушкой Telegram WebApp","winter-390-candidate-miniapp.webp"),"");
await writeFile(join(out,"visual.md"),visualMd.join("\n")+"\n");
await writeFile(join(out,"visual.json"),JSON.stringify({visual:all,interactions:[...winter.interactions,...other.interactions,...extra.checks]},null,2));
console.log(JSON.stringify({pairs:all.length,identical:all.filter(r=>r.changed===0).length,pctMax:impact.slice(0,8).map(r=>[r.prefix,r.state,100*r.noticeable/r.pixels])}));
