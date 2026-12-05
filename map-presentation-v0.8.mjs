// Open Historia UX V0.8 — map presentation only. AGPL-3.0-or-later.
// Keep the original catalog, renderer, world data and mode IDs intact.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
const root=path.resolve(process.argv[2]||".");
const labels={
 "atlas-relief":"地图集地形","atlas-relief-dark":"地图集地形（深色）",
 "imagery":"卫星影像","streets":"街道地图","topo":"地形图",
 "terrain":"地形底图","shaded":"阴影地形","physical":"自然地理",
 "natgeo":"国家地理","natgeo-dark":"国家地理（深色）",
 "ocean":"海洋地形","ocean-dark":"海洋地形（深色）",
 "light-gray":"浅灰底图","dark-gray":"深灰底图"
};
const assets=fs.readFileSync(path.join(root,"src/runtime/assets.js"),"utf8");
const registry=assets.slice(assets.indexOf("export const ESRI_BASEMAPS = ["),assets.indexOf("export const DEFAULT_BASEMAP_ID"));
const ids=[...registry.matchAll(/\{ id: "([^"]+)"/g)].map(m=>m[1]);
assert.deepEqual([...ids].sort(),Object.keys(labels).sort(),"Original basemap catalog changed; review before compiling.");
const file=path.join(root,"src/Game/GameUI/settings.jsx");
let s=fs.readFileSync(file,"utf8");
function replace(before,after){assert.equal(s.split(before).length,2,"Expected one match: "+before.slice(0,80));s=s.replace(before,after);}
replace('import { ESRI_BASEMAPS, isBuiltinBasemapId } from "../../runtime/assets.js";','import { ESRI_BASEMAPS, isBuiltinBasemapId } from "../../runtime/assets.js";\n\nconst UX_BASEMAP_ZH = Object.freeze('+JSON.stringify(labels)+');');
replace('<option value="" style={{ color: "black" }}>Scenario default</option>\n                            <option value="political-flat" style={{ color: "black" }}>Political / 极简政治地图</option>\n                            {ESRI_BASEMAPS.map((basemap) => <option key={basemap.id} value={basemap.id} style={{ color: "black" }}>{basemap.label}</option>)}',
'<option value="" style={{ color: "black" }}>{getStoredLanguage() === "zh" ? "剧本默认（原版）" : "Scenario default"}</option>\n                            {ESRI_BASEMAPS.map((basemap) => <option key={basemap.id} value={basemap.id} style={{ color: "black" }}>{getStoredLanguage() === "zh" ? (UX_BASEMAP_ZH[basemap.id] || basemap.label) : basemap.label}</option>)}\n                            <option value="political-flat" style={{ color: "black" }}>{getStoredLanguage() === "zh" ? "极简政治地图（离线底色）" : "Flat political map"}</option>');
replace('<div style={helperStyle}>Scenario default uses the map chosen by the scenario author. Overrides apply immediately.</div>',
'<div style={helperStyle}>{getStoredLanguage() === "zh" ? "原版底图全部保留，选择剧本默认可恢复剧本原有外观。卫星、地形等底图通常需要网络；离线时使用原版备用底图。切换底图仅改变显示，不修改国家或游戏数据。" : "All original basemaps are retained. Scenario default restores the authored appearance. Online styles use the original offline fallback when disconnected. Changing the basemap does not edit the world."}</div>');
for(const token of ['label="3D Globe"','label="3D Terrain"','label="Hide country labels"','label="Disable idle globe rotation"','label="Disable camera movement during events"'])assert.ok(s.includes(token),"Missing original map control: "+token);
fs.writeFileSync(file,s);
console.log("Map presentation: "+ids.length+" original basemaps, one optional flat basemap, original globe/terrain/label/camera settings preserved.");
