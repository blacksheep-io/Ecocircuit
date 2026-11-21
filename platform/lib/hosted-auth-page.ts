import {buildThemeBootstrap} from "./theme-preference.ts";

export const SIGN_IN = "/signin-with-chatgpt";
export const SIGN_OUT = "/signout-with-chatgpt";
export const JOIN = "/join-network";
const COPY = {
  [SIGN_IN]: ["Sign in", "Open your EcoCircuit workspace using your account email and password.", "Sign in"],
  [SIGN_OUT]: ["Sign out", "End this EcoCircuit session on this browser.", "Sign out"],
  [JOIN]: ["Join the network", "Create a member account, then apply to list your collection center or recycling organization.", "Create member account"],
} as const;

export type AuthPath = keyof typeof COPY;
const escape = (value: string) => value.replace(/[&<>"']/g, char => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[char]!));

export function authPage(path: AuthPath, returnTo: string, status = 200, error = "") {
  const [title, intro, submit] = COPY[path];
  const nonce = crypto.randomUUID();
  const join = path === JOIN;
  const credentials = path !== SIGN_OUT;
  const alternate = path === SIGN_IN ? JOIN : SIGN_IN;
  const next = new URLSearchParams({return_to: returnTo}).toString();
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex,nofollow">
    <title>${title} — EcoCircuit</title><link rel="icon" href="/favicon.svg"><script nonce="${nonce}">${buildThemeBootstrap()}</script>
    <style nonce="${nonce}">
      :root{--bg:#f6f7ef;--panel:#fff;--ink:#163a2a;--quiet:#4b6354;--line:#c4d0c5;--action:#245d40;--on:#fff;--error:#982828}
      [data-theme=dark]{--bg:#080f0c;--panel:#101c17;--ink:#e7f2eb;--quiet:#a0b7a8;--line:#435c4b;--action:#70d9a5;--on:#080f0c;--error:#ffb7ab}
      *{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:1rem/1.55 system-ui,sans-serif}
      header{padding:1.2rem clamp(1.25rem,6vw,5rem);border-bottom:1px solid var(--line)}a{color:var(--ink);text-underline-offset:3px}
      header a{font:600 1.35rem Georgia,serif;text-decoration:none}main{max-width:30rem;margin:clamp(2rem,9vh,6rem) auto;padding:0 1rem}
      section{padding:clamp(1.35rem,4vw,2.35rem);border:1px solid var(--line);background:var(--panel);border-radius:1.25rem}
      h1{margin:0;font:normal clamp(2rem,6vw,2.75rem)/1.15 Georgia,serif}p{color:var(--quiet);margin:.85rem 0 1.5rem}
      label{display:block;margin:1rem 0 .35rem;font-weight:600}input{width:100%;font:inherit;padding:.65rem .8rem;border:1px solid var(--line);border-radius:.45rem;background:var(--panel);color:var(--ink)}
      button{display:block;margin:1.5rem 0 1rem;padding:.75rem 1.2rem;border:0;border-radius:2rem;background:var(--action);color:var(--on);font:600 1rem system-ui;cursor:pointer}
      :focus-visible{outline:3px solid var(--action);outline-offset:3px}[role=alert]{color:var(--error);font-weight:600}
    </style></head><body><header><a href="/">EcoCircuit</a></header><main><section><h1>${title}</h1><p>${intro}</p>
    ${error ? `<p role="alert">${escape(error)}</p>` : ""}
    <form method="post" action="${path}"><input type="hidden" name="return_to" value="${escape(returnTo)}">
    ${join ? '<label for="name">Your name</label><input id="name" name="name" autocomplete="name" required maxlength="100">' : ""}
    ${credentials ? `<label for="email">Email</label><input id="email" name="email" type="email" autocomplete="username" required maxlength="254">
       <label for="password">Password</label><input id="password" name="password" type="password" autocomplete="${join ? "new-password" : "current-password"}" required maxlength="256" ${join ? 'minlength="12" aria-describedby="password-help"' : ""}>
       ${join ? '<small id="password-help">Use at least 12 characters.</small>' : ""}` : ""}
    <button type="submit">${submit}</button></form>
    ${credentials ? `<a href="${alternate}?${escape(next)}">${join ? "Sign in to an existing account" : "Join the network"}</a>` : '<a href="/">Return home</a>'}
    </section></main></body></html>`;
  return new Response(html, {status, headers: {
    "Content-Type": "text/html; charset=utf-8", "Cache-Control": "private, no-store",
    "X-Content-Type-Options": "nosniff", "Referrer-Policy": "same-origin",
    "Content-Security-Policy": `default-src 'none'; img-src 'self'; style-src 'nonce-${nonce}'; script-src 'nonce-${nonce}'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'`,
  }});
}
