import { DEFAULT_LANG, LANGS } from "@/shared/i18n";

// Same value as KEYS.lang (shared/lib/storage, a client module: its value is not readable from a
// server component, so it is repeated here and langRedirectScript.test.ts keeps the two equal).
const LANG_KEY = "pv.lang";

/**
 * Inline script for `<head>`: the same "saved language wins over the address" rule as
 * LangRedirect, but run before the first paint. Without it, Back to a page of the other language
 * (the one before a language switch) shows that language for a moment until LangRedirect's
 * effect runs after hydration. LangRedirect stays as the fallback (client-side navigation).
 */
export const LANG_STORAGE_KEY = LANG_KEY;
export const LANG_REDIRECT_SCRIPT = `(function(){try{
var L=${JSON.stringify(LANGS)},D=${JSON.stringify(DEFAULT_LANG)};
var s=localStorage.getItem(${JSON.stringify(LANG_KEY)});
if(L.indexOf(s)<0)return;
var p=location.pathname,c=D,r=p,i,l;
for(i=0;i<L.length;i++){l=L[i];if(l===D)continue;
if(p==="/"+l){c=l;r="/";break}
if(p.indexOf("/"+l+"/")===0){c=l;r=p.slice(l.length+1);break}}
if(s===c)return;
location.replace((s===D?r:r==="/"?"/"+s:"/"+s+r)+location.search+location.hash);
}catch(e){}})();`;
