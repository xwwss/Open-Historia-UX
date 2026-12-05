// Open Historia UX V0.6: localization only, based on upstream AGPL-3.0-or-later.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
const root=path.resolve(process.argv[2] || ".");
function edit(file, replacements) {
  const p=path.join(root,file);
  let s=fs.readFileSync(p,"utf8");
  for(const [before,after] of replacements) {
    assert.equal(s.split(before).length,2,"Expected exactly one match: "+file+" "+before.slice(0,80));
    s=s.replace(before,after);
  }
  fs.writeFileSync(p,s);
}
edit("src/runtime/i18n.js",[
  ['export const DEFAULT_LANGUAGE = "en";','export const DEFAULT_LANGUAGE = "en"; // authored/source language\nexport const INITIAL_LANGUAGE = "zh"; // UX first-run preference'],
  ['native: "中文"','native: "简体中文"'],
  ['name: "Chinese (Mandarin)"','name: "Simplified Chinese"'],
  ['return stored && stored.trim() ? stored.trim() : DEFAULT_LANGUAGE;', 'return stored && stored.trim() ? stored.trim() : INITIAL_LANGUAGE;'],
  ['  } catch {\n    return DEFAULT_LANGUAGE;\n  }\n};','  } catch {\n    return INITIAL_LANGUAGE;\n  }\n};'],
  ['if (!code || code === DEFAULT_LANGUAGE) {','if (!code) {'],
  ['JSON.stringify({ language: code || DEFAULT_LANGUAGE })','JSON.stringify({ language: code || INITIAL_LANGUAGE })'],
  ['      : DEFAULT_LANGUAGE;\n\n    if (serverLanguage','      : getStoredLanguage();\n\n    if (serverLanguage'],
  ['  const name = languageDisplayName(code);\n  return (','  if (code === "zh") {\n    return "LANGUAGE: Use natural Simplified Chinese (简体中文) for user-facing titles, descriptions, summaries, explanations, ordinary dialogue and suggestions. Preserve the existing JSON schema, keys, IDs, ISO codes, enumerated values, exact canonical polity/region references, dates, numeric values and units. Never translate a machine-readable reference or change a fact merely to localize it. Use concise natural Chinese, not a bilingual duplicate. Output only the requested format.";\n  }\n  const name = languageDisplayName(code);\n  return (']
]);
// Chinese uses the shipped phrasebook and existing cached translations.
// Never launch large background AI translation batches just for localization.
edit("src/runtime/translator.js",[
  ['const queueContent = (value) => {\n  if (typeof value !== "string") return false;', 'const queueContent = (value) => {\n  if (language === "zh") return false; // UX: local pack/cache only; unknown legacy content stays original\n  if (typeof value !== "string") return false;'],
  ['const collectAndTranslate = async () => {\n  await collectContentStrings();','const collectAndTranslate = async () => {\n  if (language === "zh") return; // no bulk catalog/hub translation requests\n  await collectContentStrings();']
]);
// Check default, explicit English preference, server reconciliation, and output contract.
const store=new Map();
Object.defineProperty(globalThis,"localStorage",{configurable:true,value:{
  getItem:k=>store.get(k)??null,setItem:(k,v)=>store.set(k,String(v)),removeItem:k=>store.delete(k)
}});
let server={};
globalThis.fetch=async (_url,opts)=>{if(opts?.method==="PUT") server={...server,...JSON.parse(opts.body)};return {ok:true,json:async()=>server};};
const i=await import(pathToFileURL(path.join(root,"src/runtime/i18n.js")).href);
assert.equal(i.DEFAULT_LANGUAGE,"en");
assert.equal(i.getStoredLanguage(),"zh");
assert.equal(i.getStoredChatLanguage(),"zh");
assert.match(i.languageDirective(),/Simplified Chinese/);
assert.match(i.languageDirective(),/canonical polity\/region references/);
assert.equal(await i.syncLanguageFromServer(),false);
await i.setStoredLanguage("en");
assert.equal(i.getStoredLanguage(),"en");
assert.equal(i.languageDirective(),"");
assert.equal(await i.syncLanguageFromServer(),false);
server={};assert.equal(await i.syncLanguageFromServer(),false);
server={language:"zh"};assert.equal(await i.syncLanguageFromServer(),true);
assert.equal(i.getStoredLanguage(),"zh");
i.setStoredChatLanguage("en");assert.match(i.chatLanguageDirective(),/English/);
const pack=JSON.parse(fs.readFileSync(path.join(root,"public/lang/zh.json"),"utf8"));
assert.equal(pack.China,"中国");assert.equal(pack.Settings,"设置");
console.log("UX localization checks passed; Chinese pack entries:",Object.keys(pack).length);
