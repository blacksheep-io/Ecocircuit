import type {Metadata} from "next";
import {TrackingPage} from "../../components/tracking-page";

export const metadata:Metadata={title:"Track a journey — EcoCircuit",robots:{index:false,follow:false}};
export default function TrackPage(){return <TrackingPage/>;}
