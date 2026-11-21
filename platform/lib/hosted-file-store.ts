import {Buffer} from "node:buffer";
import type {Bucket, Database} from "./api";

const MAX_BYTES = 5 * 1024 * 1024;
const CHUNK_BYTES = 384 * 1024;

/** Private, immutable application object keys. Metadata and authorization
 * belong to the submission/trace routes, just as they do for R2. */
export function hostedFileStore(db: Database): Bucket {
  return {
    async put(key, value) {
      if (!value.byteLength || value.byteLength > MAX_BYTES) throw new Error("Invalid private image size.");
      const bytes = Buffer.from(value);
      const insert = db.prepare("INSERT INTO hosted_file_chunks (object_key,part,encoded) VALUES (?,?,?)");
      const chunks = [];
      for (let start = 0; start < bytes.length; start += CHUNK_BYTES) {
        // D1's binding serializes binary parameters as JSON arrays of numbers.
        // Base64 keeps the whole atomic batch bounded even for a 5 MiB image.
        chunks.push(insert.bind(key, chunks.length, bytes.toString("base64", start, Math.min(start + CHUNK_BYTES, bytes.length))));
      }
      await db.batch(chunks);
    },
    async get(key) {
      const summary = await db.prepare("SELECT COUNT(*) AS total FROM hosted_file_chunks WHERE object_key=?")
        .bind(key).first<{total:number}>();
      if (!summary?.total) return null;
      const total = summary.total;
      const read = db.prepare("SELECT encoded FROM hosted_file_chunks WHERE object_key=? AND part=?");
      let part = 0;
      return {body:new ReadableStream<Uint8Array>({
        async pull(controller) {
          const chunk = await read.bind(key, part).first<{encoded:string}>();
          if (!chunk) throw new Error("Private image is incomplete.");
          controller.enqueue(Buffer.from(chunk.encoded,"base64"));
          if (++part === total) controller.close();
        },
      })};
    },
    async delete(key) {
      await db.prepare("DELETE FROM hosted_file_chunks WHERE object_key=?").bind(key).run();
    },
  };
}
