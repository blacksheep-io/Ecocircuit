import Link from "next/link";
import { ArrowLeft, MapPin, Recycle } from "lucide-react";
import {ThemeControl} from "../components/theme-control";
import { Brand } from "../components/ui";

export default function NotFound() {
  return <div className="public-shell"><header className="public-header"><Brand/><ThemeControl placement="standalone"/></header><main className="public-content signin-page"><span className="signin-icon"><Recycle size={44} strokeWidth={1.2}/></span><span className="eyebrow">404 · LET’S FIND A BETTER ROUTE</span><h1>This path ends.<br/>The loop goes on.</h1><p>The page may have moved, or the address may be incomplete.<br/>There’s a responsible next step waiting for you.</p><div className="button-group"><Link className="button button-primary" href="/"><ArrowLeft size={17}/>Back to home</Link><Link className="button button-outline" href="/centers"><MapPin size={17}/>Collection network</Link></div></main></div>;
}
