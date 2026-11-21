import assert from "node:assert/strict";
import {test} from "node:test";
import {qrSvgDataUrl} from "../lib/qr.ts";

test("QR labels encode tracking URLs locally with a quiet zone and no markup interpolation",()=>{
  const label=qrSvgDataUrl("http://127.0.0.1:4317/track/"+"a".repeat(64));
  assert.match(label,/^data:image\/svg\+xml;charset=utf-8,/);
  const svg=decodeURIComponent(label.split(",").slice(1).join(","));
  assert.match(svg,/<svg/);assert.match(svg,/<path/);assert.match(svg,/viewBox=/);
  assert.doesNotMatch(svg,/<script|https?:\/\/127|onload|foreignObject/);
  assert.equal(qrSvgDataUrl("test"),qrSvgDataUrl("test"));
  assert.notEqual(qrSvgDataUrl("test"),qrSvgDataUrl("other"));
  assert.throws(()=>qrSvgDataUrl(""));assert.throws(()=>qrSvgDataUrl("a".repeat(2049)));
});
