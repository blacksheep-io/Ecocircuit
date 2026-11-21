import qrcode from "qrcode-generator";

/** Local, dependency-backed QR encoding; no image or tracking service receives the URL. */
export function qrSvgDataUrl(text:string):string {
  if(!text||text.length>2048)throw new Error("Tracking label must contain 1–2048 characters.");
  // URLs/tokens are ASCII. Percent-encode any non-ASCII URL characters before use.
  const code=qrcode(0,"M");code.addData(text);code.make();
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(code.createSvgTag({cellSize:4,margin:16,scalable:true}));
}
