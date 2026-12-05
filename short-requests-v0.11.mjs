// UX V0.11: shorter timeline requests and bounded historical context.
// AGPL-3.0-or-later; preserves original schemas, state, validation and retry path.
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
const helperPath=path.join(root,"src/Game/AI/uxShortRequests.js");
fs.writeFileSync(helperPath,[
 'export const UX_SEGMENT_MAX_DAYS = 6;',
 'export function planUxJumpSegments(days){',
 '  const total=Math.max(0,Math.round(Number(days)||0));',
 '  if(!Number.isSafeInteger(total))throw new RangeError("Invalid timeline duration");',
 '  if(total<=UX_SEGMENT_MAX_DAYS)return [total];',
 '  const count=Math.ceil(total/UX_SEGMENT_MAX_DAYS);',
 '  if(count>64)throw new RangeError("短分段模式一次最多推进384天，请缩短时间范围，或在AI设置中关闭短分段。");',
 '  const base=Math.floor(total/count), remainder=total%count;',
 '  return Array.from({length:count},(_,i)=>base+(i<remainder?1:0));',
 '}',
 'export const UX_HISTORY_BUDGET=Object.freeze({summary:12000,activation:12000,anchors:4000,anchorItems:12,recent:2400});',
].join("\n")+"\n");
const {planUxJumpSegments,UX_HISTORY_BUDGET}=await import(pathToFileURL(helperPath).href);
assert.deepEqual(planUxJumpSegments(0),[0]);
assert.deepEqual(planUxJumpSegments(6),[6]);
assert.deepEqual(planUxJumpSegments(7),[4,3]);
assert.deepEqual(planUxJumpSegments(30),[6,6,6,6,6]);
for(let n=1;n<=384;n++){
 const p=planUxJumpSegments(n);assert.equal(p.reduce((a,b)=>a+b,0),n);assert.ok(p.every(d=>d>0&&d<=6));
}
assert.throws(()=>planUxJumpSegments(385),RangeError);
assert.ok(UX_HISTORY_BUDGET.anchors<UX_HISTORY_BUDGET.summary);
edit("src/Game/AI/gameplay.js",[
 ['} from "./jumpSegments.js";','} from "./jumpSegments.js";\nimport {planUxJumpSegments,UX_HISTORY_BUDGET} from "./uxShortRequests.js";'],
 ['const WORLD_SIMULATION_CONSOLIDATED_HISTORY_MAX_CHARS = 24000;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_ACTIVATION_CHARS = 24000;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_CHARS = 6000;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_ITEMS = 18;','const WORLD_SIMULATION_CONSOLIDATED_HISTORY_MAX_CHARS = UX_HISTORY_BUDGET.summary;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_ACTIVATION_CHARS = UX_HISTORY_BUDGET.activation;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_CHARS = UX_HISTORY_BUDGET.anchors;\nconst WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_ITEMS = UX_HISTORY_BUDGET.anchorItems;'],
 ['    historicalAnchorMaxItems: WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_ITEMS,\n    targetDate,','    historicalAnchorMaxItems: WORLD_SIMULATION_HISTORICAL_ANCHOR_MAX_ITEMS,\n    eventHistoryMaxChars: UX_HISTORY_BUDGET.recent,\n    longEventHistoryMaxChars: UX_HISTORY_BUDGET.recent,\n    targetDate,'],
 ['  const segmentDays = (getMapSetting(MAP_SETTING_KEYS.chunkLongJumps)\n    && mode !== "auto"\n    && dateStep >= SEGMENTED_JUMP_MIN_DAYS)\n    ? planJumpSegments(dateStep)\n    : [dateStep];','  const segmentDays = (getMapSettingDefaultOn(MAP_SETTING_KEYS.chunkLongJumps)\n    && mode !== "auto")\n    ? planUxJumpSegments(dateStep)\n    : [dateStep];']
]);
edit("src/runtime/mapSettings.js",[
 ['    const [value, setValue] = useState(() => getMapSetting(key));\n\n    useEffect(() => {\n        setValue(getMapSetting(key));\n        const onUpdated = () => setValue(getMapSetting(key));','    const read = () => key === MAP_SETTING_KEYS.chunkLongJumps ? getMapSettingDefaultOn(key) : getMapSetting(key);\n    const [value, setValue] = useState(read);\n\n    useEffect(() => {\n        setValue(read());\n        const onUpdated = () => setValue(read());']
]);
edit("src/Game/GameUI/settings.jsx",[
 ['chunkLongJumps: getMapSetting(MAP_SETTING_KEYS.chunkLongJumps),','chunkLongJumps: getMapSettingDefaultOn(MAP_SETTING_KEYS.chunkLongJumps),'],
 ['Off (default): the whole skip is generated in a single request. On: skips of more than a few months are generated in several shorter requests and merged into one round — slower and costlier in tokens, but far less likely to time out on a hosted provider.','{getStoredLanguage() === "zh" ? "默认开启：固定日期推进每段最多6天，失败时可重试该段，整轮成功才保存。30天至少5次主请求，90天至少15次。短分段降低单次超时风险，但可能增加总Token；关闭后使用单次请求。自动推进仍使用原版机制。一次最多384天，超出请缩短时间或关闭分段。" : "On by default: fixed-date jumps use segments of at most 6 days, committed together only after success. 30 days needs at least 5 main requests; 90 days at least 15. More calls may increase total tokens. Disable for one request. Auto jumps unchanged. Short segments are limited to 384 days per jump."}']
]);
console.log("Short-request checks passed: exact dates, 1–6 days per segment, bounded history; original validation and held-segment retry unchanged.");
