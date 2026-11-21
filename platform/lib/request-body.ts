import {ApiError} from "./api-errors.ts";

export async function boundedBody(request:Request,max:number):Promise<ArrayBuffer> {
  if(Number(request.headers.get("content-length"))>max)throw new ApiError(413,"TOO_LARGE","Request exceeds the size limit.");
  if(!request.body)return new ArrayBuffer(0);
  const reader=request.body.getReader(),chunks:Uint8Array[]=[];let size=0;
  while(true){const {value,done}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw new ApiError(413,"TOO_LARGE","Request exceeds the size limit.");}chunks.push(value);}
  const result=new Uint8Array(size);let offset=0;for(const chunk of chunks){result.set(chunk,offset);offset+=chunk.length;}return result.buffer;
}
export async function bodyJson(request:Request):Promise<Record<string,unknown>> {
  if(!request.headers.get("content-type")?.startsWith("application/json"))throw new ApiError(415,"CONTENT_TYPE","Use application/json.");
  let value:unknown;
  try{value=JSON.parse(new TextDecoder().decode(await boundedBody(request,65536)));}catch(error){if(error instanceof ApiError)throw error;throw new ApiError(400,"INVALID_JSON","Request body is not valid JSON.");}
  if(!value||typeof value!=="object"||Array.isArray(value))throw new ApiError(422,"VALIDATION","Expected a JSON object.");
  return value as Record<string,unknown>;
}
