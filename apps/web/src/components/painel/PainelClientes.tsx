/* oxlint-disable t3code/no-untranslated-copy -- personal fork: the painel is Portuguese-only */
import { FolderIcon, PencilIcon, PlusIcon } from "lucide-react";

import { Button } from "../ui/button";
import { PAINEL_COLUMNS, type PainelFrente, type PainelProjectConfig } from "./painelModel";
import { usePainelProject } from "./painelStore";

const COLUMN_COLORS = {
  todo: "#94A3B8",
  doing: "#60A5FA",
  hold: "#FBBF24",
  done: "#34D399",
} as const;

function ClientCard({
  frente,
  counts,
  onOpen,
  onEdit,
}: {
  readonly frente: PainelFrente;
  readonly counts: Readonly<Record<(typeof PAINEL_COLUMNS)[number]["id"], number>>;
  readonly onOpen: () => void;
  readonly onEdit: () => void;
}) {
  const total = Object.values(counts).reduce((sum, value) => sum + value, 0);
  return (
    <div
      role="button"
      tabIndex={0}
      onClick={onOpen}
      onKeyDown={(event) => {
        if (event.key === "Enter" || event.key === " ") {
          event.preventDefault();
          onOpen();
        }
      }}
      className="group flex cursor-pointer flex-col gap-4 rounded-2xl border bg-card p-5 text-left transition-colors outline-none hover:border-foreground/25 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
    >
      <div className="flex items-start gap-3">
        <span
          className="mt-1 size-3 shrink-0 rounded-full"
          style={{ backgroundColor: frente.color }}
        />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-lg font-semibold leading-tight">{frente.name}</span>
          {frente.folder ? (
            <span className="flex items-center gap-1.5 truncate text-xs text-muted-foreground">
              <FolderIcon className="size-3.5 shrink-0" />
              {frente.folder}
            </span>
          ) : null}
        </div>
        <Button
          size="icon-xs"
          variant="ghost-muted"
          aria-label="Editar cliente"
          title="Editar cliente"
          onClick={(event) => {
            event.stopPropagation();
            onEdit();
          }}
        >
          <PencilIcon />
        </Button>
      </div>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-muted">
        {total > 0
          ? PAINEL_COLUMNS.map((column) =>
              counts[column.id] > 0 ? (
                <span
                  key={column.id}
                  style={{
                    width: `${(counts[column.id] / total) * 100}%`,
                    backgroundColor: COLUMN_COLORS[column.id],
                  }}
                />
              ) : null,
            )
          : null}
      </div>
      <div className="grid grid-cols-4 gap-2 text-center">
        {PAINEL_COLUMNS.map((column) => (
          <div key={column.id} className="flex flex-col">
            <span className="text-xl font-semibold tabular-nums">{counts[column.id]}</span>
            <span className="text-xs text-muted-foreground">{column.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function PainelClientes({
  config,
  onOpenClient,
  onNewClient,
  onEditClient,
}: {
  readonly config: PainelProjectConfig;
  readonly onOpenClient: (frenteId: string) => void;
  readonly onNewClient: () => void;
  readonly onEditClient: (frente: PainelFrente) => void;
}) {
  const { frentes, tasks } = usePainelProject(config.key);
  const countsFor = (frenteId: string) => {
    const inClient = tasks.filter((task) => task.frenteId === frenteId);
    return {
      todo: inClient.filter((task) => task.column === "todo").length,
      doing: inClient.filter((task) => task.column === "doing").length,
      hold: inClient.filter((task) => task.column === "hold").length,
      done: inClient.filter((task) => task.column === "done").length,
    };
  };
  return (
    <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-4">
      <div className="flex items-center gap-3">
        <h2 className="text-base font-semibold">
          {frentes.length} {frentes.length === 1 ? "cliente" : "clientes"}
        </h2>
        <Button size="xs" variant="outline" className="ml-auto" onClick={onNewClient}>
          <PlusIcon />
          Novo cliente
        </Button>
      </div>
      {frentes.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nenhum cliente ainda. Crie um para separar as tasks de cada um.
        </p>
      ) : (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(280px,1fr))] gap-4">
          {frentes.map((frente) => (
            <ClientCard
              key={frente.id}
              frente={frente}
              counts={countsFor(frente.id)}
              onOpen={() => onOpenClient(frente.id)}
              onEdit={() => onEditClient(frente)}
            />
          ))}
        </div>
      )}
    </div>
  );
}
