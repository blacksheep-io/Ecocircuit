import {ApiError} from "./api-errors.ts";
export function validateEvidenceImage(buffer:ArrayBuffer,contentType:string|null):string {
  const mime=contentType?.split(";")[0],bytes=new Uint8Array(buffer);
  if(!mime||!["image/jpeg","image/png","image/webp"].includes(mime))throw new ApiError(415,"CONTENT_TYPE","Upload JPEG, PNG, or WebP images.");
  const png=bytes.length>=24&&[137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
  const jpeg=bytes.length>=12&&bytes[0]===255&&bytes[1]===216&&bytes[2]===255;
  const webp=bytes.length>=16&&String.fromCharCode(...bytes.slice(0,4))==="RIFF"&&String.fromCharCode(...bytes.slice(8,12))==="WEBP";
  if(!((mime==="image/png"&&png)||(mime==="image/jpeg"&&jpeg)||(mime==="image/webp"&&webp)))throw new ApiError(422,"INVALID_IMAGE","The image signature does not match its declared file type.");
  return mime;
}
