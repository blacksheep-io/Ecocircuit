import {createHash} from "node:crypto";
import {readFile,readdir} from "node:fs/promises";
import {join} from "node:path";

const checksumOf = text => createHash("sha256").update(text).digest("hex");

/** Schema changes run during startup only. Each file and its checksum commit together. */
export async function applyMigrations(db,directory){
  const names=(await readdir(directory)).filter(name=>name.endsWith(".sql")).sort();
  if(!names.length)throw new Error("The portable application is missing its SQL migrations.");
  if(names.some(name=>!/^\d+_[a-z0-9_-]+\.sql$/i.test(name)))throw new Error("A migration filename is invalid.");
  const sources=await Promise.all(names.map(async name=>{
    const original=await readFile(join(directory,name),"utf8");
    const sql=original.replaceAll("\r\n","\n");
    const checksum=checksumOf(sql);
    // Old releases hashed checkout bytes. Git can convert the same migration
    // to CRLF on Windows. Keep verifying the complete SQL in either spelling.
    const checksums=new Set([checksum,checksumOf(original),checksumOf(sql.replaceAll("\n","\r\n"))]);
    return {name,sql,checksum,checksums};
  }));
  await db.prepare("CREATE TABLE IF NOT EXISTS __ecocircuit_portable_migrations (name TEXT PRIMARY KEY NOT NULL, checksum TEXT NOT NULL, applied_at TEXT NOT NULL)").run();
  const applied=(await db.prepare("SELECT name,checksum FROM __ecocircuit_portable_migrations ORDER BY name").all()).results;
  for(const entry of applied){const source=sources.find(value=>value.name===entry.name);if(!source||!source.checksums.has(entry.checksum))throw new Error(`Migration integrity mismatch: ${entry.name}. Applied migrations must remain unchanged.`);}
  const pending=sources.filter(source=>!applied.some(entry=>entry.name===source.name));
  for(const source of pending){
    const statements=source.sql.split(/-->\s*statement-breakpoint\s*/).map(sql=>sql.trim()).filter(Boolean);
    if(!statements.length)throw new Error(`Migration is empty: ${source.name}.`);
    await db.batch([...statements.map(sql=>db.prepare(sql)),db.prepare("INSERT INTO __ecocircuit_portable_migrations (name,checksum,applied_at) VALUES (?,?,?)").bind(source.name,source.checksum,new Date().toISOString())]);
  }
  return {applied:pending.map(source=>source.name),total:sources.length};
}
