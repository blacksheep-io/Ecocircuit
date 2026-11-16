import EcoCircuit from "../../components/ecocircuit";
import { notFound } from "next/navigation";
import { isApplicationView } from "../../components/routes";

export default async function Page({ params }: { params: Promise<{ slug: string[] }> }) {
  const { slug } = await params;
  if (slug.length !== 1 || !isApplicationView(slug[0])) notFound();
  return <EcoCircuit initialView={slug[0] || "home"} />;
}
