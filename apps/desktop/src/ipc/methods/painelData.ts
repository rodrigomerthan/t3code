import * as Clock from "effect/Clock";
import * as Effect from "effect/Effect";
import * as FileSystem from "effect/FileSystem";
import * as Path from "effect/Path";
import * as Schema from "effect/Schema";

import * as DesktopEnvironment from "../../app/DesktopEnvironment.ts";
import * as IpcChannels from "../channels.ts";
import * as DesktopIpc from "../DesktopIpc.ts";

const PAINEL_FILE_NAME = "painel.json";

const painelPath = Effect.gen(function* () {
  const environment = yield* DesktopEnvironment.DesktopEnvironment;
  const path = yield* Path.Path;
  return path.join(environment.stateDir, PAINEL_FILE_NAME);
});

export const getPainelData = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.GET_PAINEL_DATA_CHANNEL,
  payload: Schema.Void,
  result: Schema.NullOr(Schema.String),
  handler: Effect.fn("desktop.ipc.painelData.get")(function* () {
    const fileSystem = yield* FileSystem.FileSystem;
    const target = yield* painelPath;
    return yield* fileSystem.readFileString(target).pipe(Effect.orElseSucceed(() => null));
  }),
});

export const setPainelData = DesktopIpc.makeIpcMethod({
  channel: IpcChannels.SET_PAINEL_DATA_CHANNEL,
  payload: Schema.String,
  result: Schema.Void,
  handler: Effect.fn("desktop.ipc.painelData.set")(function* (data) {
    const fileSystem = yield* FileSystem.FileSystem;
    const target = yield* painelPath;
    // Write then rename so a crash mid-write never leaves a truncated board.
    const temporary = `${target}.${yield* Clock.currentTimeMillis}.tmp`;
    yield* fileSystem.writeFileString(temporary, data).pipe(Effect.orDie);
    yield* fileSystem.rename(temporary, target).pipe(Effect.orDie);
  }),
});
