/* oxlint-disable t3code/no-untranslated-copy, shadcn/no-restyle -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { useState } from "react";

import { cn } from "../../lib/utils";
import { Button } from "../ui/button";
import {
  Dialog,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogPanel,
  DialogPopup,
  DialogTitle,
} from "../ui/dialog";
import { Input } from "../ui/input";
import { FRENTE_COLORS, type PainelFrente, type PainelProjectConfig } from "./painelModel";
import { usePainelStore } from "./painelStore";

type FrenteDialogState = { mode: "create" } | { mode: "edit"; frente: PainelFrente };

function FrenteForm({
  config,
  state,
  onClose,
  onCreated,
  onDeleted,
}: {
  readonly config: PainelProjectConfig;
  readonly state: FrenteDialogState;
  readonly onClose: () => void;
  readonly onCreated: (frente: PainelFrente) => void;
  readonly onDeleted: () => void;
}) {
  const editing = state.mode === "edit" ? state.frente : null;
  const [name, setName] = useState(editing?.name ?? "");
  const [color, setColor] = useState<string | null>(editing?.color ?? null);
  const [folder, setFolder] = useState(editing?.folder ?? "");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const store = usePainelStore.getState;
  const group = config.group;

  const submit = () => {
    if (!name.trim()) return;
    if (editing) {
      store().updateFrente(config.key, editing.id, {
        name,
        folder,
        ...(color ? { color } : {}),
      });
    } else {
      const created = store().addFrente(config.key, name, folder);
      if (created && color) store().updateFrente(config.key, created.id, { color });
      if (created) onCreated(created);
    }
    onClose();
  };

  return (
    <>
      <DialogHeader>
        <DialogTitle>
          {editing
            ? `Editar ${group.singular.toLowerCase()}`
            : `Nov${group.article} ${group.singular.toLowerCase()}`}
        </DialogTitle>
        <DialogDescription>
          {group.singular === "Cliente"
            ? `Cada cliente tem o seu quadro de tasks. Tasks que não são de cliente ficam em “${config.ungroupedLabel}”.`
            : `Uma frente agrupa as tasks de um projeto grande. Tasks soltas ficam em “${config.ungroupedLabel}”.`}
        </DialogDescription>
      </DialogHeader>
      <DialogPanel className="flex flex-col gap-4">
        <Input
          autoFocus
          value={name}
          placeholder={
            group.singular === "Cliente" ? "Ex.: Contabilidade Brasiliense" : "Ex.: Checkout novo"
          }
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") submit();
          }}
        />
        <label className="flex flex-col gap-1 text-xs text-muted-foreground">
          Pasta (opcional, vai junto no prompt)
          <Input
            value={folder}
            placeholder={
              group.singular === "Cliente"
                ? "fabrica/clientes/nome-do-cliente"
                : "2-paineis/checkout"
            }
            onChange={(event) => setFolder(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap gap-2">
          {FRENTE_COLORS.map((candidate) => (
            <button
              key={candidate}
              type="button"
              aria-label={`Cor ${candidate}`}
              onClick={() => setColor(candidate)}
              className={cn(
                "size-6 cursor-pointer rounded-full ring-offset-2 ring-offset-background",
                (color ?? editing?.color) === candidate && "ring-2 ring-foreground",
              )}
              style={{ backgroundColor: candidate }}
            />
          ))}
        </div>
      </DialogPanel>
      <DialogFooter>
        {editing ? (
          confirmDelete ? (
            <Button
              variant="destructive"
              className="mr-auto"
              onClick={() => {
                store().deleteFrente(config.key, editing.id);
                onDeleted();
                onClose();
              }}
            >
              Excluir (tasks vão para {config.ungroupedLabel})
            </Button>
          ) : (
            <Button
              variant="ghost-destructive"
              className="mr-auto"
              onClick={() => setConfirmDelete(true)}
            >
              Excluir {group.singular.toLowerCase()}
            </Button>
          )
        ) : null}
        <Button variant="ghost" onClick={onClose}>
          Cancelar
        </Button>
        <Button disabled={!name.trim()} onClick={submit}>
          {editing ? "Salvar" : "Criar"}
        </Button>
      </DialogFooter>
    </>
  );
}

export function PainelFrenteDialog({
  config,
  state,
  onClose,
  onCreated,
  onDeleted,
}: {
  readonly config: PainelProjectConfig;
  readonly state: FrenteDialogState | null;
  readonly onClose: () => void;
  readonly onCreated: (frente: PainelFrente) => void;
  readonly onDeleted: () => void;
}) {
  return (
    <Dialog
      open={state !== null}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <DialogPopup className="max-w-md">
        {state ? (
          <FrenteForm
            key={state.mode === "edit" ? state.frente.id : "create"}
            config={config}
            state={state}
            onClose={onClose}
            onCreated={onCreated}
            onDeleted={onDeleted}
          />
        ) : null}
      </DialogPopup>
    </Dialog>
  );
}
