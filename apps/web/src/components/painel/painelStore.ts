import { create } from "zustand";

import { readLocalApi } from "../../localApi";
import {
  PAINEL_PROJECTS,
  FRENTE_COLORS,
  newPainelId,
  parsePainelData,
  type PainelColumnId,
  type PainelData,
  type PainelFrente,
  type PainelProjectData,
  type PainelProjectKey,
  type PainelTask,
  type PainelThreadLink,
} from "./painelModel";

type TaskPatch = Partial<
  Pick<PainelTask, "title" | "notes" | "column" | "frenteId" | "tags" | "holdReason">
>;

interface PainelState {
  readonly data: PainelData;
  readonly hydrated: boolean;
  readonly hydrate: () => void;
  readonly addFrente: (
    project: PainelProjectKey,
    name: string,
    folder?: string | null,
  ) => PainelFrente | null;
  readonly updateFrente: (
    project: PainelProjectKey,
    frenteId: string,
    patch: Partial<Pick<PainelFrente, "name" | "color" | "folder">>,
  ) => void;
  /** Deleting a frente keeps its tasks; they move to "Dia a dia". */
  readonly deleteFrente: (project: PainelProjectKey, frenteId: string) => void;
  readonly addTask: (
    project: PainelProjectKey,
    input: { title: string; frenteId: string | null; column?: PainelColumnId },
  ) => PainelTask | null;
  readonly updateTask: (project: PainelProjectKey, taskId: string, patch: TaskPatch) => void;
  readonly moveTask: (
    project: PainelProjectKey,
    taskId: string,
    column: PainelColumnId,
    beforeTaskId: string | null,
  ) => void;
  readonly deleteTask: (project: PainelProjectKey, taskId: string) => void;
  readonly linkThread: (
    project: PainelProjectKey,
    taskId: string,
    link: Omit<PainelThreadLink, "createdAt">,
  ) => void;
  readonly unlinkThread: (project: PainelProjectKey, taskId: string, threadId: string) => void;
}

const SAVE_DELAY_MS = 250;
let saveTimer: ReturnType<typeof setTimeout> | null = null;
let pendingSave: PainelData | null = null;

function flushSave() {
  saveTimer = null;
  const data = pendingSave;
  pendingSave = null;
  if (data === null) return;
  void readLocalApi()
    ?.persistence.setPainelData(JSON.stringify(data, null, 2))
    .catch((error: unknown) => {
      console.error("Painel: não foi possível salvar o quadro", error);
    });
}

function scheduleSave(data: PainelData) {
  pendingSave = data;
  if (saveTimer !== null) return;
  saveTimer = setTimeout(flushSave, SAVE_DELAY_MS);
}

if (typeof window !== "undefined") {
  window.addEventListener("beforeunload", () => {
    if (saveTimer !== null) {
      clearTimeout(saveTimer);
      flushSave();
    }
  });
}

const now = () => new Date().toISOString();

function parsedSeeded(raw: string | null, project: PainelProjectKey): boolean {
  try {
    return JSON.parse(raw ?? "{}")?.projects?.[project]?.seeded === true;
  } catch {
    return false;
  }
}

export const usePainelStore = create<PainelState>()((set, get) => {
  const updateProject = (
    project: PainelProjectKey,
    update: (current: PainelProjectData) => PainelProjectData,
  ) => {
    const data = get().data;
    const next: PainelData = {
      ...data,
      projects: { ...data.projects, [project]: update(data.projects[project]) },
    };
    set({ data: next });
    scheduleSave(next);
  };
  const updateTasks = (
    project: PainelProjectKey,
    update: (tasks: readonly PainelTask[]) => readonly PainelTask[],
  ) => updateProject(project, (current) => ({ ...current, tasks: update(current.tasks) }));

  return {
    data: parsePainelData(null),
    hydrated: false,
    hydrate: () => {
      if (get().hydrated) return;
      set({ hydrated: true });
      const api = readLocalApi();
      if (!api) return;
      void api.persistence
        .getPainelData()
        .then((raw) => {
          // Edits made before the file finished loading would be lost, so they win.
          if (pendingSave !== null) return;
          const data = parsePainelData(raw);
          set({ data });
          // Seeds added on load are saved at once, so a deleted seed stays deleted.
          if (
            PAINEL_PROJECTS.some(
              (config) => config.seedGroups.length > 0 && !parsedSeeded(raw, config.key),
            )
          )
            scheduleSave(data);
        })
        .catch((error: unknown) => {
          console.error("Painel: não foi possível ler o quadro", error);
        });
    },
    addFrente: (project, name, folder = null) => {
      const trimmed = name.trim();
      if (!trimmed) return null;
      const existing = get().data.projects[project].frentes;
      const frente: PainelFrente = {
        id: newPainelId(),
        name: trimmed,
        color: FRENTE_COLORS[existing.length % FRENTE_COLORS.length]!,
        createdAt: now(),
        folder: folder?.trim() || null,
      };
      updateProject(project, (current) => ({
        ...current,
        frentes: [...current.frentes, frente],
      }));
      return frente;
    },
    updateFrente: (project, frenteId, patch) => {
      updateProject(project, (current) => ({
        ...current,
        frentes: current.frentes.map((frente) =>
          frente.id === frenteId
            ? {
                ...frente,
                ...(patch.name?.trim() ? { name: patch.name.trim() } : {}),
                ...(patch.color ? { color: patch.color } : {}),
                ...(patch.folder !== undefined ? { folder: patch.folder?.trim() || null } : {}),
              }
            : frente,
        ),
      }));
    },
    deleteFrente: (project, frenteId) => {
      updateProject(project, (current) => ({
        ...current,
        frentes: current.frentes.filter((frente) => frente.id !== frenteId),
        tasks: current.tasks.map((task) =>
          task.frenteId === frenteId ? { ...task, frenteId: null, updatedAt: now() } : task,
        ),
      }));
    },
    addTask: (project, input) => {
      const title = input.title.trim();
      if (!title) return null;
      const column = input.column ?? "todo";
      const tasks = get().data.projects[project].tasks;
      const firstOrder = Math.min(
        0,
        ...tasks.filter((task) => task.column === column).map((task) => task.order),
      );
      const createdAt = now();
      const task: PainelTask = {
        id: newPainelId(),
        title,
        notes: "",
        column,
        frenteId: input.frenteId,
        tags: [],
        holdReason: "",
        threads: [],
        createdAt,
        updatedAt: createdAt,
        order: firstOrder - 1,
      };
      updateTasks(project, (current) => [...current, task]);
      return task;
    },
    updateTask: (project, taskId, patch) => {
      updateTasks(project, (tasks) =>
        tasks.map((task) => (task.id === taskId ? { ...task, ...patch, updatedAt: now() } : task)),
      );
    },
    moveTask: (project, taskId, column, beforeTaskId) => {
      updateTasks(project, (tasks) => {
        const moving = tasks.find((task) => task.id === taskId);
        if (!moving) return tasks;
        const target = tasks
          .filter((task) => task.column === column && task.id !== taskId)
          .toSorted((a, b) => a.order - b.order);
        const index = beforeTaskId
          ? target.findIndex((task) => task.id === beforeTaskId)
          : target.length;
        const ordered = [...target];
        ordered.splice(index === -1 ? target.length : index, 0, {
          ...moving,
          column,
          updatedAt: now(),
        });
        const orders = new Map(ordered.map((task, position) => [task.id, position]));
        return tasks.map((task) => {
          const order = orders.get(task.id);
          if (order === undefined) return task;
          return task.id === taskId
            ? { ...task, column, order, updatedAt: now() }
            : { ...task, order };
        });
      });
    },
    deleteTask: (project, taskId) => {
      updateTasks(project, (tasks) => tasks.filter((task) => task.id !== taskId));
    },
    linkThread: (project, taskId, link) => {
      updateTasks(project, (tasks) =>
        tasks.map((task) => {
          // A thread belongs to one task: an unsent draft can be handed to the next task.
          const others = task.threads.filter((existing) => existing.threadId !== link.threadId);
          if (task.id !== taskId) {
            return others.length === task.threads.length ? task : { ...task, threads: others };
          }
          return {
            ...task,
            threads: [{ ...link, createdAt: now() }, ...others],
            column: task.column === "todo" ? "doing" : task.column,
            updatedAt: now(),
          };
        }),
      );
    },
    unlinkThread: (project, taskId, threadId) => {
      updateTasks(project, (tasks) =>
        tasks.map((task) =>
          task.id === taskId
            ? { ...task, threads: task.threads.filter((link) => link.threadId !== threadId) }
            : task,
        ),
      );
    },
  };
});

export function usePainelProject(project: PainelProjectKey): PainelProjectData {
  return usePainelStore((state) => state.data.projects[project]);
}
