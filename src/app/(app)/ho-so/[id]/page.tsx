import { requireActor } from "@/lib/auth";
import { guard } from "@/lib/page";
import { getEvaluationView } from "@/server/services/evaluations";
import EvaluationForm from "./form";

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const a = await guard(requireActor());
  const view = await guard(getEvaluationView(a, (await params).id));
  return <EvaluationForm view={JSON.parse(JSON.stringify(view))} />;
}
