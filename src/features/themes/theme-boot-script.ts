import { THEME_CACHE_KEY } from "./apply-theme.ts";
import { THEME_TOKENS } from "./theme-types.ts";

/**
 * A tiny script for <head> that repeats the last applied theme before the
 * first paint. It trusts nothing it reads: only allowlisted tokens, only
 * plain color characters, never `url(` or `var(`. The layout gives it the
 * request's CSP nonce.
 */
export function themeBootScript(): string {
  const tokens = JSON.stringify(THEME_TOKENS.map((token) => `--${token}`));
  return `(function(){try{
var c=JSON.parse(localStorage.getItem(${JSON.stringify(THEME_CACHE_KEY)})||"null");
if(!c||(c.base!=="dark"&&c.base!=="light")||typeof c.vars!=="object"||!c.vars)return;
var r=document.documentElement,t=${tokens},ok=/^[#a-z0-9.,%()\\/\\s+-]{1,64}$/i,bad=/url\\(|var\\(/i;
for(var i=0;i<t.length;i++){var v=c.vars[t[i]];
if(typeof v==="string"&&ok.test(v)&&!bad.test(v))r.style.setProperty(t[i],v)}
r.setAttribute("data-theme",c.base);
r.classList.toggle("dark",c.base==="dark");
r.style.colorScheme=c.base;
}catch(e){}})();`;
}
