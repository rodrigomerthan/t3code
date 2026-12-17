import * as Duration from "effect/Duration";
import * as Effect from "effect/Effect";
import * as Option from "effect/Option";
import * as Schema from "effect/Schema";
import * as Stream from "effect/Stream";
import { ChildProcess, ChildProcessSpawner } from "effect/process";

import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

// Personal fork: live status of the Ecclesia agents on the VPS. The command is fixed
// (no payload from the renderer) and the Python it runs only reads files and `ps`.
const SSH_ARGS = [
  "-o",
  "BatchMode=yes",
  "-o",
  "IdentitiesOnly=yes",
  "-o",
  "ConnectTimeout=8",
  "vps",
  "cd /opt/video-factory && python3 -",
] as const;

const TIMEOUT = Duration.seconds(25);

const STATUS_SCRIPT = String.raw`
import json, os, re, subprocess
from datetime import datetime, timedelta

BASE = "producao/ecclesia"
AG = BASE + "/agentes"
AGORA = datetime.now()
RODADA = [(7, 0, (6, 2))]

AGENTES = [
    ("coletor", "Coletor", "Lê os números dos seus posts e dos perfis de referência.", "Medição 06:40 e 18:40; coleta completa dom e qua 07:00", [(6, 40, None), (18, 40, None)] + RODADA),
    ("analista", "Analista", "Revisa os vídeos publicados: o que deu certo, onde perde gente.", "Rodada dom e qua 07:00", RODADA),
    ("olheiro", "Olheiro", "Transforma o que estourou nas referências em regras de gancho e pautas.", "Rodada dom e qua 07:00", RODADA),
    ("roteirista", "Roteirista", "Escreve os roteiros novos na fórmula do canal.", "Rodada dom e qua 07:00", RODADA),
    ("juiz", "Juiz", "Confere doutrina, gancho, estrutura e clareza de cada roteiro.", "Logo depois do roteirista", RODADA),
    ("eval", "Prova do juiz", "Testa o juiz com roteiros bons e com defeito plantado.", "Em toda rodada, antes de promover", RODADA),
    ("promotor", "Promotor", "Põe os roteiros aprovados na produção e na fila de postagem.", "Fim da rodada, se a prova passou", RODADA),
    ("revisor", "Revisor", "Assiste cada vídeo pronto antes de postar e avisa erro grave.", "Depois de cada vídeo produzido (09:00)", [(9, 0, None)]),
    ("curador", "Curador", "Revisa a lista de perfis de referência.", "Segunda 10:00", [(10, 0, (0,))]),
]

ROTINAS = [
    ("medir", "Medição (coletor)", [(6, 40, None), (18, 40, None)]),
    ("validar", "Conferência", [(8, 30, None)]),
    ("ciclo", "Rodada dos agentes", RODADA),
    ("curador", "Curador", [(10, 0, (0,))]),
    ("producao", "Produção de vídeo", [(9, 0, None)]),
    ("postar", "Postagem de Reels", [(12, 0, None), (19, 0, None)]),
    ("agenda", "Agenda de postagem", [(19, 30, None)]),
    ("carrossel-postar", "Postagem de carrossel", [(8, 0, (0, 1, 2, 3, 4))]),
    ("carrossel-adiante", "Produção de carrossel", [(13, 0, None)]),
]


def proxima(regras):
    melhor = None
    for h, m, dias in regras:
        for i in range(8):
            d = (AGORA + timedelta(days=i)).replace(hour=h, minute=m, second=0, microsecond=0)
            if d > AGORA and (dias is None or d.weekday() in dias):
                melhor = d if melhor is None or d < melhor else melhor
                break
    return melhor.strftime("%Y-%m-%d %H:%M") if melhor else None


def cauda(caminho, n):
    try:
        with open(caminho, "rb") as f:
            f.seek(0, 2)
            f.seek(max(0, f.tell() - 64000))
            texto = f.read().decode("utf-8", "replace")
    except OSError:
        return []
    linhas = [re.sub(r"\x1b\[[0-9;]*[A-Za-z]", "", l).rstrip() for l in texto.replace("\r", "\n").split("\n")]
    return [l[:400] for l in linhas if l.strip()][-n:]


execs = []
try:
    with open(AG + "/execucoes.jsonl", encoding="utf-8") as f:
        for linha in f:
            try:
                execs.append(json.loads(linha))
            except ValueError:
                pass
except OSError:
    pass

processos = []
rodando_agente = {}
rodando_rotina = {}
saida = subprocess.run(["ps", "-eo", "pid=,etimes=,args="], capture_output=True, text=True).stdout
for linha in saida.splitlines():
    partes = linha.strip().split(None, 2)
    if len(partes) < 3:
        continue
    pid, seg, args = partes[0], int(partes[1]), partes[2]
    if args.startswith(("/bin/sh", "sh -c", "flock", "bash -c")) or "ecclesia" not in args:
        continue
    oque = None
    m = re.search(r"ecclesia/agentes/entrada/([a-z_-]+)\.json", args)
    if m:
        ag = m.group(1).replace("-conversa", "")
        rodando_agente.setdefault(ag, seg)
        oque = "IA do agente " + ag
    elif "agentes/orquestra.py" in args and BASE in args:
        m = re.search(r"orquestra\.py\s+(\S+)", args)
        cmd = m.group(1) if m else "?"
        rodando_rotina.setdefault(cmd, seg)
        if cmd == "medir":
            rodando_agente.setdefault("coletor", seg)
        if cmd == "curador":
            rodando_agente.setdefault("curador", seg)
        if cmd == "revisar":
            rodando_agente.setdefault("revisor", seg)
        oque = "orquestra " + cmd
    elif BASE + "/refazer_v5.py" in args:
        rodando_rotina.setdefault("producao", seg)
        oque = "produção de vídeo"
    elif BASE + "/postar.py" in args:
        rodando_rotina.setdefault("agenda" if " agenda" in args else "postar", seg)
        oque = "postagem"
    elif BASE + "/carrossel.py" in args:
        rodando_rotina.setdefault("carrossel-adiante" if " adiante" in args else "carrossel-postar", seg)
        oque = "carrossel"
    if oque:
        processos.append({"pid": int(pid), "seg": seg, "oque": oque, "args": args[:300]})

agentes = []
for chave, nome, faz, quando, regras in AGENTES:
    meus = [e for e in execs if e.get("agente") == chave]
    ult = meus[-1] if meus else None
    agentes.append({
        "id": chave, "nome": nome, "faz": faz, "quando": quando, "proxima": proxima(regras),
        "rodandoHa": rodando_agente.get(chave),
        "ultima": ult and {"em": ult.get("em"), "ok": bool(ult.get("ok")), "seg": ult.get("seg"), "resumo": ult.get("resumo")},
        "execucoes": len(meus), "falhas": sum(1 for e in meus if not e.get("ok")),
        "historico": [{"i": max(0, len(meus) - 10) + n, "em": e.get("em"), "ok": bool(e.get("ok"))} for n, e in enumerate(meus[-10:])],
    })

rotinas = [{"id": c, "nome": n, "proxima": proxima(r), "rodandoHa": rodando_rotina.get(c)} for c, n, r in ROTINAS]

logs = [
    {"id": "agentes", "nome": "Agentes (cron.log)", "linhas": cauda(AG + "/cron.log", 40)},
    {"id": "producao", "nome": "Produção (v5.log)", "linhas": cauda(BASE + "/v5.log", 25)},
    {"id": "postar", "nome": "Postagem (postar.log)", "linhas": cauda(BASE + "/postar.log", 25)},
    {"id": "carrossel", "nome": "Carrossel (carrossel.log)", "linhas": cauda(BASE + "/carrossel.log", 25)},
]
for log, arquivo in zip(logs, [AG + "/cron.log", BASE + "/v5.log", BASE + "/postar.log", BASE + "/carrossel.log"]):
    try:
        log["alterado"] = datetime.fromtimestamp(os.path.getmtime(arquivo)).strftime("%Y-%m-%d %H:%M")
    except OSError:
        log["alterado"] = None

print(json.dumps({"agora": AGORA.strftime("%Y-%m-%d %H:%M:%S"), "agentes": agentes, "rotinas": rotinas,
                  "processos": processos, "logs": logs}, ensure_ascii=False))
`;

const failure = (message: string) => JSON.stringify({ erro: message });

export const getEcclesiaAgentes = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.GET_ECCLESIA_AGENTES_CHANNEL,
  payload: Schema.Void,
  result: Schema.String,
  handler: Effect.fn("desktop.ipc.ecclesiaAgentes.get")(function* () {
    const spawner = yield* ChildProcessSpawner.ChildProcessSpawner;
    const command = ChildProcess.make("ssh", SSH_ARGS, {
      stdin: Stream.encodeText(Stream.make(STATUS_SCRIPT)),
      stdout: "pipe",
      stderr: "pipe",
      killSignal: "SIGTERM",
    });
    return yield* Effect.scoped(
      Effect.gen(function* () {
        const handle = yield* spawner.spawn(command);
        const [stdout, stderr, exitCode] = yield* Effect.all(
          [
            Stream.mkString(Stream.decodeText(handle.stdout)),
            Stream.mkString(Stream.decodeText(handle.stderr)),
            handle.exitCode,
          ],
          { concurrency: "unbounded" },
        );
        if (Number(exitCode) !== 0 || stdout.trim().length === 0) {
          return failure(
            stderr.trim().split("\n").slice(-3).join(" ") || `ssh saiu com ${exitCode}`,
          );
        }
        return stdout.trim();
      }),
    ).pipe(
      Effect.timeoutOption(TIMEOUT),
      Effect.map(Option.getOrElse(() => failure("a VPS não respondeu em 25s"))),
      Effect.catch((error) => Effect.succeed(failure(error.message))),
    );
  }),
});
