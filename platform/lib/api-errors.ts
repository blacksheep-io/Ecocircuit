/** Shared safe application errors used by the API and domain modules. */
export class ApiError extends Error {
  status:number;
  code:string;
  fields?:Record<string,string>;
  constructor(status:number, code:string, message:string, fields?:Record<string,string>) {
    super(message);
    this.name="ApiError";
    this.status=status;
    this.code=code;
    this.fields=fields;
  }
}
