import {
  assetBaseOf,
  CSS_ESCAPE,
  CSS_NEWLINE,
  CSS_SPACE,
  FORBIDDEN_CSS,
  IDENT_CHAR,
  SAFE_URL,
} from './sanitize';
import { SNAPSHOT_ATTRS, SNAPSHOT_TAGS } from './snapshot';
import {
  MAX_HEIGHT,
  slotColorVar,
  slotDividerVar,
  slotHeightVar,
  slotRadiusVar,
} from './vars';
import {
  LAYOUT_TTL_MS,
  layoutKey,
  PREVIEW_KEY,
  PREVIEW_PARAM,
  SAFE_COLOR_SOURCE,
  SAFE_RADIUS_SOURCE,
  snapshotKey,
  VISIT_TTL_MS,
} from './storage';

// Inline `new RegExp(…)`, with "<" escaped so it can't close the <script>.
const regExp = (source: string, flags = '') =>
  `new RegExp(${JSON.stringify(source).replace(/</g, '\\u003c')},"${flags}")`;

// `cssOk` mirrors isSafeCss() in sanitize.ts: `strEnd`, `urlEnd` and its loop
// are stringEnd(), urlEnd() and blankOut(), and its last line is
// decodeEscapes(). Without an asset base (`ab`), no url() passes.
const CSS_CHECK_FUNCTIONS =
  'function strEnd(c,s){for(var i=s+1;i<c.length;i++){' +
  'if(c.charCodeAt(i)===92)i++;else if(c.charAt(i)===c.charAt(s))return i+1;else if(nl.test(c.charAt(i)))return -1}' +
  'return -1}' +
  'function urlEnd(c,s){var i=s,v,e,q;while(sp.test(c.charAt(i)))i++;q=c.charCodeAt(i);' +
  'if(q===34||q===39){e=strEnd(c,i);if(e<0)return -1;v=c.slice(i+1,e-1);i=e;while(sp.test(c.charAt(i)))i++}' +
  'else{e=c.indexOf(")",i);if(e<0)return -1;v=c.slice(i,e).replace(spEnd,"");i=e}' +
  'return c.charAt(i)===")"&&ab&&su.test(v)&&v.indexOf(ab)===0?i+1:-1}' +
  'function cssOk(c){var o="",i=0,e,q;while(i<c.length){q=c.charCodeAt(i);' +
  'if(c.substr(i,2)==="/*"){e=c.indexOf("*/",i+2);if(e>=0)e+=2}' +
  'else if(q===34||q===39)e=strEnd(c,i);' +
  'else if(c.substr(i,4).toLowerCase()==="url(")e=urlEnd(c,i+4);' +
  'else{o+=c.charAt(i);i++;continue}' +
  'if(e<0)return false;o+=" ";i=e}' +
  'return !bad.test(o.replace(esc,function(m,h,ch){' +
  'var d=h?String.fromCharCode(Math.min(parseInt(h,16),128)):ch;return idc.test(d)?d:"_"}))}';

// Declares what `cssOk` uses and defines it.
export const cssCheckScript = (endpoint?: string): string =>
  `var ab=${JSON.stringify(endpoint ? assetBaseOf(endpoint) : '').replace(/</g, '\\u003c')};` +
  `var bad=${regExp(FORBIDDEN_CSS.source, 'i')};` +
  `var su=${regExp(SAFE_URL.source)};` +
  `var sp=${regExp(CSS_SPACE.source)};` +
  `var spEnd=${regExp(`${CSS_SPACE.source}+$`)};` +
  `var nl=${regExp(CSS_NEWLINE.source)};` +
  `var esc=${regExp(CSS_ESCAPE.source, 'gi')};` +
  `var idc=${regExp(IDENT_CHAR.source)};` +
  CSS_CHECK_FUNCTIONS;

// `fresh` and `section` mirror readFresh() and visitSection() in storage.ts.
// Storage can be tampered with, so `build` lets through only known tags and
// attributes, web links and CSS that passes the sanitizer's check.
const SNAPSHOT_FUNCTIONS =
  'function fresh(raw){var v=raw&&JSON.parse(raw);' +
  `return v&&typeof v.t==="number"&&Date.now()-v.t<=${VISIT_TTL_MS}?v:null}` +
  'function section(p){return p.slice((p+"/").indexOf(base)===0?base.length:1).split("/")[0]}' +
  'function find(k){' +
  'var s=fresh(sessionStorage.getItem(k))||fresh(localStorage.getItem(k));' +
  'return s&&typeof s.v==="string"&&s.v.split("/").pop()===section(location.pathname)&&fresh(localStorage.getItem(s.v))?s.n:null}' +
  'function build(n,shadow){' +
  'if(typeof n==="string")return document.createTextNode(n);' +
  'if(tags.indexOf(n[0])<0||(n[0]==="style"&&!(shadow&&safeStyle(n[2]))))return document.createTextNode("");' +
  'var x=document.createElement(n[0]);' +
  'for(var k in n[1]){var v=String(n[1][k]);' +
  "if(attrs.indexOf(k)<0||(k==='style'&&!cssOk(v))||(/href|src/i.test(k)&&!/^https?:\\/\\//i.test(v)))continue;" +
  // Set through the CSSOM, which a strict CSP allows.
  'if(k==="style")x.style.cssText=v;else x.setAttribute(k,v)}' +
  'fill(x,n[2],shadow);' +
  'if(n[3])fill(x.attachShadow({mode:"open"}),n[3],true);' +
  'return x}' +
  'function safeStyle(c){for(var i=0;i<c.length;i++)if(typeof c[i]!=="string"||!cssOk(c[i]))return false;return true}' +
  'function fill(p,c,shadow){for(var i=0;i<c.length;i++)p.appendChild(build(c[i],shadow))}';

// Paints each zone's last height, colour and corners before first paint, and
// the previous page's banner. Run it after the site's theme script: it reads
// the colour mode from data-theme. `endpoint` is the provider's: without it, a
// restored banner whose CSS loads an uploaded file shows unstyled until React
// renders it.
export const messagesHeadScript = (
  slots: string[],
  basePath = '/',
  endpoint?: string
): string => {
  const base = basePath.endsWith('/') ? basePath : `${basePath}/`;
  const entries = slots.map((slot) => [
    layoutKey(slot),
    slotHeightVar(slot),
    slotColorVar(slot),
    slotRadiusVar(slot),
    slotDividerVar(slot),
    snapshotKey(slot),
    slot,
  ]);
  return (
    '(function(){try{' +
    // Escape "<" so a slot name can never close the inline <script> element.
    `var e=${JSON.stringify(entries).replace(/</g, '\\u003c')};` +
    `var tags=${JSON.stringify(SNAPSHOT_TAGS)},base=${JSON.stringify(
      base
    ).replace(/</g, '\\u003c')};` +
    `var attrs=${JSON.stringify(SNAPSHOT_ATTRS)};` +
    cssCheckScript(endpoint) +
    SNAPSHOT_FUNCTIONS +
    'var r=document.documentElement,left=[];' +
    `var preview=location.search.indexOf("${PREVIEW_PARAM}=")>=0||sessionStorage.getItem("${PREVIEW_KEY}")!==null;` +
    `var ok=new RegExp(${JSON.stringify(SAFE_COLOR_SOURCE)},"i");` +
    `var okr=new RegExp(${JSON.stringify(SAFE_RADIUS_SOURCE)});` +
    // Mirrors colorMode() in storage.ts.
    'var t=r.getAttribute("data-theme");' +
    'var m=t==="dark"||t==="light"?t:window.matchMedia&&matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";' +
    'for(var i=0;i<e.length;i++){' +
    'var raw=localStorage.getItem(e[i][0]);if(!raw)continue;' +
    'var l=JSON.parse(raw);' +
    // No taller than the tallest banner, a callout.
    `if(!l||typeof l.h!=="number"||l.h<1||l.h>${MAX_HEIGHT.CALLOUT_FRAME}||typeof l.id!=="string")continue;` +
    `if(typeof l.t!=="number"||Date.now()-l.t>${LAYOUT_TTL_MS})continue;` +
    'if(localStorage.getItem("swm.msg.dismissed."+l.id)==="1")continue;' +
    'r.style.setProperty(e[i][1],l.h+"px");' +
    'if(typeof l.c==="string"&&l.m===m&&ok.test(l.c))r.style.setProperty(e[i][2],l.c);' +
    'if(typeof l.r==="string"&&okr.test(l.r))r.style.setProperty(e[i][3],l.r);' +
    // The divider is a box-shadow built from checked parts only; its colour
    // mode must match too.
    'if(l.m===m&&Array.isArray(l.d)&&typeof l.d[0]==="number"&&l.d[0]>=1&&l.d[0]<=4&&l.d[0]%1===0&&typeof l.d[1]==="string"&&ok.test(l.d[1]))r.style.setProperty(e[i][4],"inset 0 -"+l.d[0]+"px 0 "+l.d[1]);' +
    'var n=preview?null:find(e[i][5]);if(n)left.push([e[i][6],n]);' +
    '}' +
    // The zones aren't parsed yet: each is filled as it appears, still before
    // it's painted.
    'if(!left.length)return;' +
    'var o=new MutationObserver(function(){' +
    'left=left.filter(function(z){' +
    "var h=document.querySelector('[data-swm-snapshot=\"'+CSS.escape(z[0])+'\"]');" +
    'if(h&&!h.firstChild)try{h.appendChild(build(z[1],false))}catch(_){}' +
    'return !h});' +
    'if(!left.length)o.disconnect()});' +
    'o.observe(r,{childList:true,subtree:true});' +
    'document.addEventListener("DOMContentLoaded",function(){o.disconnect()});' +
    '}catch(_){}})();'
  );
};
