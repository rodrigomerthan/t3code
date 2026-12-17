/* oxlint-disable t3code/no-untranslated-copy, shadcn/no-restyle, t3code/no-outset-state-indicators -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { useNavigate } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  ChevronDownIcon,
  ChevronRightIcon,
  MessageSquareIcon,
  PauseCircleIcon,
  PencilIcon,
  PlusIcon,
  Rows3Icon,
  SquareTerminalIcon,
} from "lucide-react";
import { useState, type DragEvent } from "react";

import { isElectron } from "../../env";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import { Input } from "../ui/input";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { PainelBackdrop } from "./PainelHome";
import { PainelFrenteDialog } from "./PainelFrenteDialog";
import { PainelAgentes } from "./PainelAgentes";
import { PainelClientes } from "./PainelClientes";
import { PainelTaskDialog } from "./PainelTaskDialog";
import {
  DIA_A_DIA_COLOR,
  frenteProgress,
  PAINEL_COLUMNS,
  PAINEL_TAGS,
  projectTags,
  sortTasks,
  type PainelColumnId,
  type PainelFrente,
  type PainelProjectConfig,
  type PainelTabId,
  type PainelTagId,
  type PainelTask,
} from "./painelModel";
import { usePainelProject, usePainelStore } from "./painelStore";
import { usePainelActions, usePainelHydration } from "./usePainelActions";

type FrenteFilter = { kind: "all" } | { kind: "frente"; frenteId: string | null };

const TAB_LABELS: Record<PainelTabId, string> = {
  board: "Kanban",
  clientes: "Clientes",
  agentes: "Agentes ao vivo",
};

const DRAG_MIME = "application/x-painel-task";

const COLUMN_ACCENTS: Record<PainelColumnId, string> = {
  todo: "#94A3B8",
  doing: "#60A5FA",
  hold: "#FBBF24",
  done: "#34D399",
};

function readDraggedTaskId(event: DragEvent): string | null {
  const id = event.dataTransfer.getData(DRAG_MIME);
  return id || null;
}

function FrenteChip({
  label,
  color,
  progress,
  active,
  onClick,
}: {
  readonly label: string;
  readonly color: string | null;
  readonly progress: { done: number; total: number } | null;
  readonly active: boolean;
  readonly onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        "flex shrink-0 cursor-pointer items-center gap-2 rounded-full border px-3 py-1 text-sm transition-colors",
        active
          ? "border-foreground/40 bg-accent text-foreground"
          : "border-border text-muted-foreground hover:bg-accent/60 hover:text-foreground",
      )}
    >
      {color ? <span className="size-2 rounded-full" style={{ backgroundColor: color }} /> : null}
      <span className="font-medium">{label}</span>
      {progress && progress.total > 0 ? (
        <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <span className="relative h-1 w-10 overflow-hidden rounded-full bg-muted">
            <span
              className="absolute inset-y-0 left-0 rounded-full"
              style={{
                width: `${(progress.done / progress.total) * 100}%`,
                backgroundColor: color ?? "currentColor",
              }}
            />
          </span>
          {progress.done}/{progress.total}
        </span>
      ) : null}
    </button>
  );
}

function TaskCard({
  task,
  frente,
  showFrente,
  ungroupedLabel,
  onOpen,
  onStartThread,
  onDropBefore,
}: {
  readonly task: PainelTask;
  readonly frente: PainelFrente | null;
  readonly showFrente: boolean;
  readonly ungroupedLabel: string;
  readonly onOpen: () => void;
  readonly onStartThread: () => void;
  readonly onDropBefore: (taskId: string) => void;
}) {
  const [dropTarget, setDropTarget] = useState(false);
  return (
    <div
      role="button"
      tabIndex={0}
      draggable
      onDragStart={(event) => {
        event.dataTransfer.setData(DRAG_MIME, task.id);
        event.dataTransfer.effectAllowed = "move";
      }}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
        event.preventDefault();
        setDropTarget(true);
      }}
      onDragLeave={() => setDropTarget(false)}
      onDrop={(event) => {
        setDropTarget(false);
        const draggedId = readDraggedTaskId(event);
        if (!draggedId || draggedId === task.id) return;
        event.preventDefault();
        event.stopPropagation();
        onDropBefore(draggedId);
      }}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className={cn(
        "group/card relative flex cursor-pointer flex-col gap-2 rounded-xl border bg-card p-3 text-left shadow-xs outline-none transition-colors hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring",
        dropTarget &&
          "before:absolute before:inset-x-2 before:-top-1.5 before:h-0.5 before:rounded-full before:bg-primary",
        task.column === "done" && "opacity-70",
      )}
    >
      <div className="flex items-start gap-2">
        <span
          className={cn(
            "min-w-0 flex-1 text-sm leading-snug font-medium break-words",
            task.column === "done" && "line-through decoration-muted-foreground/60",
          )}
        >
          {task.title}
        </span>
        <Button
          size="icon-xs"
          variant="ghost"
          title="Abrir no Claude"
          aria-label="Abrir no Claude"
          className="-mt-0.5 -mr-1 opacity-0 group-hover/card:opacity-100 focus-visible:opacity-100"
          onClick={(event) => {
            event.stopPropagation();
            onStartThread();
          }}
        >
          <SquareTerminalIcon />
        </Button>
      </div>
      {task.column === "hold" && task.holdReason.trim() ? (
        <span className="flex items-center gap-1.5 text-xs text-warning-foreground">
          <PauseCircleIcon className="size-3.5 shrink-0" />
          <span className="min-w-0 truncate">{task.holdReason}</span>
        </span>
      ) : null}
      {showFrente || task.tags.length > 0 || task.threads.length > 0 ? (
        <div className="flex flex-wrap items-center gap-1.5 text-2xs">
          {showFrente ? (
            <span className="flex items-center gap-1 rounded-full bg-muted px-2 py-0.5 text-muted-foreground">
              <span
                className="size-1.5 rounded-full"
                style={{ backgroundColor: frente?.color ?? DIA_A_DIA_COLOR }}
              />
              {frente?.name ?? ungroupedLabel}
            </span>
          ) : null}
          {task.tags.map((tagId) => {
            const tag = PAINEL_TAGS.find((candidate) => candidate.id === tagId);
            if (!tag) return null;
            return (
              <span
                key={tag.id}
                className="rounded-full px-2 py-0.5 font-medium"
                style={{ backgroundColor: `${tag.color}26`, color: tag.color }}
              >
                {tag.label}
              </span>
            );
          })}
          {task.threads.length > 0 ? (
            <span className="ml-auto flex items-center gap-1 text-muted-foreground">
              <MessageSquareIcon className="size-3" />
              {task.threads.length}
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function NewTaskInput({ onAdd }: { readonly onAdd: (title: string) => void }) {
  const [value, setValue] = useState("");
  return (
    <Input
      size="sm"
      value={value}
      placeholder="+ Nova task (Enter)"
      className="bg-transparent"
      onChange={(event) => setValue(event.target.value)}
      onKeyDown={(event) => {
        if (event.key === "Enter" && value.trim()) {
          onAdd(value);
          setValue("");
        }
        if (event.key === "Escape") setValue("");
      }}
    />
  );
}

function BoardColumn({
  columnId,
  label,
  tasks,
  frentesById,
  showFrente,
  ungroupedLabel,
  compact,
  onDropTask,
  onOpenTask,
  onStartThread,
  onAddTask,
}: {
  readonly columnId: PainelColumnId;
  readonly label: string;
  readonly tasks: readonly PainelTask[];
  readonly frentesById: ReadonlyMap<string, PainelFrente>;
  readonly showFrente: boolean;
  readonly ungroupedLabel: string;
  readonly compact: boolean;
  readonly onDropTask: (taskId: string, beforeTaskId: string | null) => void;
  readonly onOpenTask: (taskId: string) => void;
  readonly onStartThread: (task: PainelTask) => void;
  readonly onAddTask: ((title: string) => void) | null;
}) {
  const [dragOver, setDragOver] = useState(false);
  return (
    <section
      aria-label={label}
      onDragOver={(event) => {
        if (!event.dataTransfer.types.includes(DRAG_MIME)) return;
        event.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false);
      }}
      onDrop={(event) => {
        setDragOver(false);
        const taskId = readDraggedTaskId(event);
        if (!taskId) return;
        event.preventDefault();
        onDropTask(taskId, null);
      }}
      className={cn(
        "flex min-h-0 min-w-0 flex-1 flex-col rounded-2xl border border-transparent bg-muted/40 transition-colors",
        compact ? "min-h-24" : "",
        dragOver && "border-primary/40 bg-primary/5",
      )}
    >
      {compact ? null : (
        <header className="flex items-center gap-2 px-3 pt-3 pb-2">
          <span
            className="size-2 rounded-full"
            style={{ backgroundColor: COLUMN_ACCENTS[columnId] }}
          />
          <span className="text-sm font-semibold">{label}</span>
          <span className="text-xs text-muted-foreground">{tasks.length}</span>
        </header>
      )}
      <div
        className={cn(
          "flex min-h-0 flex-1 flex-col gap-2 px-2 pb-2",
          compact ? "pt-2" : "overflow-y-auto",
        )}
      >
        {onAddTask ? <NewTaskInput onAdd={onAddTask} /> : null}
        {tasks.map((task) => (
          <TaskCard
            key={task.id}
            task={task}
            frente={task.frenteId ? (frentesById.get(task.frenteId) ?? null) : null}
            showFrente={showFrente}
            ungroupedLabel={ungroupedLabel}
            onOpen={() => onOpenTask(task.id)}
            onStartThread={() => onStartThread(task)}
            onDropBefore={(draggedId) => onDropTask(draggedId, task.id)}
          />
        ))}
      </div>
    </section>
  );
}

export function PainelBoard({ config }: { readonly config: PainelProjectConfig }) {
  usePainelHydration();
  const navigate = useNavigate();
  const { frentes, tasks } = usePainelProject(config.key);
  const { t3Project, startThread } = usePainelActions(config);
  const [frenteFilter, setFrenteFilter] = useState<FrenteFilter>({ kind: "all" });
  const [tagFilter, setTagFilter] = useState<ReadonlySet<PainelTagId>>(new Set());
  const [grouped, setGrouped] = useState(false);
  const [collapsedLanes, setCollapsedLanes] = useState<ReadonlySet<string>>(new Set());
  const [openTaskId, setOpenTaskId] = useState<string | null>(null);
  const [tab, setTab] = useState<PainelTabId>("board");
  const [frenteDialog, setFrenteDialog] = useState<
    { mode: "create" } | { mode: "edit"; frente: PainelFrente } | null
  >(null);

  const frentesById = new Map(frentes.map((frente) => [frente.id, frente]));
  const selectedFrenteId = frenteFilter.kind === "frente" ? frenteFilter.frenteId : undefined;
  const selectedFrente =
    selectedFrenteId === undefined || selectedFrenteId === null
      ? null
      : (frentesById.get(selectedFrenteId) ?? null);

  const visibleTasks = sortTasks(
    tasks.filter(
      (task) =>
        (frenteFilter.kind === "all" || task.frenteId === frenteFilter.frenteId) &&
        (tagFilter.size === 0 || task.tags.some((tag) => tagFilter.has(tag))),
    ),
  );

  const store = usePainelStore.getState;
  const moveTask = (
    taskId: string,
    column: PainelColumnId,
    beforeTaskId: string | null,
    frenteId?: string | null,
  ) => {
    if (frenteId !== undefined) store().updateTask(config.key, taskId, { frenteId });
    store().moveTask(config.key, taskId, column, beforeTaskId);
  };
  const addTask = (title: string, frenteId: string | null) => {
    store().addTask(config.key, { title, frenteId });
  };
  const onStartThread = (task: PainelTask) => {
    void startThread(task);
  };

  const lanes: Array<{ key: string; frente: PainelFrente | null }> = grouped
    ? [
        ...frentes
          .filter((frente) => frenteFilter.kind === "all" || frente.id === selectedFrenteId)
          .map((frente) => ({ key: frente.id, frente })),
        ...(frenteFilter.kind === "all" || selectedFrenteId === null
          ? [{ key: "dia-a-dia", frente: null }]
          : []),
      ]
    : [];

  const defaultNewTaskFrente = frenteFilter.kind === "frente" ? frenteFilter.frenteId : null;

  return (
    <SidebarInset role="main" className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div className="relative mx-4 mt-1 shrink-0 overflow-hidden rounded-2xl text-white">
        <PainelBackdrop config={config} />
        <div className="relative flex items-center gap-3 px-4 py-3">
          <Button
            size="icon-sm"
            variant="ghost"
            className="text-white hover:bg-white/15"
            aria-label="Voltar aos projetos"
            onClick={() => {
              void navigate({ to: "/" });
            }}
          >
            <ArrowLeftIcon />
          </Button>
          <img src={config.logo} alt="" className="size-8" />
          <h1 className="text-xl font-semibold tracking-tight">{config.name}</h1>
          {t3Project ? null : (
            <span className="rounded-full bg-black/30 px-2.5 py-1 text-xs">
              Sem projeto no T3 para “{config.workspaceBasename}”: adicione a pasta para abrir
              conversas.
            </span>
          )}
          {config.tabs.length > 1 ? (
            <nav className="ml-auto flex gap-1 rounded-full bg-black/25 p-1" aria-label="Seções">
              {config.tabs.map((id) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={tab === id}
                  onClick={() => setTab(id)}
                  className={cn(
                    "cursor-pointer rounded-full px-3 py-1 text-sm font-medium transition-colors",
                    tab === id ? "bg-white text-black" : "text-white/80 hover:bg-white/15",
                  )}
                >
                  {TAB_LABELS[id]}
                </button>
              ))}
            </nav>
          ) : null}
        </div>
      </div>

      {tab === "clientes" ? (
        <PainelClientes
          config={config}
          onOpenClient={(frenteId) => {
            setFrenteFilter({ kind: "frente", frenteId });
            setTab("board");
          }}
          onNewClient={() => setFrenteDialog({ mode: "create" })}
          onEditClient={(frente) => setFrenteDialog({ mode: "edit", frente })}
        />
      ) : tab === "agentes" ? (
        <PainelAgentes />
      ) : (
        <>
          <div className="flex shrink-0 items-center gap-2 overflow-x-auto px-4 pt-3 pb-1">
            <FrenteChip
              label="Tudo"
              color={null}
              progress={null}
              active={frenteFilter.kind === "all"}
              onClick={() => setFrenteFilter({ kind: "all" })}
            />
            {frentes.map((frente) => (
              <FrenteChip
                key={frente.id}
                label={frente.name}
                color={frente.color}
                progress={frenteProgress(tasks, frente.id)}
                active={selectedFrenteId === frente.id}
                onClick={() => setFrenteFilter({ kind: "frente", frenteId: frente.id })}
              />
            ))}
            <FrenteChip
              label={config.ungroupedLabel}
              color={DIA_A_DIA_COLOR}
              progress={frenteProgress(tasks, null)}
              active={selectedFrenteId === null}
              onClick={() => setFrenteFilter({ kind: "frente", frenteId: null })}
            />
            {selectedFrente ? (
              <Button
                size="icon-xs"
                variant="ghost-muted"
                aria-label={`Editar ${config.group.singular.toLowerCase()}`}
                title={`Editar ${config.group.singular.toLowerCase()}`}
                onClick={() => setFrenteDialog({ mode: "edit", frente: selectedFrente })}
              >
                <PencilIcon />
              </Button>
            ) : null}
            <Button
              size="xs"
              variant="ghost-muted"
              onClick={() => setFrenteDialog({ mode: "create" })}
            >
              <PlusIcon />
              {config.group.singular}
            </Button>
          </div>

          <div className="flex shrink-0 flex-wrap items-center gap-2 px-4 pt-1 pb-3">
            {projectTags(config).map((tag) => {
              const active = tagFilter.has(tag.id);
              return (
                <button
                  key={tag.id}
                  type="button"
                  onClick={() => {
                    const next = new Set(tagFilter);
                    if (active) next.delete(tag.id);
                    else next.add(tag.id);
                    setTagFilter(next);
                  }}
                  className={cn(
                    "cursor-pointer rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors",
                    active ? "border-transparent" : "border-border text-muted-foreground",
                  )}
                  style={
                    active ? { backgroundColor: `${tag.color}33`, color: tag.color } : undefined
                  }
                >
                  {tag.label}
                </button>
              );
            })}
            <div className="ml-auto flex items-center gap-2">
              <Button
                size="xs"
                variant={grouped ? "secondary" : "ghost-muted"}
                onClick={() => setGrouped(!grouped)}
              >
                <Rows3Icon />
                Agrupar por {config.group.singular.toLowerCase()}
              </Button>
            </div>
          </div>

          {grouped ? (
            <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-4 pb-4">
              <div className="sticky top-0 z-10 flex gap-3 bg-background pb-1 pl-0">
                {PAINEL_COLUMNS.map((column) => (
                  <div
                    key={column.id}
                    className="flex flex-1 items-center gap-2 px-3 text-sm font-semibold"
                  >
                    <span
                      className="size-2 rounded-full"
                      style={{ backgroundColor: COLUMN_ACCENTS[column.id] }}
                    />
                    {column.label}
                  </div>
                ))}
              </div>
              {lanes.map((lane) => {
                const laneFrenteId = lane.frente?.id ?? null;
                const laneTasks = visibleTasks.filter((task) => task.frenteId === laneFrenteId);
                const collapsed = collapsedLanes.has(lane.key);
                const progress = frenteProgress(tasks, laneFrenteId);
                return (
                  <div key={lane.key} className="flex flex-col gap-2">
                    <button
                      type="button"
                      className="flex cursor-pointer items-center gap-2 text-sm font-medium"
                      onClick={() => {
                        const next = new Set(collapsedLanes);
                        if (collapsed) next.delete(lane.key);
                        else next.add(lane.key);
                        setCollapsedLanes(next);
                      }}
                    >
                      {collapsed ? (
                        <ChevronRightIcon className="size-4" />
                      ) : (
                        <ChevronDownIcon className="size-4" />
                      )}
                      <span
                        className="size-2 rounded-full"
                        style={{ backgroundColor: lane.frente?.color ?? DIA_A_DIA_COLOR }}
                      />
                      {lane.frente?.name ?? config.ungroupedLabel}
                      <span className="text-xs text-muted-foreground">
                        {progress.done}/{progress.total}
                      </span>
                    </button>
                    {collapsed ? null : (
                      <div className="flex gap-3">
                        {PAINEL_COLUMNS.map((column) => (
                          <BoardColumn
                            key={column.id}
                            columnId={column.id}
                            label={column.label}
                            compact
                            tasks={laneTasks.filter((task) => task.column === column.id)}
                            frentesById={frentesById}
                            showFrente={false}
                            ungroupedLabel={config.ungroupedLabel}
                            onDropTask={(taskId, before) =>
                              moveTask(taskId, column.id, before, laneFrenteId)
                            }
                            onOpenTask={setOpenTaskId}
                            onStartThread={onStartThread}
                            onAddTask={
                              column.id === "todo" ? (title) => addTask(title, laneFrenteId) : null
                            }
                          />
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 gap-3 overflow-x-auto px-4 pb-4">
              {PAINEL_COLUMNS.map((column) => (
                <BoardColumn
                  key={column.id}
                  columnId={column.id}
                  label={column.label}
                  compact={false}
                  tasks={visibleTasks.filter((task) => task.column === column.id)}
                  frentesById={frentesById}
                  showFrente={frenteFilter.kind === "all"}
                  ungroupedLabel={config.ungroupedLabel}
                  onDropTask={(taskId, before) => moveTask(taskId, column.id, before)}
                  onOpenTask={setOpenTaskId}
                  onStartThread={onStartThread}
                  onAddTask={
                    column.id === "todo" ? (title) => addTask(title, defaultNewTaskFrente) : null
                  }
                />
              ))}
            </div>
          )}
        </>
      )}

      <PainelTaskDialog config={config} taskId={openTaskId} onClose={() => setOpenTaskId(null)} />
      <PainelFrenteDialog
        config={config}
        state={frenteDialog}
        onClose={() => setFrenteDialog(null)}
        onDeleted={() => setFrenteFilter({ kind: "all" })}
        onCreated={(frente) => setFrenteFilter({ kind: "frente", frenteId: frente.id })}
      />
    </SidebarInset>
  );
}
