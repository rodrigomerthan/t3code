/* oxlint-disable t3code/no-untranslated-copy -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { randomUUID } from "../../lib/utils";
import passhubLogo from "../../assets/painel/passhub.svg";
import ecclesiaLogo from "../../assets/painel/ecclesia.svg";
import quadroLogo from "../../assets/painel/quadro.svg";

export type PainelProjectKey = "passhub" | "ecclesia" | "quadro";

export interface PainelProjectConfig {
  readonly key: PainelProjectKey;
  readonly name: string;
  readonly subtitle: string;
  readonly logo: string;
  /** Basename of the T3 project's workspace root that this board opens threads in. */
  readonly workspaceBasename: string;
  /** Extra context put at the top of every prompt started from this board. */
  readonly promptContext: string | null;
  /** Blurred blobs behind the card, as CSS colors. */
  readonly blobs: readonly [string, string, string];
  readonly base: string;
  readonly accent: string;
  /** What the board's groups are called: frentes (big projects) or clientes. */
  readonly group: {
    readonly singular: string;
    readonly plural: string;
    readonly article: "a" | "o";
  };
  /** Bucket for tasks outside any group. */
  readonly ungroupedLabel: string;
  readonly tags: readonly PainelTagId[];
  readonly tabs: readonly PainelTabId[];
  /** Groups created the first time the board opens empty. */
  readonly seedGroups: readonly { readonly name: string; readonly folder: string | null }[];
}

export type PainelTabId = "board" | "clientes" | "agentes";

export const PAINEL_PROJECTS: readonly PainelProjectConfig[] = [
  {
    key: "passhub",
    name: "PassHub",
    subtitle: "Trabalho principal",
    logo: passhubLogo,
    workspaceBasename: "PassHub",
    promptContext: null,
    blobs: ["#202FC3", "#2BB3FF", "#4A2BD9"],
    base: "#0B1036",
    accent: "#5B7CFF",
    group: { singular: "Frente", plural: "Frentes", article: "a" },
    ungroupedLabel: "Dia a dia",
    tags: ["marketing", "tech", "alan", "luisa", "outros"],
    tabs: ["board"],
    seedGroups: [],
  },
  {
    key: "ecclesia",
    name: "Ecclesia",
    subtitle: "Canal",
    logo: ecclesiaLogo,
    workspaceBasename: "canais",
    promptContext: "Projeto: canal Ecclesia (pasta canais/ecclesia).",
    blobs: ["#7A2A30", "#C9A24A", "#4A1420"],
    base: "#1E0A0D",
    accent: "#E0B95C",
    group: { singular: "Frente", plural: "Frentes", article: "a" },
    ungroupedLabel: "Dia a dia",
    tags: [],
    tabs: ["board", "agentes"],
    seedGroups: [],
  },
  {
    key: "quadro",
    name: "Quadro",
    subtitle: "Canais B2B",
    logo: quadroLogo,
    workspaceBasename: "Quadro",
    promptContext: null,
    blobs: ["#FF3B30", "#FF9F0A", "#3A3A3C"],
    base: "#141414",
    accent: "#FF5A4F",
    group: { singular: "Cliente", plural: "Clientes", article: "o" },
    ungroupedLabel: "Interno",
    tags: [],
    tabs: ["board", "clientes"],
    seedGroups: [
      { name: "Contabilidade Brasiliense", folder: "fabrica/clientes/contabilidade-brasiliense" },
    ],
  },
];

export function findPainelProject(key: string): PainelProjectConfig | null {
  return PAINEL_PROJECTS.find((project) => project.key === key) ?? null;
}

export const PAINEL_COLUMNS = [
  { id: "todo", label: "A fazer" },
  { id: "doing", label: "Fazendo" },
  { id: "hold", label: "On hold" },
  { id: "done", label: "Feito" },
] as const;
export type PainelColumnId = (typeof PAINEL_COLUMNS)[number]["id"];

export const PAINEL_TAGS = [
  { id: "marketing", label: "Marketing", color: "#E879F9" },
  { id: "tech", label: "Tech", color: "#38BDF8" },
  { id: "alan", label: "Alan", color: "#FBBF24" },
  { id: "luisa", label: "Luisa", color: "#F472B6" },
  { id: "outros", label: "Outros", color: "#A3A3A3" },
] as const;
export type PainelTagId = (typeof PAINEL_TAGS)[number]["id"];

export const FRENTE_COLORS = [
  "#60A5FA",
  "#F472B6",
  "#34D399",
  "#FBBF24",
  "#A78BFA",
  "#F87171",
  "#2DD4BF",
  "#FB923C",
] as const;

/** Color of the bucket for tasks without a group ("Dia a dia", "Interno"). */
export const DIA_A_DIA_COLOR = "#94A3B8";

export function projectTags(config: PainelProjectConfig) {
  return PAINEL_TAGS.filter((tag) => config.tags.includes(tag.id));
}

export interface PainelFrente {
  readonly id: string;
  readonly name: string;
  readonly color: string;
  readonly createdAt: string;
  /** Folder of this client or frente, relative to the project root; goes into the prompt. */
  readonly folder: string | null;
}

export interface PainelThreadLink {
  readonly environmentId: string;
  readonly threadId: string;
  readonly draftId: string | null;
  readonly createdAt: string;
}

export interface PainelTask {
  readonly id: string;
  readonly title: string;
  readonly notes: string;
  readonly column: PainelColumnId;
  readonly frenteId: string | null;
  readonly tags: readonly PainelTagId[];
  readonly holdReason: string;
  readonly threads: readonly PainelThreadLink[];
  readonly createdAt: string;
  readonly updatedAt: string;
  /** Sort key inside a column; lower first. */
  readonly order: number;
}

export interface PainelProjectData {
  readonly frentes: readonly PainelFrente[];
  readonly tasks: readonly PainelTask[];
  /** The config's seed groups were added once; deleting them later must not bring them back. */
  readonly seeded: boolean;
}

export interface PainelData {
  readonly version: 1;
  readonly projects: Readonly<Record<PainelProjectKey, PainelProjectData>>;
}

const EMPTY_PROJECT: PainelProjectData = { frentes: [], tasks: [], seeded: false };

export const EMPTY_PAINEL_DATA: PainelData = {
  version: 1,
  projects: { passhub: EMPTY_PROJECT, ecclesia: EMPTY_PROJECT, quadro: EMPTY_PROJECT },
};

const COLUMN_IDS = new Set<string>(PAINEL_COLUMNS.map((column) => column.id));
const TAG_IDS = new Set<string>(PAINEL_TAGS.map((tag) => tag.id));

function asRecord(value: unknown): Record<string, unknown> | null {
  return typeof value === "object" && value !== null && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

function asString(value: unknown, fallback = ""): string {
  return typeof value === "string" ? value : fallback;
}

function asArray(value: unknown): readonly unknown[] {
  return Array.isArray(value) ? value : [];
}

function normalizeFrente(value: unknown, index: number): PainelFrente | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const name = asString(record.name).trim();
  if (!id || !name) return null;
  return {
    id,
    name,
    color: asString(record.color, FRENTE_COLORS[index % FRENTE_COLORS.length]),
    createdAt: asString(record.createdAt, new Date(0).toISOString()),
    folder: asString(record.folder) || null,
  };
}

function normalizeThreadLink(value: unknown): PainelThreadLink | null {
  const record = asRecord(value);
  if (!record) return null;
  const environmentId = asString(record.environmentId);
  const threadId = asString(record.threadId);
  if (!environmentId || !threadId) return null;
  const draftId = asString(record.draftId);
  return {
    environmentId,
    threadId,
    draftId: draftId || null,
    createdAt: asString(record.createdAt, new Date(0).toISOString()),
  };
}

function normalizeTask(value: unknown, frenteIds: ReadonlySet<string>): PainelTask | null {
  const record = asRecord(value);
  if (!record) return null;
  const id = asString(record.id);
  const title = asString(record.title).trim();
  if (!id || !title) return null;
  const column = asString(record.column);
  const frenteId = asString(record.frenteId);
  return {
    id,
    title,
    notes: asString(record.notes),
    column: COLUMN_IDS.has(column) ? (column as PainelColumnId) : "todo",
    frenteId: frenteId && frenteIds.has(frenteId) ? frenteId : null,
    tags: asArray(record.tags).filter(
      (tag): tag is PainelTagId => typeof tag === "string" && TAG_IDS.has(tag),
    ),
    holdReason: asString(record.holdReason),
    threads: asArray(record.threads).flatMap((link) => normalizeThreadLink(link) ?? []),
    createdAt: asString(record.createdAt, new Date(0).toISOString()),
    updatedAt: asString(record.updatedAt, new Date(0).toISOString()),
    order: typeof record.order === "number" && Number.isFinite(record.order) ? record.order : 0,
  };
}

function normalizeProject(value: unknown): PainelProjectData {
  const record = asRecord(value);
  if (!record) return EMPTY_PROJECT;
  const frentes = asArray(record.frentes).flatMap(
    (frente, index) => normalizeFrente(frente, index) ?? [],
  );
  const frenteIds = new Set(frentes.map((frente) => frente.id));
  return {
    frentes,
    tasks: asArray(record.tasks).flatMap((task) => normalizeTask(task, frenteIds) ?? []),
    seeded: record.seeded === true,
  };
}

/** Reads a stored board, dropping anything malformed instead of failing the whole page. */
export function parsePainelData(raw: string | null): PainelData {
  return seedPainelData(parseStoredPainelData(raw));
}

function seedPainelData(data: PainelData): PainelData {
  const projects = { ...data.projects };
  let changed = false;
  for (const config of PAINEL_PROJECTS) {
    const project = projects[config.key];
    if (project.seeded || config.seedGroups.length === 0) continue;
    const createdAt = new Date().toISOString();
    const seeds = config.seedGroups
      .filter((seed) => !project.frentes.some((frente) => frente.name === seed.name))
      .map((seed, index) => ({
        id: newPainelId(),
        name: seed.name,
        color: FRENTE_COLORS[(project.frentes.length + index) % FRENTE_COLORS.length]!,
        createdAt,
        folder: seed.folder,
      }));
    projects[config.key] = { ...project, frentes: [...project.frentes, ...seeds], seeded: true };
    changed = true;
  }
  return changed ? { ...data, projects } : data;
}

function parseStoredPainelData(raw: string | null): PainelData {
  if (!raw) return EMPTY_PAINEL_DATA;
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    return EMPTY_PAINEL_DATA;
  }
  const projects = asRecord(asRecord(parsed)?.projects) ?? {};
  return {
    version: 1,
    projects: {
      passhub: normalizeProject(projects.passhub),
      ecclesia: normalizeProject(projects.ecclesia),
      quadro: normalizeProject(projects.quadro),
    },
  };
}

export function newPainelId(): string {
  return randomUUID();
}

export function sortTasks(tasks: readonly PainelTask[]): PainelTask[] {
  return tasks.toSorted((a, b) => a.order - b.order || a.createdAt.localeCompare(b.createdAt));
}

export function frenteProgress(
  tasks: readonly PainelTask[],
  frenteId: string | null,
): { done: number; total: number } {
  const inFrente = tasks.filter((task) => task.frenteId === frenteId);
  return {
    done: inFrente.filter((task) => task.column === "done").length,
    total: inFrente.length,
  };
}

export function buildTaskPrompt(input: {
  readonly project: PainelProjectConfig;
  readonly task: PainelTask;
  readonly frente: PainelFrente | null;
}): string {
  const tagLabels = input.task.tags.map(
    (tagId) => PAINEL_TAGS.find((tag) => tag.id === tagId)?.label ?? tagId,
  );
  const lines = [
    ...(input.project.promptContext ? [input.project.promptContext] : []),
    `Task: ${input.task.title}`,
    `${input.project.group.singular}: ${input.frente?.name ?? input.project.ungroupedLabel}`,
    ...(input.frente?.folder ? [`Pasta: ${input.frente.folder}`] : []),
    ...(tagLabels.length > 0 ? [`Tags: ${tagLabels.join(", ")}`] : []),
    ...(input.task.notes.trim() ? ["", input.task.notes.trim()] : []),
    "",
    "",
  ];
  return lines.join("\n");
}
