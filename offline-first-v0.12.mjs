// V0.12: prefer local work and opt-in background spending.
// AGPL-3.0-or-later. No simulation data or core validation is removed.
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
edit("src/Game/AI/requestBudget.js",[
 ['export const DEFAULT_BACKGROUND_DAILY_CAP = 30;','export const DEFAULT_BACKGROUND_DAILY_CAP = 5;'],
 ['    // ON unless the player turned it off ("0"), within its daily cap.','    // UX: OFF unless the player explicitly enables it ("1"), within its daily cap.'],
 ['backgroundAi: () => readItem(storage, REQUEST_BUDGET_KEYS.backgroundAi) !== "0",','backgroundAi: () => readItem(storage, REQUEST_BUDGET_KEYS.backgroundAi) === "1",']
]);
edit("src/Game/AI/requestBudget.test.js",[
 ['a fresh install saves requests, runs background AI within its cap, and assumes a free key','a fresh install saves requests, does not run background AI, and assumes a free key'],
 ['    assert.equal(settings.saveRequests(), true);\n    assert.equal(settings.backgroundAi(), true);\n    assert.equal(settings.dailyLimit(), DEFAULT_DAILY_REQUEST_LIMIT);','    assert.equal(settings.saveRequests(), true);\n    assert.equal(settings.backgroundAi(), false);\n    assert.equal(settings.dailyLimit(), DEFAULT_DAILY_REQUEST_LIMIT);'],
 ['    assert.equal(settings.backgroundAi(), true);\n    assert.equal(settings.setSaveRequests(false), false);','    assert.equal(settings.backgroundAi(), false);\n    assert.equal(settings.setSaveRequests(false), false);'],
 ['test("background AI runs from the start within its cap, and spends nothing once turned off", () => {\n    const { settings, ledger } = setup();\n    assert.deepEqual(backgroundAllowance({ settings, ledger }), { allowed: true, reason: "", remaining: DEFAULT_BACKGROUND_DAILY_CAP });','test("background AI is off until explicitly enabled and respects the cap", () => {\n    const { settings, ledger } = setup();\n    assert.deepEqual(backgroundAllowance({ settings, ledger }), { allowed: false, reason: "off", remaining: 0 });\n    settings.setBackgroundAi(true);\n    assert.deepEqual(backgroundAllowance({ settings, ledger }), { allowed: true, reason: "", remaining: DEFAULT_BACKGROUND_DAILY_CAP });']
]);
const helperPath=path.join(root,"src/Game/AI/uxLocalSpeaker.js");
fs.writeFileSync(helperPath,[
 'export function obviousLocalSpeaker(countries, excluded, lastMessage){',
 ' const key=v=>String(v??"").trim().toLowerCase();',
 ' const eligible=(Array.isArray(countries)?countries:[]).filter(c=>key(c?.name)&&key(c.name)!==key(excluded));',
 ' if(eligible.length===1)return eligible[0].name;',
 ' if(!eligible.length)return "";',
 ' const text=key(lastMessage);',
 ' const named=eligible.filter(c=>text.includes(key(c.name)));',
 ' return named.length===1?named[0].name:"";',
 '}'
].join("\n")+"\n");
const {obviousLocalSpeaker}=await import(pathToFileURL(helperPath).href);
assert.equal(obviousLocalSpeaker([{name:"A"},{name:"B"}],"A",""),"B");
assert.equal(obviousLocalSpeaker([{name:"France"},{name:"Japan"}],"","Japan, your view?"),"Japan");
assert.equal(obviousLocalSpeaker([{name:"France"},{name:"Japan"}],"","France and Japan"),"");
assert.equal(obviousLocalSpeaker([{name:"A"}],"A",""),"");
assert.equal(obviousLocalSpeaker([],"",""),"");
edit("src/Game/AI/gameplay.js",[
 ['import {planUxJumpSegments,UX_HISTORY_BUDGET} from "./uxShortRequests.js";','import {planUxJumpSegments,UX_HISTORY_BUDGET} from "./uxShortRequests.js";\nimport {obviousLocalSpeaker} from "./uxLocalSpeaker.js";'],
 ['  const normalizedChat = { ...storedChat, messages: withoutUnseenMessages(storedChat.messages, bundle.unseen) };\n\n  const variables = await buildTemplateVariables(bundle, { chat: normalizedChat });\n  const { payload } = await runJsonTask("nextSpeaker", {','  const normalizedChat = { ...storedChat, messages: withoutUnseenMessages(storedChat.messages, bundle.unseen) };\n  const player = normalizeString(bundle.game?.country).toLowerCase();\n  const eligible = normalizedChat.countries.filter(c=>normalizeString(c?.name).toLowerCase()!==player);\n  const obvious = obviousLocalSpeaker(eligible, excludeSpeaker, normalizedChat.messages.at(-1)?.text);\n  if (obvious) return obvious;\n  // Ambiguous group dialogue still uses the original AI path; never guess an answer.\n  const variables = await buildTemplateVariables(bundle, { chat: normalizedChat });\n  const { payload } = await runJsonTask("nextSpeaker", {']
]);
edit("src/Game/GameUI/settings.jsx",[
 ['? <>On (default): while you are not skipping time, countries may write to you unprompted, forces may reposition, agents may file extra reports, and a country you look at gets its first intelligence reading — each of those is a request nobody pressed a button for, and together they stop at the daily cap below.</>\n                    : <>Off: the game only calls the model when you do something.</>','? <>{getStoredLanguage()==="zh"?"已开启：空闲活动可能使用额外AI请求，受下方每日额度约束。":"Enabled: idle activities may use additional requests, within the cap below."}</>\n                    : <>{getStoredLanguage()==="zh"?"默认关闭：减少空闲和自动首次评估请求。主动操作及时间推进仍可调用AI；游戏内世界发展不受此开关直接限制。":"Off by default: suppresses idle and automatic first-reading requests. Explicit actions and time skips can still use AI."}</>']
]);
const {createMemoryStorage,createRequestSettings,REQUEST_BUDGET_KEYS,DEFAULT_BACKGROUND_DAILY_CAP}=await import(pathToFileURL(path.join(root,"src/Game/AI/requestBudget.js")).href);
assert.equal(DEFAULT_BACKGROUND_DAILY_CAP,5);
assert.equal(createRequestSettings({storage:createMemoryStorage()}).backgroundAi(),false);
assert.equal(createRequestSettings({storage:createMemoryStorage({[REQUEST_BUDGET_KEYS.backgroundAi]:"1"})}).backgroundAi(),true);
console.log("Offline-first checks passed; explicit existing preferences respected.");
