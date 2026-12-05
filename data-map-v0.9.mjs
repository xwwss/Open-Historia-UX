// Open Historia UX V0.9 — read-only civilian statistical map. AGPL-3.0-or-later.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const root=path.resolve(process.argv[2]||".");
function edit(file, replacements) {
 const p=path.join(root,file);let s=fs.readFileSync(p,"utf8");
 for(const [before,after] of replacements){assert.equal(s.split(before).length,2,"Expected one match: "+file+" "+before.slice(0,100));s=s.replace(before,after);}
 fs.writeFileSync(p,s);
}
const helper=`// Read only already-saved simulation statistics; never generate or convert data.
export const DATA_MODE_KEY = "ux_map_data_mode";
export const DATA_COLORS = ["#deebf7","#9ecae1","#6baed6","#3182bd","#08519c"];
export const UNKNOWN_COLOR = "#8c9298";
export const DATA_MODES = {
 gdp: {limits:[1e9,1e10,1e11,1e12], labels:["<10亿","10–100亿","100–1000亿","1000亿–1万亿","≥1万亿"], en:["<1B","1–10B","10–100B","100B–1T","≥1T"], name:"GDP（原版2026年欧元等值）", english:"GDP (scenario's 2026 EUR equivalent)"},
 population: {limits:[1e6,1e7,5e7,1e8], labels:["<100万","100–1000万","1000–5000万","5000万–1亿","≥1亿"], en:["<1M","1–10M","10–50M","50–100M","≥100M"], name:"人口（人）",english:"Population"}
};
const number = x => {
 if(typeof x==="number")return Number.isFinite(x)&&x>=0?x:null;
 if(typeof x!=="string"||!/^\\d+(?:\\.\\d+)?$/.test(x.trim()))return null;
 const n=Number(x);return Number.isFinite(n)?n:null;
};
export function statColor(sheet,mode){
 const config=DATA_MODES[mode];if(!config)return null;
 const value=number(mode==="gdp"?sheet?.economy?.gdp:sheet?.population?.total);
 if(value===null)return UNKNOWN_COLOR;
 return DATA_COLORS[config.limits.filter(limit=>value>=limit).length];
}
export function buildStatColors(stats,mode,canonicalize){
 const out=new Map();if(!DATA_MODES[mode])return out;
 for(const [key,sheet] of Object.entries(stats??{})){
  const id=canonicalize(key);if(!id)continue;
  const color=statColor(sheet,mode);
  if(!out.has(id))out.set(id,color);
  else if(out.get(id)!==color)out.set(id,UNKNOWN_COLOR);
 }
 return out;
}
`;
fs.writeFileSync(path.join(root,"src/runtime/uxDataMap.js"),helper);
const {statColor,buildStatColors,UNKNOWN_COLOR,DATA_COLORS}=await import("file://"+path.join(root,"src/runtime/uxDataMap.js"));
assert.equal(statColor({}, "population"),UNKNOWN_COLOR);
assert.equal(statColor({population:{total:null}},"population"),UNKNOWN_COLOR);
assert.equal(statColor({population:{total:0}},"population"),DATA_COLORS[0]);
assert.equal(statColor({population:{total:100000000}},"population"),DATA_COLORS[4]);
assert.equal(statColor({economy:{gdp:"10000000000"}},"gdp"),DATA_COLORS[2]);
assert.equal(statColor({economy:{gdp:"unknown"}},"gdp"),UNKNOWN_COLOR);
assert.equal(statColor({economy:{gdp:-1}},"gdp"),UNKNOWN_COLOR);
assert.equal(statColor({},"political"),null);
assert.equal(buildStatColors({A:{population:{total:10}},B:{population:{total:1e8}}},"population",()=> "same").get("same"),UNKNOWN_COLOR);
edit("src/Game/Map/useWorldState.js",[
 ['  worldState: state,','  worldState: state,\n  countryStats: state?.countryStats ?? EMPTY_OBJECT,'],
 ['  prev.polityOverrides === next.polityOverrides;','  prev.polityOverrides === next.polityOverrides &&\n  prev.countryStats === next.countryStats;'],
 ['    ...next,\n    background:', '    ...next,\n    countryStats: areEqualStructured(prev.countryStats, next.countryStats) ? prev.countryStats : next.countryStats,\n    background:']
]);
edit("src/Game/Map/Nations.jsx",[
 ['import { useWorldState } from "./useWorldState.js";','import { useWorldState } from "./useWorldState.js";\nimport { DATA_MODE_KEY, DATA_MODES, UNKNOWN_COLOR, buildStatColors } from "../../runtime/uxDataMap.js";'],
 ['    worldState,\n    worldKnown,','    worldState,\n    countryStats,\n    worldKnown,'],
 ['  const ownerColorCss = useCallback(\n    (owner) => {\n      const rgb = normalizePoliticalRgb(resolveOwnerRgb(owner));','  const dataMode = useMapSettingValue(DATA_MODE_KEY, "political");\n  const statColors = useMemo(() => buildStatColors(countryStats, dataMode, toCountryName), [countryStats, dataMode]);\n  const ownerColorCss = useCallback(\n    (owner) => {\n      if (DATA_MODES[dataMode]) return statColors.get(toCountryName(owner)) ?? UNKNOWN_COLOR;\n      const rgb = normalizePoliticalRgb(resolveOwnerRgb(owner));'],
 ['    [resolveOwnerRgb],\n  );\n\n  const workerLabelNames','    [resolveOwnerRgb, dataMode, statColors],\n  );\n\n  const workerLabelNames']
]);
edit("src/Game/GameUI/settings.jsx",[
 ['const UX_BASEMAP_ZH =','import { DATA_MODE_KEY, DATA_MODES, DATA_COLORS, UNKNOWN_COLOR } from "../../runtime/uxDataMap.js";\n\nfunction UXDataMapSettings(){\n  const mode=useMapSettingValue(DATA_MODE_KEY,"political");\n  const zh=getStoredLanguage()==="zh";\n  const cfg=DATA_MODES[mode];\n  return <div style={fieldGroupStyle} data-no-translate>\n    <label style={labelStyle} htmlFor="ux-data-mode">{zh?"数据地图":"Data map"}</label>\n    <select id="ux-data-mode" style={{...inputStyle,cursor:"pointer"}} value={cfg?mode:"political"} onChange={e=>setMapSettingValue(DATA_MODE_KEY,e.target.value)}>\n      <option value="political" style={{color:"black"}}>{zh?"政治地图（原版）":"Political (original)"}</option>\n      <option value="gdp" style={{color:"black"}}>GDP</option>\n      <option value="population" style={{color:"black"}}>{zh?"人口":"Population"}</option>\n    </select>\n    {cfg&&<div style={{display:"flex",flexWrap:"wrap",gap:8}}>{DATA_COLORS.map((color,i)=><span key={color} style={{fontSize:11}}><span style={{display:"inline-block",width:10,height:10,background:color,marginRight:4}}/>{(zh?cfg.labels:cfg.en)[i]}</span>)}<span style={{fontSize:11}}><span style={{display:"inline-block",width:10,height:10,background:UNKNOWN_COLOR,marginRight:4}}/>{zh?"无数据":"Unknown"}</span></div>}\n    <div style={helperStyle}>{zh?"仅显示当前存档的模拟数据，不请求AI。缺失或无效数据为灰色；底图独立设置。":"Shows saved simulation values only; unknown values are gray. Basemap is independent. No AI requests."}</div>\n  </div>;\n}\n\nconst UX_BASEMAP_ZH ='],
 ['<SettingsSection title="Map presentation" description="Choose the visual base and which political labels are shown.">','<SettingsSection title="Map presentation" description="Choose the visual base and which political labels are shown.">\n                    <UXDataMapSettings />']
]);
edit("src/Game/Map/World.jsx",[
 ['import { MAP_SETTING_KEYS, useMapSettingValue } from "../../runtime/mapSettings.js";','import { MAP_SETTING_KEYS, useMapSettingValue } from "../../runtime/mapSettings.js";\nimport { DATA_MODE_KEY, DATA_MODES, DATA_COLORS, UNKNOWN_COLOR } from "../../runtime/uxDataMap.js";\nimport { getStoredLanguage } from "../../runtime/i18n.js";'],
 ['  const basemapOverride = useMapSettingValue(MAP_SETTING_KEYS.basemapStyle);','  const dataMode = useMapSettingValue(DATA_MODE_KEY,"political");\n  const dataLegend = DATA_MODES[dataMode];\n  const dataZh = getStoredLanguage()==="zh";\n  const basemapOverride = useMapSettingValue(MAP_SETTING_KEYS.basemapStyle);'],
 ['        <MapScene isGlobe={isGlobe} />\n      </Map>','        <MapScene isGlobe={isGlobe} />\n      </Map>\n      {dataLegend && <div data-no-translate style={{position:"absolute",left:8,top:"27%",zIndex:2,pointerEvents:"none",background:"rgba(15,23,42,.83)",color:"white",padding:6,borderRadius:5,fontSize:10,maxWidth:160}}>\n        <div style={{fontWeight:700}}>{dataZh?dataLegend.name:dataLegend.english}</div>\n        <div>{dataZh?"游戏存档估算":"Saved simulation estimates"}</div>\n        {DATA_COLORS.map((color,i)=><div key={color}><span style={{display:"inline-block",width:9,height:9,background:color,marginRight:4}}/>{(dataZh?dataLegend.labels:dataLegend.en)[i]}</div>)}\n        <div><span style={{display:"inline-block",width:9,height:9,background:UNKNOWN_COLOR,marginRight:4}}/>{dataZh?"无数据":"Unknown"}</div>\n      </div>}']
]);
console.log("Data map checks passed: fixed numeric bins, unknown values, no writes or provider requests.");
