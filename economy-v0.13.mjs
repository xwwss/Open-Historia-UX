// UX V0.13: bounded adaptive timeline transport and local numeric usage ledger.
// AGPL-3.0-or-later. No provider credentials or prompts are stored by this ledger.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
const root=path.resolve(process.argv[2]||".");
function edit(file,replacements){
 const p=path.join(root,file);let s=fs.readFileSync(p,"utf8");
 for(const [a,b] of replacements){assert.equal(s.split(a).length,2,"Expected one match: "+file+" "+a.slice(0,100));s=s.replace(a,b)}
 fs.writeFileSync(p,s);
}
const helperPath=path.join(root,"src/Game/AI/uxEconomy.js");
fs.writeFileSync(helperPath,[
 'const PROFILE_KEY="ux_jump_transport_v1";',
 'const USAGE_KEY="ux_ai_usage_v1";',
 'const count=v=>typeof v==="number"&&Number.isFinite(v)&&v>=0?Math.round(v):null;',
 'const read=(key,fallback)=>{try{return JSON.parse(localStorage.getItem(key)||"null")??fallback}catch{return fallback}};',
 'const write=(key,value)=>{try{localStorage.setItem(key,JSON.stringify(value))}catch{}};',
 'export function profileKey(entry){',
 ' const input=JSON.stringify([entry?.id??"",entry?.provider??"",entry?.model??""]);',
 ' let hash=2166136261;for(let i=0;i<input.length;i++)hash=Math.imul(hash^input.charCodeAt(i),16777619);return String(hash>>>0);',
 '}',
 'export function normalizeProfile(value){',
 ' return {days:Math.min(30,Math.max(2,Number.isInteger(value?.days)?value.days:6)),good:Math.min(2,Math.max(0,Number.isInteger(value?.good)?value.good:0))};',
 '}',
 'export function readProfile(key){return normalizeProfile(read(PROFILE_KEY,{})?.[key])}',
 'export function nextProfile(value,{ok=false,transportFailure=false,span=0,ms=0}={}){',
 ' const p=normalizeProfile(value);',
 ' if(transportFailure)return {days:Math.max(2,Math.floor(p.days/2)),good:0};',
 ' if(!ok||span<p.days||!Number.isFinite(ms)||ms<=0||ms>90000)return p;',
 ' if(p.good<2)return {...p,good:p.good+1};',
 ' return {days:Math.min(30,Math.max(p.days+1,Math.ceil(p.days*1.5))),good:0};',
 '}',
 'export function recordProfile(key,outcome){',
 ' const stored=read(PROFILE_KEY,{});const profiles=stored&&typeof stored==="object"&&!Array.isArray(stored)?stored:{};',
 ' const next=nextProfile(profiles[key],outcome);delete profiles[key];profiles[key]=next;',
 ' write(PROFILE_KEY,Object.fromEntries(Object.entries(profiles).slice(-24)));return next;',
 '}',
 'export function adaptiveSegments(days,maxDays=6){',
 ' const total=Math.max(0,Math.round(Number(days)||0));const cap=normalizeProfile({days:maxDays}).days;',
 ' if(!Number.isSafeInteger(total))throw new RangeError("Invalid timeline duration");',
 ' if(total<=cap)return [total];const n=Math.ceil(total/cap);',
 ' if(n>64)throw new RangeError("当前短分段模式最多64段，请缩短推进时长或关闭分段。");',
 ' const base=Math.floor(total/n),remainder=total%n;return Array.from({length:n},(_,i)=>base+(i<remainder?1:0));',
 '}',
 'export function isJumpTransportFailure(error){',
 ' const code=error?.providerFailure?.kind;',
 ' if(["unusable","spent","rateLimited","tooBig"].includes(code)||error?.name==="AbortError")return false;',
 ' return /network\\s*error|failed to fetch|fetch failed|network request|connection (?:reset|closed)|timed?\\s*out|timeout|网络请求中断|请求超时/i.test(String(error?.message??""));',
 '}',
 'const empty=day=>({day,calls:0,failed:0,reports:0,ms:0,fields:{},tasks:{}});',
 'const fields=["promptTokens","outputTokens","totalTokens","cachedTokens","thinkingTokens"];',
 'export function addUsage(previous,{day,task,usage,ok,ms}={}){',
 ' const p=previous?.day===day?previous:empty(day);const next={...p,calls:p.calls+1,failed:p.failed+(ok?0:1),reports:p.reports+(usage?1:0),ms:p.ms+(count(ms)??0),fields:{...p.fields},tasks:{...p.tasks}};',
 ' const name=String(task||"other").slice(0,64);const k=Object.hasOwn(next.tasks,name)||Object.keys(next.tasks).length<40?name:"other";',
 ' const old=Object.hasOwn(next.tasks,k)?next.tasks[k]:{calls:0,reports:0,fields:{}};',
 ' const row={calls:old.calls+1,reports:old.reports+(usage?1:0),fields:{...old.fields}};',
 ' for(const f of fields){const n=count(usage?.[f]);if(n!==null){next.fields[f]=(next.fields[f]??0)+n;row.fields[f]=(row.fields[f]??0)+n;}}',
 ' Object.defineProperty(next.tasks,k,{value:row,enumerable:true,writable:true,configurable:true});return next;',
 '}',
 'const today=()=>new Date().toISOString().slice(0,10);',
 'export function readUsage(){const day=today(),value=read(USAGE_KEY,null);return value?.day===day&&typeof value.calls==="number"&&value.fields&&value.tasks?value:empty(day)}',
 'export function recordUsage({task,usage,ok,ms}){',
 ' try{const next=addUsage(readUsage(),{day:today(),task,usage,ok,ms});write(USAGE_KEY,next);if(typeof window!=="undefined")window.dispatchEvent(new Event("ux:usage-updated"))}catch{}',
 '}',
].join("\n")+"\n");
const e=await import(pathToFileURL(helperPath).href);
assert.deepEqual(e.adaptiveSegments(7,6),[4,3]);
assert.deepEqual(e.adaptiveSegments(30,10),[10,10,10]);
assert.deepEqual(e.adaptiveSegments(30,30),[30]);
assert.deepEqual(e.nextProfile({days:6,good:2},{ok:true,span:6,ms:50000}),{days:9,good:0});
assert.deepEqual(e.nextProfile({days:12,good:2},{transportFailure:true}),{days:6,good:0});
assert.deepEqual(e.nextProfile({days:6,good:2},{ok:true,span:2,ms:10000}),{days:6,good:2});
assert.equal(e.isJumpTransportFailure(new Error("AI task failed: network error")),true);
assert.equal(e.isJumpTransportFailure({message:"network error",providerFailure:{kind:"spent"}}),false);
for(const cap of [2,6,9,15,30])for(let n=1;n<=64*cap;n++){
 const p=e.adaptiveSegments(n,cap);assert.equal(p.reduce((a,b)=>a+b,0),n);assert.ok(p.every(d=>d>0&&d<=cap));
}
const u=e.addUsage(null,{day:"x",task:"jumpForward",usage:{promptTokens:10,outputTokens:5,totalTokens:15},ok:true,ms:8});
const v=e.addUsage(u,{day:"x",task:"jumpForward",usage:null,ok:false,ms:2});
assert.equal(v.calls,2);assert.equal(v.reports,1);assert.equal(v.fields.totalTokens,15);assert.equal(v.failed,1);assert.equal(v.ms,10);assert.equal(v.tasks.jumpForward.calls,2);
assert.equal(e.addUsage(v,{day:"y",task:"chat",usage:null,ok:true,ms:0}).fields.totalTokens,undefined);
edit("src/Game/AI/usageStats.js",[
 ['const asCount = (value) => {\n    const count = Number(value);','const asCount = (value) => {\n    if(value===null||value===undefined||value==="")return null;\n    const count = Number(value);'],
 ['        cachedTokens: firstCount(usage.prompt_tokens_details?.cached_tokens),','        cachedTokens: firstCount(usage.prompt_tokens_details?.cached_tokens),\n        thinkingTokens: firstCount(usage.completion_tokens_details?.reasoning_tokens,usage.reasoning_tokens),']
]);
edit("src/Game/AI/main.jsx",[
 ['import { createFirstByteTimer, normalizeUsage, sumUsage } from "./usageStats.js";','import { createFirstByteTimer, normalizeUsage, sumUsage } from "./usageStats.js";\nimport {recordUsage as uxRecordUsage} from "./uxEconomy.js";'],
 ['        attachCallMetrics(record, { usage, firstByteMs: timer.firstByteMs });\n        finishAiRecord(record, {\n            ok: true,','        uxRecordUsage({task:debugMeta?.taskKey??providerOpts.taskKey??label,usage,ok:true,ms:Date.now()-startedAt});\n        attachCallMetrics(record, { usage, firstByteMs: timer.firstByteMs });\n        finishAiRecord(record, {\n            ok: true,'],
 ['        attachCallMetrics(record, { usage, firstByteMs: timer.firstByteMs });\n        finishAiRecord(record, { ok: false, error: cancelled','        uxRecordUsage({task:debugMeta?.taskKey??providerOpts.taskKey??label,usage,ok:false,ms:Date.now()-startedAt});\n        attachCallMetrics(record, { usage, firstByteMs: timer.firstByteMs });\n        finishAiRecord(record, { ok: false, error: cancelled']
]);
edit("src/Game/AI/gameplay.js",[
 ['import {obviousLocalSpeaker} from "./uxLocalSpeaker.js";','import {obviousLocalSpeaker} from "./uxLocalSpeaker.js";\nimport {adaptiveSegments,profileKey,readProfile,recordProfile,isJumpTransportFailure} from "./uxEconomy.js";'],
 ['import { isFallbackListConfigured } from "./providerConfig.js";','import { isFallbackListConfigured, getResolvedFallbackList, getTaskPick } from "./providerConfig.js";'],
 ['  const segmentDays = (getMapSettingDefaultOn(MAP_SETTING_KEYS.chunkLongJumps)\n    && mode !== "auto")\n    ? planUxJumpSegments(dateStep)\n    : [dateStep];','  const uxEntries=getResolvedFallbackList();\n  const uxEntry=uxEntries.find(e=>e.id===getTaskPick("jumpForward"))??uxEntries[0];\n  const uxProfileKey=profileKey(uxEntry);\n  const uxAdaptive=getMapSettingDefaultOn(MAP_SETTING_KEYS.chunkLongJumps)&&mode!=="auto";\n  const uxProfile=readProfile(uxProfileKey);\n  const segmentDays=uxAdaptive?adaptiveSegments(dateStep,uxProfile.days):[dateStep];'],
 ['  const jumpContext = {\n    baseColors,','  const jumpContext = {\n    uxProfileKey,uxAdaptive,\n    baseColors,'],
 ['  await runJumpSegments({ context: jumpContext, onEvents, onProgress, signal, state: jumpState });\n  return await finishTimelineJump({ context: jumpContext, signal, state: jumpState });','  const uxStarted=Date.now();\n  try{\n    await runJumpSegments({ context: jumpContext, onEvents, onProgress, signal, state: jumpState });\n  }catch(error){\n    if(uxAdaptive&&isJumpTransportFailure(error?.cause??error))recordProfile(uxProfileKey,{transportFailure:true});\n    throw error;\n  }\n  const uxElapsed=Date.now()-uxStarted;\n  const applied=await finishTimelineJump({ context: jumpContext, signal, state: jumpState });\n  if(uxAdaptive)recordProfile(uxProfileKey,{ok:true,span:Math.max(...segmentDays),ms:uxElapsed/segmentDays.length});\n  return applied;']
]);
edit("src/Game/AI/promptDedupe.js",[
 ['export const collapseRepeatedWorldContext = (prompt, variables) => collapseRepeatedBlock(\n    collapseRepeatedBlock(prompt, variables?.worldBeforeRoundOne, BRIEFING_POINTER),\n    variables?.simulationRules,\n    SIMULATION_RULES_POINTER,\n);','export const collapseRepeatedWorldContext = (prompt, variables) => {\n    let text=collapseRepeatedBlock(collapseRepeatedBlock(prompt,variables?.worldBeforeRoundOne,BRIEFING_POINTER),variables?.simulationRules,SIMULATION_RULES_POINTER);\n    for(const key of ["recentEventsLong","diplomaticContinuity","canonicalDiplomaticContext","projectsSummary","worldInitiativeContext"]){\n      text=collapseRepeatedBlock(text,variables?.[key],"(Identical context already included above.)");\n    }\n    return text;\n};']
]);
edit("src/Game/GameUI/settings.jsx",[
 ['const RequestBudgetSection = () => {','function UXUsageSummary(){\n  const [usage,setUsage]=useState(()=>readUXUsage());\n  useEffect(()=>{const refresh=()=>setUsage(readUXUsage());window.addEventListener("ux:usage-updated",refresh);return()=>window.removeEventListener("ux:usage-updated",refresh)},[]);\n  const zh=getStoredLanguage()==="zh";const f=usage.fields;const fmt=v=>typeof v==="number"?v.toLocaleString():(zh?"未报告":"Not reported");\n  return <div data-no-translate style={{...helperStyle,padding:8,border:"1px solid rgba(255,255,255,.16)",borderRadius:6,marginBottom:10}}><strong>{zh?"今日实际报告 Token（UTC）":"Today: reported tokens (UTC)"}</strong><div>{zh?"输入":"Input"} {fmt(f.promptTokens)} · {zh?"输出":"Output"} {fmt(f.outputTokens)} · {zh?"总量":"Total"} {fmt(f.totalTokens)}</div><div>{zh?"缓存命中":"Cached"} {fmt(f.cachedTokens)} · {zh?"推理":"Reasoning"} {fmt(f.thinkingTokens)}</div><div>{zh?"报告覆盖":"Reported calls"} {usage.reports}/{usage.calls} · {zh?"失败":"Failed"} {usage.failed}</div>{Object.entries(usage.tasks).sort((a,b)=>(b[1].fields.totalTokens??0)-(a[1].fields.totalTokens??0)).slice(0,6).map(([name,row])=><div key={name}>{name}: {fmt(row.fields.totalTokens)} Token · {row.calls} {zh?"次任务":"calls"}</div>)}<div>{zh?"仅统计模型已返回的用量；流式、失败或未报告的请求可能缺失。不是账单。":"Provider-reported usage only; not a billing statement."}</div></div>;\n}\n\nconst RequestBudgetSection = () => {'],
 ['import { formatResetTime } from "../AI/fallbackRunner.js";','import { formatResetTime } from "../AI/fallbackRunner.js";\nimport { readUsage as readUXUsage } from "../AI/uxEconomy.js";'],
 ['        description="A free key allows a few hundred requests a day. These settings decide how many the game spends, and on what."\n        >','        description="A free key allows a few hundred requests a day. These settings decide how many the game spends, and on what."\n        >\n            <UXUsageSummary />'],
 ['默认开启：固定日期推进每段最多6天，失败时可重试该段，整轮成功才保存。30天至少5次主请求，90天至少15次。短分段降低单次超时风险，但可能增加总Token；关闭后使用单次请求。自动推进仍使用原版机制。一次最多384天，超出请缩短时间或关闭分段。','默认开启：初始每段最多6天，稳定成功后逐步增加至30天，网络失败后缩短至最少2天；失败可重试对应分段。最多64段，关闭后使用单次请求。自动推进仍使用原版机制。'],
 ['On by default: fixed-date jumps use segments of at most 6 days, committed together only after success. 30 days needs at least 5 main requests; 90 days at least 15. More calls may increase total tokens. Disable for one request. Auto jumps unchanged. Short segments are limited to 384 days per jump.','On by default: starts at 6 days per segment, grows to at most 30 on repeated timely success, shrinks after network failures (minimum 2). At most 64 segments; disable for one request. Auto jumps unchanged.']
]);
console.log("Adaptive duration, reported usage, exact duplicate context and no-data checks passed.");
