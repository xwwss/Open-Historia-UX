// UX V0.10: transport routing and actionable diagnostics; no simulation changes.
// AGPL-3.0-or-later.
import fs from "node:fs";
import path from "node:path";
import assert from "node:assert/strict";
import {pathToFileURL} from "node:url";
const root=path.resolve(process.argv[2]||".");
function edit(file,replacements){
 const p=path.join(root,file);let s=fs.readFileSync(p,"utf8");
 for(const [a,b] of replacements){assert.equal(s.split(a).length,2,"Expected one match: "+file+" "+a.slice(0,90));s=s.replace(a,b)}
 fs.writeFileSync(p,s);
}
const helper=String.raw`// Only recognizable transport failures. Never classify authentication or model refusals as networking.
const TRANSPORT = /failed to fetch|fetch failed|network\s*error|load failed|network request failed|connection (?:reset|refused|closed)|socket (?:hang up|timeout)|(?:connect|read|connection|request) timed?\s*out|unknownhostexception|sockettimeoutexception|sslhandshakeexception|unable to resolve host|internet disconnected|err_(?:connection|network|name_not_resolved|internet_disconnected|timed_out|cert_)/i;
export function isTransportError(error,signal){
 if(signal?.aborted||error?.name==="AbortError"||error?.providerFailure)return false;
 return TRANSPORT.test(String(error?.message??error??""));
}
export function transportHint(error,zh){
 const msg=String(error?.message??error??"");
 if(/sslhandshake|err_cert_/i.test(msg))return zh?"AI 接口的 HTTPS 证书连接失败。检查设备日期和服务商证书。":"AI HTTPS certificate connection failed. Check device time and the provider certificate.";
 if(/unknownhost|resolve host|name_not_resolved/i.test(msg))return zh?"无法解析 AI 接口地址。检查服务商地址和网络。":"Unable to resolve the AI endpoint. Check the address and network.";
 if(/timed?\s*out|timeout/i.test(msg))return zh?"AI 请求超时。检查接口状态，尝试较短的请求。":"AI request timed out. Check provider status and try a shorter request.";
 return zh?"AI 网络请求中断。检查服务商地址及网络；如果普通对话可用但推进时间失败，可能是长请求被中断。请手动重试，避免连续提交。":"AI connection interrupted. Check the endpoint and network. If chat works but time skips fail, a long request may have been interrupted. Retry manually.";
}
export function initialRoute({native,localPage,remembered,localEndpoint}){
 if(native&&(remembered||localEndpoint))return "native";
 if(!native&&localPage&&remembered)return "relay";
 return "direct";
}
`;
const helperPath=path.join(root,"src/Game/AI/uxTransport.js");
fs.writeFileSync(helperPath,helper);
const {initialRoute,isTransportError,transportHint}=await import(pathToFileURL(helperPath).href);
assert.equal(initialRoute({native:true,localPage:true,remembered:true}),"native");
assert.equal(initialRoute({native:true,localPage:true,localEndpoint:true}),"native");
assert.equal(initialRoute({native:true,localPage:true}),"direct");
assert.equal(initialRoute({localPage:true,remembered:true}),"relay");
assert.equal(isTransportError(new Error("network error")),true);
assert.equal(isTransportError(new TypeError("Failed to fetch")),true);
assert.equal(isTransportError(new Error("java.net.UnknownHostException")),true);
assert.equal(isTransportError(new Error("API key rejected")),false);
assert.equal(isTransportError(new Error("network error"),{aborted:true}),false);
assert.equal(isTransportError({name:"AbortError",message:"network error"}),false);
assert.equal(isTransportError({message:"network error",providerFailure:{kind:"unusable"}}),false);
assert.match(transportHint(new Error("network error"),true),/网络请求中断/);
edit("src/Game/AI/main.jsx",[
 ['import { nativeHttpAvailable, nativeHttpFetch } from "../../runtime/native/http.js";','import { nativeHttpAvailable, nativeHttpFetch } from "../../runtime/native/http.js";\nimport { isTransportError, transportHint, initialRoute } from "./uxTransport.js";\nimport { getStoredLanguage as uxStoredLanguage } from "../../runtime/i18n.js";'],
 ['    if (PAGE_IS_LOCAL && relayOnlyOrigins.has(origin)) {\n        return relayFetch(url, options);\n    }\n    // In the app, a backend on the player\'s own network goes native first: stock\n    // Ollama and LM Studio send no CORS headers, so the direct attempt is doomed\n    // and would only cost the request. Anything else proves it first.\n    if (NATIVE_HTTP && (relayOnlyOrigins.has(origin) || isLocalEndpoint(url))) {\n        return nativeHttpFetch(url, options);\n    }','    const route = initialRoute({native:NATIVE_HTTP,localPage:PAGE_IS_LOCAL,remembered:relayOnlyOrigins.has(origin),localEndpoint:isLocalEndpoint(url)});\n    if (route === "native") return nativeHttpFetch(url, options);\n    if (route === "relay") return relayFetch(url, options);'],
 ['        if (PAGE_IS_LOCAL && !aborted && error instanceof TypeError) {\n            relayOnlyOrigins.add(origin);\n            return relayFetch(url, options);\n        }\n        if (NATIVE_HTTP && !aborted && error instanceof TypeError) {\n            relayOnlyOrigins.add(origin);\n            return nativeHttpFetch(url, options);\n        }','        if (NATIVE_HTTP && !aborted && isTransportError(error, options.signal)) {\n            const result = await nativeHttpFetch(url, options);\n            relayOnlyOrigins.add(origin);\n            return result;\n        }\n        if (!NATIVE_HTTP && PAGE_IS_LOCAL && !aborted && isTransportError(error, options.signal)) {\n            const result = await relayFetch(url, options);\n            relayOnlyOrigins.add(origin);\n            return result;\n        }'],
 ['const UNREACHABLE_TEXT = /failed to fetch|fetch failed|networkerror|load failed|network request failed/i;\nconst isUnreachableError = (error) => error instanceof TypeError && UNREACHABLE_TEXT.test(String(error.message));','const isUnreachableError = (error) => isTransportError(error);'],
 ['    if (isUnreachableError(error)) error.providerFailure = { kind: "busy", reason: "could not be reached" };\n    return error;','    if (isUnreachableError(error)) {\n        return providerFailureError(transportHint(error, uxStoredLanguage() === "zh"), { kind: "busy", reason: "could not be reached" });\n    }\n    return error;']
]);
console.log("Transport checks passed: native routing precedence, recognized network failures, abort and provider refusals preserved.");
