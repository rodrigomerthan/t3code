/* oxlint-disable t3code/no-untranslated-copy -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { scopeProjectRef, scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import { useNavigate } from "@tanstack/react-router";
import { useEffect } from "react";

import type { DraftId } from "../../composerDraftStore";
import { useNewThreadHandler } from "../../hooks/useHandleNewThread";
import { readThreadShell, useProjects } from "../../state/entities";
import type { EnvironmentProject } from "@t3tools/client-runtime/state/models";
import { buildThreadRouteParams } from "../../threadRoutes";
import { toastManager } from "../ui/toast";
import {
  buildTaskPrompt,
  type PainelProjectConfig,
  type PainelTask,
  type PainelThreadLink,
} from "./painelModel";
import { usePainelStore } from "./painelStore";

export function usePainelHydration() {
  const hydrated = usePainelStore((state) => state.hydrated);
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- loads the board file from the desktop host once
  useEffect(() => {
    if (!hydrated) usePainelStore.getState().hydrate();
  }, [hydrated]);
}

function workspaceBasename(root: string): string {
  const parts = root.replace(/[\\/]+$/, "").split(/[\\/]/);
  return parts[parts.length - 1] ?? "";
}

export function findT3ProjectFor(
  projects: ReadonlyArray<EnvironmentProject>,
  config: PainelProjectConfig,
): EnvironmentProject | null {
  const wanted = config.workspaceBasename.toLowerCase();
  return (
    projects.find(
      (project) =>
        project.archivedAt == null &&
        workspaceBasename(project.workspaceRoot).toLowerCase() === wanted,
    ) ?? null
  );
}

export function usePainelActions(config: PainelProjectConfig) {
  const projects = useProjects();
  const handleNewThread = useNewThreadHandler();
  const navigate = useNavigate();
  const t3Project = findT3ProjectFor(projects, config);

  const startThread = async (task: PainelTask) => {
    if (!t3Project) {
      toastManager.add({
        type: "error",
        title: `Nenhum projeto do T3 aponta para a pasta "${config.workspaceBasename}".`,
      });
      return;
    }
    const project = usePainelStore.getState().data.projects[config.key];
    const frente = project.frentes.find((candidate) => candidate.id === task.frenteId) ?? null;
    const opened = await handleNewThread(scopeProjectRef(t3Project.environmentId, t3Project.id), {
      prompt: buildTaskPrompt({ project: config, task, frente }),
    });
    if (!opened) return;
    usePainelStore.getState().linkThread(config.key, task.id, {
      environmentId: t3Project.environmentId,
      threadId: opened.threadId,
      draftId: opened.draftId,
    });
  };

  const openThread = (link: PainelThreadLink) => {
    const ref = scopeThreadRef(link.environmentId as EnvironmentId, link.threadId as ThreadId);
    if (readThreadShell(ref) !== null || link.draftId === null) {
      void navigate({ to: "/$environmentId/$threadId", params: buildThreadRouteParams(ref) });
      return;
    }
    void navigate({ to: "/draft/$draftId", params: { draftId: link.draftId as DraftId } });
  };

  return { t3Project, startThread, openThread };
}
