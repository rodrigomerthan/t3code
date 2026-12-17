import { createFileRoute, Navigate } from "@tanstack/react-router";

import { PainelBoard } from "../components/painel/PainelBoard";
import { findPainelProject } from "../components/painel/painelModel";

function PainelProjectRoute() {
  const { projectKey } = Route.useParams();
  const config = findPainelProject(projectKey);
  if (!config) return <Navigate to="/" replace />;
  return <PainelBoard key={config.key} config={config} />;
}

export const Route = createFileRoute("/_chat/painel/$projectKey")({
  component: PainelProjectRoute,
});
