import type {Submission} from "./contracts";

export const TRACE_KINDS=["transport","received","inspection","decision","destination"] as const;
export type TraceKind=typeof TRACE_KINDS[number];
export type TrackedDevice={id:string;submissionId:string;publicToken:string;label:string;serialNumber:string;createdBy:string;createdAt:string};
export type TraceEvent={id:string;deviceId:string|null;kind:string;label:string;status:string;actorName:string|null;facilityName:string|null;note:string;occurredAt:string;recordedAt:string;provenance:"recorded"|"audit"|"legacy";evidence:{id:string;url:string;mime:string;size:number}[];canAddEvidence:boolean};
export type PrivateTrace={
  scope:"private";
  batch:{submissionId:string;batchCode:string;publicToken:string;publicEnabled:boolean;createdAt:string};
  submission:Submission;
  devices:TrackedDevice[];
  selectedDeviceId:string|null;
  events:TraceEvent[];
  eventPage:{page:number;limit:number;total:number};
  facilities:{id:string;name:string;allowedEventKinds:TraceKind[]}[];
  permissions:{manageSharing:boolean;addDevice:boolean;recordEvent:boolean;allowedEventKinds:TraceKind[]};
};
export type PublicTrace={
  scope:"public";
  batchCode:string;
  status:string;
  category:string;
  quantity:number;
  individuallyTracked:boolean;
  events:{kind:string;label:string;occurredAt:string;provenance:"recorded"|"audit"|"legacy"}[];
  eventPage:{page:number;limit:number;total:number};
};
export type TrackingResult=PrivateTrace|PublicTrace;
