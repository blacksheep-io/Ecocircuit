export class ApiError extends Error {
  fields?: Record<string,string>;
  constructor(message:string,fields?:Record<string,string>) {super(message);this.name="ApiError";this.fields=fields;}
}
export async function api<T>(path:string, options:RequestInit={}):Promise<T> {
  const headers=new Headers(options.headers);
  if(typeof options.body==="string"&&!headers.has("Content-Type"))headers.set("Content-Type","application/json");
  let response:Response;
  try {
    response = await fetch(`/api${path}`,{...options,headers,cache:"no-store"});
  } catch(error) {
    if (options.signal?.aborted || (error instanceof Error && error.name==="AbortError")) throw error;
    throw new ApiError("We couldn’t reach EcoCircuit. Check your connection, then try again.");
  }
  const payload = await response.json().catch(()=>null) as {data?:T;error?:{message?:string;fields?:Record<string,string>}}|null;
  if (!response.ok) throw new ApiError(payload?.error?.message || `Request failed (${response.status}). Please try again.`,payload?.error?.fields);
  if (!payload || !Object.prototype.hasOwnProperty.call(payload,"data")) throw new ApiError("The server returned an incomplete response. Refresh your workspace before trying the action again.");
  return payload?.data as T;
}
export const json = (method:string,body:unknown) => ({method,body:JSON.stringify(body)});
