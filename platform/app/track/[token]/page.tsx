import type {Metadata} from "next";
import {notFound} from "next/navigation";
import {TrackingPage} from "../../../components/tracking-page";

export const metadata:Metadata={title:"Recorded journey — EcoCircuit",robots:{index:false,follow:false}};
export default async function TrackRecordPage({params}:{params:Promise<{token:string}>}) {
  const {token}=await params;
  if(!/^[a-f0-9]{64}$/i.test(token))notFound();
  return <TrackingPage key={token.toLowerCase()} token={token.toLowerCase()}/>;
}
