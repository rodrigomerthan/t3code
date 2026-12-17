/* oxlint-disable t3code/no-untranslated-copy -- personal fork: the painel is Portuguese-only */
import { RefreshCwIcon } from "lucide-react";
import { useEffect, useRef, useState } from "react";

import { useStableCallback } from "../../hooks/useStableCallback";
import { cn } from "../../lib/utils";
import { Button } from "../ui/button";

const POLL_MS = 15_000;

interface AgenteStatus {
  readonly id: string;
  readonly nome: string;
  readonly faz: string;
  readonly quando: string;
  readonly proxima: string | null;
  readonly rodandoHa: number | null;
  readonly ultima: {
    readonly em: string | null;
    readonly ok: boolean;
    readonly seg: number | null;
    readonly resumo: string | null;
  } | null;
  readonly execucoes: number;
  readonly falhas: number;
  readonly historico: ReadonlyArray<{
    readonly i: number;
    readonly em: string | null;
    readonly ok: boolean;
  }>;
}

interface RotinaStatus {
  readonly id: string;
  readonly nome: string;
  readonly proxima: string | null;
  readonly rodandoHa: number | null;
}

interface AgentesSnapshot {
  readonly agora: string;
  readonly agentes: ReadonlyArray<AgenteStatus>;
  readonly rotinas: ReadonlyArray<RotinaStatus>;
  readonly processos: ReadonlyArray<{
    readonly pid: number;
    readonly seg: number;
    readonly oque: string;
    readonly args: string;
  }>;
  readonly logs: ReadonlyArray<{
    readonly id: string;
    readonly nome: string;
    readonly alterado: string | null;
    readonly linhas: ReadonlyArray<string>;
  }>;
}

type Tone = "running" | "ok" | "fail" | "idle";

const TONE_DOT: Record<Tone, string> = {
  running: "bg-success",
  ok: "bg-info",
  fail: "bg-destructive",
  idle: "bg-muted-foreground/40",
};

function duration(seconds: number | null | undefined): string {
  if (seconds === null || seconds === undefined) return "";
  if (seconds < 60) return `${seconds}s`;
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes} min`;
  const hours = Math.floor(minutes / 60);
  return `${hours}h${String(minutes % 60).padStart(2, "0")}`;
}

/** "2026-12-17 06:40" → "hoje 06:40" / "ontem 06:40" / "amanhã 07:00" / "20/12 07:00", relative to the VPS clock. */
function when(stamp: string | null, agora: string): string {
  if (!stamp) return "sem data";
  const [date = "", time = ""] = stamp.split(" ");
  const today = agora.slice(0, 10);
  const shift = (days: number) => {
    const base = new Date(`${today}T12:00:00`);
    base.setDate(base.getDate() + days);
    return `${base.getFullYear()}-${String(base.getMonth() + 1).padStart(2, "0")}-${String(base.getDate()).padStart(2, "0")}`;
  };
  if (date === today) return `hoje ${time}`;
  if (date === shift(-1)) return `ontem ${time}`;
  if (date === shift(1)) return `amanhã ${time}`;
  const [, month, day] = date.split("-");
  return `${day}/${month} ${time}`;
}

function StatusPill({ tone, label }: { readonly tone: Tone; readonly label: string }) {
  return (
    <span className="flex items-center gap-1.5 text-xs font-medium">
      <span className={cn("size-2 shrink-0 rounded-full", TONE_DOT[tone])} />
      {label}
    </span>
  );
}

function agentTone(agente: AgenteStatus): { tone: Tone; label: string } {
  if (agente.rodandoHa !== null) {
    return { tone: "running", label: `Rodando agora · ${duration(agente.rodandoHa)}` };
  }
  if (!agente.ultima) return { tone: "idle", label: "Nunca rodou" };
  return agente.ultima.ok
    ? { tone: "ok", label: "Parado · último OK" }
    : { tone: "fail", label: "Falhou na última" };
}

function AgentCard({ agente, agora }: { readonly agente: AgenteStatus; readonly agora: string }) {
  const status = agentTone(agente);
  return (
    <div
      className={cn(
        "flex flex-col gap-3 rounded-2xl border bg-card p-4",
        status.tone === "running" && "border-success/60",
        status.tone === "fail" && "border-destructive/50",
      )}
    >
      <div className="flex items-start justify-between gap-2">
        <span className="text-base font-semibold">{agente.nome}</span>
        <StatusPill tone={status.tone} label={status.label} />
      </div>
      <p className="text-xs text-muted-foreground">{agente.faz}</p>
      {agente.ultima ? (
        <div className="flex flex-col gap-1 rounded-lg bg-muted/50 p-2.5 text-xs">
          <span className="text-muted-foreground">
            Última: {when(agente.ultima.em, agora)}
            {agente.ultima.seg !== null ? ` · levou ${duration(agente.ultima.seg)}` : ""}
          </span>
          {agente.ultima.resumo ? (
            <span className="line-clamp-3">{agente.ultima.resumo}</span>
          ) : null}
        </div>
      ) : null}
      <div className="mt-auto flex items-center justify-between gap-2 text-xs text-muted-foreground">
        <span>Próxima: {when(agente.proxima, agora)}</span>
        <span className="flex items-center gap-1">
          {agente.historico.length > 0 ? "últimas" : null}
          {agente.historico.map((item) => (
            <span
              key={item.i}
              className={cn("size-1.5 rounded-full", item.ok ? "bg-success/70" : "bg-destructive")}
            />
          ))}
        </span>
      </div>
      <span className="text-2xs text-muted-foreground">
        {agente.execucoes} {agente.execucoes === 1 ? "execução" : "execuções"} · {agente.falhas}{" "}
        {agente.falhas === 1 ? "falha" : "falhas"} · {agente.quando}
      </span>
    </div>
  );
}

export function PainelAgentes() {
  const [snapshot, setSnapshot] = useState<AgentesSnapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [logId, setLogId] = useState("agentes");
  const inFlight = useRef(false);

  const refresh = useStableCallback(async () => {
    if (inFlight.current) return;
    const fetchStatus = window.desktopBridge?.getEcclesiaAgentes;
    if (!fetchStatus) {
      setError(
        "O acompanhamento dos agentes só funciona no app de desktop (ele usa o SSH da VPS).",
      );
      return;
    }
    inFlight.current = true;
    setLoading(true);
    try {
      const parsed = JSON.parse(await fetchStatus()) as AgentesSnapshot | { erro: string };
      if ("erro" in parsed) {
        setError(`Não consegui ler a VPS: ${parsed.erro}`);
      } else {
        setSnapshot(parsed);
        setError(null);
      }
    } catch (cause) {
      setError(`Não consegui ler a VPS: ${cause instanceof Error ? cause.message : String(cause)}`);
    } finally {
      inFlight.current = false;
      setLoading(false);
    }
  });

  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls the VPS on a timer and on tab visibility while the tab is mounted
  useEffect(() => {
    void refresh();
    const timer = window.setInterval(() => {
      if (document.visibilityState === "visible") void refresh();
    }, POLL_MS);
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [refresh]);

  const running = snapshot
    ? snapshot.agentes.filter((agente) => agente.rodandoHa !== null).length +
      snapshot.rotinas.filter((rotina) => rotina.rodandoHa !== null && rotina.id !== "medir").length
    : 0;
  const log = snapshot?.logs.find((item) => item.id === logId) ?? snapshot?.logs[0];

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-5 overflow-y-auto p-4">
      <div className="flex flex-wrap items-center gap-3">
        {snapshot ? (
          <StatusPill
            tone={running > 0 ? "running" : "idle"}
            label={running > 0 ? `${running} rodando agora` : "Nada rodando agora"}
          />
        ) : null}
        <span className="text-xs text-muted-foreground">
          {snapshot
            ? `Lido da VPS às ${snapshot.agora.slice(11, 19)} · atualiza a cada 15s`
            : "Lendo a VPS…"}
        </span>
        <Button
          size="xs"
          variant="outline"
          className="ml-auto"
          disabled={loading}
          onClick={() => void refresh()}
        >
          <RefreshCwIcon className={cn(loading && "animate-spin")} />
          Atualizar
        </Button>
      </div>

      {error ? (
        <div className="rounded-lg border border-destructive/40 bg-error-surface p-3 text-sm">
          {error}
        </div>
      ) : null}

      {snapshot ? (
        <>
          <section className="flex flex-col gap-3">
            <h2 className="text-sm font-semibold">Agentes</h2>
            <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3">
              {snapshot.agentes.map((agente) => (
                <AgentCard key={agente.id} agente={agente} agora={snapshot.agora} />
              ))}
            </div>
          </section>

          <section className="grid gap-4 lg:grid-cols-2">
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold">Rotinas do cron</h2>
              <div className="flex flex-col divide-y rounded-xl border">
                {snapshot.rotinas.map((rotina) => (
                  <div key={rotina.id} className="flex items-center gap-3 px-3 py-2 text-sm">
                    <span className="flex-1">{rotina.nome}</span>
                    {rotina.rodandoHa !== null ? (
                      <StatusPill
                        tone="running"
                        label={`rodando · ${duration(rotina.rodandoHa)}`}
                      />
                    ) : (
                      <span className="text-xs text-muted-foreground">
                        próxima {when(rotina.proxima, snapshot.agora)}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </div>
            <div className="flex flex-col gap-2">
              <h2 className="text-sm font-semibold">Processos agora na VPS</h2>
              {snapshot.processos.length === 0 ? (
                <p className="rounded-xl border px-3 py-2 text-sm text-muted-foreground">
                  Nenhum processo do Ecclesia rodando.
                </p>
              ) : (
                <div className="flex flex-col divide-y rounded-xl border">
                  {snapshot.processos.map((processo) => (
                    <div key={processo.pid} className="flex flex-col gap-0.5 px-3 py-2">
                      <span className="flex items-center justify-between text-sm">
                        {processo.oque}
                        <span className="text-xs text-muted-foreground">
                          pid {processo.pid} · {duration(processo.seg)}
                        </span>
                      </span>
                      <span className="truncate font-mono text-2xs text-muted-foreground">
                        {processo.args}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </section>

          <section className="flex flex-col gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="mr-2 text-sm font-semibold">Log</h2>
              {snapshot.logs.map((item) => (
                <Button
                  key={item.id}
                  size="xs"
                  variant={item.id === log?.id ? "outline" : "ghost"}
                  onClick={() => setLogId(item.id)}
                >
                  {item.nome}
                </Button>
              ))}
              {log?.alterado ? (
                <span className="ml-auto text-xs text-muted-foreground">
                  última linha escrita {when(log.alterado, snapshot.agora)}
                </span>
              ) : null}
            </div>
            <pre className="overflow-x-auto rounded-xl border bg-muted/40 p-3 font-mono text-2xs leading-relaxed whitespace-pre-wrap">
              {log && log.linhas.length > 0 ? log.linhas.join("\n") : "(vazio)"}
            </pre>
          </section>
        </>
      ) : null}
    </div>
  );
}
