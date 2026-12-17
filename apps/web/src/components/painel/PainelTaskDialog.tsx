/* oxlint-disable t3code/no-untranslated-copy, shadcn/no-restyle, t3code/no-outset-state-indicators -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { scopeThreadRef } from "@t3tools/client-runtime/environment";
import type { EnvironmentId, ThreadId } from "@t3tools/contracts";
import {
  ChevronDownIcon,
  ChevronRightIcon,
  ExternalLinkIcon,
  SquareTerminalIcon,
  Trash2Icon,
  UnlinkIcon,
} from "lucide-react";
import { useState } from "react";

import {
  useThreadProjection,
  useThreadShell,
  useThreadVisibleTurnItems,
} from "../../state/entities";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { Textarea } from "../ui/textarea";
import {
  PAINEL_COLUMNS,
  projectTags,
  type PainelColumnId,
  type PainelProjectConfig,
  type PainelTask,
  type PainelThreadLink,
} from "./painelModel";
import { usePainelProject, usePainelStore } from "./painelStore";
import { usePainelActions } from "./usePainelActions";

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "short",
  hour: "2-digit",
  minute: "2-digit",
});

function formatDate(iso: string): string {
  const date = new Date(iso);
  return Number.isNaN(date.getTime()) ? "" : dateFormatter.format(date);
}

const selectClassName =
  "h-8 w-full rounded-lg border border-input bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring";

/** Only mounted while expanded: reading a thread's items subscribes to its full history. */
function ThreadPrompts({ link }: { readonly link: PainelThreadLink }) {
  const ref = scopeThreadRef(link.environmentId as EnvironmentId, link.threadId as ThreadId);
  const thread = useThreadProjection(ref);
  const items = useThreadVisibleTurnItems(ref);
  const fromMessages = (thread?.projection.messages ?? []).flatMap((message) =>
    message.role === "user" && message.text.trim()
      ? [{ id: message.id as string, text: message.text.trim() }]
      : [],
  );
  const prompts =
    fromMessages.length > 0
      ? fromMessages
      : items.flatMap((entry) =>
          entry.item.type === "user_message" &&
          entry.visibility !== "synthetic" &&
          entry.item.text.trim()
            ? [{ id: entry.sourceItemId as string, text: entry.item.text.trim() }]
            : [],
        );
  if (thread === null) {
    return <p className="px-3 pb-3 text-xs text-muted-foreground">Carregando…</p>;
  }
  if (prompts.length === 0) {
    return (
      <p className="px-3 pb-3 text-xs text-muted-foreground">
        Nenhum comando enviado ainda nesta conversa.
      </p>
    );
  }
  return (
    <ol className="flex flex-col gap-2 px-3 pb-3">
      {prompts.map((prompt, index) => (
        <li key={prompt.id} className="flex gap-2 text-xs">
          <span className="w-5 shrink-0 text-right text-muted-foreground tabular-nums">
            {index + 1}.
          </span>
          <span className="min-w-0 flex-1 rounded-lg bg-muted px-2.5 py-1.5 whitespace-pre-wrap break-words">
            {prompt.text}
          </span>
        </li>
      ))}
    </ol>
  );
}

function ThreadRow({
  link,
  onOpen,
  onUnlink,
}: {
  readonly link: PainelThreadLink;
  readonly onOpen: () => void;
  readonly onUnlink: () => void;
}) {
  const [expanded, setExpanded] = useState(false);
  const shell = useThreadShell(
    scopeThreadRef(link.environmentId as EnvironmentId, link.threadId as ThreadId),
  );
  const started = shell !== null;
  const title = shell?.title.trim() || (started ? "Conversa" : "Rascunho (ainda não enviado)");
  return (
    <li className="rounded-xl border">
      <div className="flex items-center gap-2 px-2 py-1.5">
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label={expanded ? "Esconder comandos" : "Ver comandos"}
          disabled={!started}
          onClick={() => setExpanded(!expanded)}
        >
          {expanded ? <ChevronDownIcon /> : <ChevronRightIcon />}
        </Button>
        <div className="flex min-w-0 flex-1 flex-col">
          <span className={cn("truncate text-sm", !started && "text-muted-foreground italic")}>
            {title}
          </span>
          <span className="text-2xs text-muted-foreground">
            {formatDate(link.createdAt)}
            {shell?.modelSelection.model ? ` · ${shell.modelSelection.model}` : ""}
          </span>
        </div>
        <Button size="xs" variant="ghost" onClick={onOpen}>
          <ExternalLinkIcon />
          Abrir
        </Button>
        <Button
          size="icon-xs"
          variant="ghost-destructive"
          aria-label="Desvincular conversa"
          title="Desvincular conversa"
          onClick={onUnlink}
        >
          <UnlinkIcon />
        </Button>
      </div>
      {expanded && started ? <ThreadPrompts link={link} /> : null}
    </li>
  );
}

function TaskEditor({
  config,
  task,
  onClose,
}: {
  readonly config: PainelProjectConfig;
  readonly task: PainelTask;
  readonly onClose: () => void;
}) {
  const { frentes } = usePainelProject(config.key);
  const { startThread, openThread } = usePainelActions(config);
  const store = usePainelStore.getState;
  const [title, setTitle] = useState(task.title);
  const [notes, setNotes] = useState(task.notes);
  const [holdReason, setHoldReason] = useState(task.holdReason);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const commitText = () => {
    const patch = {
      ...(title.trim() && title.trim() !== task.title ? { title: title.trim() } : {}),
      ...(notes !== task.notes ? { notes } : {}),
      ...(holdReason !== task.holdReason ? { holdReason } : {}),
    };
    if (Object.keys(patch).length > 0) store().updateTask(config.key, task.id, patch);
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle className="sr-only">Task</DialogTitle>
        <Input
          value={title}
          aria-label="Título da task"
          size="lg"
          className="text-base font-semibold"
          onChange={(event) => setTitle(event.target.value)}
          onBlur={commitText}
          onKeyDown={(event) => {
            if (event.key === "Enter") commitText();
          }}
        />
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Coluna
            <select
              className={selectClassName}
              value={task.column}
              onChange={(event) =>
                store().moveTask(config.key, task.id, event.target.value as PainelColumnId, null)
              }
            >
              {PAINEL_COLUMNS.map((column) => (
                <option key={column.id} value={column.id}>
                  {column.label}
                </option>
              ))}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            {config.group.singular}
            <select
              className={selectClassName}
              value={task.frenteId ?? ""}
              onChange={(event) =>
                store().updateTask(config.key, task.id, {
                  frenteId: event.target.value || null,
                })
              }
            >
              <option value="">{config.ungroupedLabel}</option>
              {frentes.map((frente) => (
                <option key={frente.id} value={frente.id}>
                  {frente.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        {projectTags(config).length > 0 ? (
          <div className="flex flex-col gap-1.5">
            <span className="text-xs text-muted-foreground">Tags</span>
            <div className="flex flex-wrap gap-1.5">
              {projectTags(config).map((tag) => {
                const active = task.tags.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    aria-pressed={active}
                    onClick={() =>
                      store().updateTask(config.key, task.id, {
                        tags: active
                          ? task.tags.filter((candidate) => candidate !== tag.id)
                          : [...task.tags, tag.id],
                      })
                    }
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
            </div>
          </div>
        ) : null}

        {task.column === "hold" ? (
          <label className="flex flex-col gap-1 text-xs text-muted-foreground">
            Esperando o quê / quem?
            <Input
              value={holdReason}
              placeholder="Ex.: aprovação do cliente"
              onChange={(event) => setHoldReason(event.target.value)}
              onBlur={commitText}
            />
          </label>
        ) : null}

        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Notas
          <Textarea
            value={notes}
            placeholder="Contexto, links, critérios de pronto… (vai junto no prompt)"
            onChange={(event) => setNotes(event.target.value)}
            onBlur={commitText}
          />
        </label>

        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-2">
            <span className="text-sm font-semibold">Conversas</span>
            <span className="text-xs text-muted-foreground">{task.threads.length}</span>
          </div>
          {task.threads.length === 0 ? (
            <p className="text-xs text-muted-foreground">
              Nenhuma conversa ainda. “Abrir conversa” cria uma já com o contexto desta task.
              Escolha o modelo (Claude, Codex…) na caixa de texto antes de enviar.
            </p>
          ) : (
            <ul className="flex flex-col gap-2">
              {task.threads.map((link) => (
                <ThreadRow
                  key={link.threadId}
                  link={link}
                  onOpen={() => {
                    commitText();
                    onClose();
                    openThread(link);
                  }}
                  onUnlink={() => store().unlinkThread(config.key, task.id, link.threadId)}
                />
              ))}
            </ul>
          )}
        </div>
      </DialogPanel>
      <DialogFooter>
        {confirmDelete ? (
          <Button
            variant="destructive"
            className="mr-auto"
            onClick={() => {
              store().deleteTask(config.key, task.id);
              onClose();
            }}
          >
            Confirmar exclusão
          </Button>
        ) : (
          <Button
            variant="ghost-destructive"
            className="mr-auto"
            onClick={() => setConfirmDelete(true)}
          >
            <Trash2Icon />
            Excluir
          </Button>
        )}
        <Button
          onClick={() => {
            commitText();
            const latest =
              usePainelStore
                .getState()
                .data.projects[config.key].tasks.find((candidate) => candidate.id === task.id) ??
              task;
            onClose();
            void startThread(latest);
          }}
        >
          <SquareTerminalIcon />
          Abrir conversa
        </Button>
      </DialogFooter>
    </>
  );
}

export function PainelTaskDialog({
  config,
  taskId,
  onClose,
}: {
  readonly config: PainelProjectConfig;
  readonly taskId: string | null;
  readonly onClose: () => void;
}) {
  const { tasks } = usePainelProject(config.key);
  const task = taskId ? (tasks.find((candidate) => candidate.id === taskId) ?? null) : null;
  return (
    <Dialog
      open={task !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-xl">
        {task ? <TaskEditor key={task.id} config={config} task={task} onClose={onClose} /> : null}
      </DialogPopup>
    </Dialog>
  );
}
