import {makeVerifier} from "../../platform/lib/hosted-password.ts";

if (process.stdin.isTTY || process.argv.length !== 2) {
  throw new Error("Supply the owner's password through standard input from a masked password prompt.");
}
let password = "";
process.stdin.setEncoding("utf8");
for await (const chunk of process.stdin) {
  password += chunk;
  if (password.length > 259) throw new Error("Password exceeds 256 characters.");
}
password = password.replace(/\r?\n$/, "");
if (password.length < 12 || password.length > 256 || /[\r\n]/.test(password)) {
  throw new Error("Use a password of 12 to 256 characters on one line.");
}
process.stdout.write(await makeVerifier(password));
