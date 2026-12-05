// Open Historia UX V0.7: named connection presets; no embedded credentials.
// AGPL-3.0-or-later. Preserve upstream protocols and fallback routing.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const p=path.join(process.argv[2]||".","src/Game/AI/providerConfig.js");
let s=fs.readFileSync(p,"utf8");
const anchor="export const CONNECTION_TEMPLATES = [";
assert.equal(s.split(anchor).length,2);
const presets=[
 {name:"智谱 GLM（国内）",provider:"openai-compatible",endpoint:"https://open.bigmodel.cn/api/paas/v4",suggestedModel:""},
 {name:"Z.ai GLM（国际）",provider:"openai-compatible",endpoint:"https://api.z.ai/api/paas/v4",suggestedModel:""},
 {name:"DeepSeek",provider:"openai-compatible",endpoint:"https://api.deepseek.com",suggestedModel:""},
 {name:"阿里云百炼 / Qwen",provider:"openai-compatible",endpoint:"https://dashscope.aliyuncs.com/compatible-mode/v1",suggestedModel:""}
];
for (const x of presets) {
 assert.equal(new URL(x.endpoint).protocol,"https:");
 assert.ok(!("apiKey" in x));
 assert.ok(!s.includes(x.endpoint));
}
s=s.replace(anchor,anchor+"\n"+presets.map(x=>"    "+JSON.stringify(x)+",").join("\n"));
fs.writeFileSync(p,s);
console.log("Added four named provider presets without keys or hardcoded models; existing connections unchanged.");
