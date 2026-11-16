"use client";
import Link from "next/link";
import { ArrowLeft, RefreshCw } from "lucide-react";
import {ThemeControl} from "../components/theme-control";
import { Brand, Notice } from "../components/ui";

export default function ErrorPage({reset}:{error:Error & {digest?:string};reset:()=>void}) {
  return <div className="public-shell"><header className="public-header"><Brand/><ThemeControl placement="standalone"/></header><main className="public-content signin-page"><span className="eyebrow">A PAUSE IN THE JOURNEY</span><h1>Let’s get you<br/>back in the loop.</h1><Notice error>This page couldn’t finish loading. Refresh your workspace before retrying an action that saves changes.</Notice><div className="button-group"><button className="button button-primary" onClick={reset}><RefreshCw size={17}/>Try loading again</button><Link className="button button-outline" href="/"><ArrowLeft size={17}/>Return home</Link></div></main></div>;
}
