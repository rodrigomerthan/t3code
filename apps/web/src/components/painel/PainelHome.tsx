/* oxlint-disable t3code/no-untranslated-copy, shadcn/no-arbitrary-values, t3code/no-outset-state-indicators -- personal fork: the painel is Portuguese-only and styled to its own brand cards */
import { useNavigate } from "@tanstack/react-router";

import { isElectron } from "../../env";
import { cn } from "../../lib/utils";
import { SidebarInset } from "../ui/sidebar";
import { WorkspacePageHeader } from "../WorkspacePageHeader";
import { PAINEL_PROJECTS, type PainelProjectConfig } from "./painelModel";
import { usePainelProject } from "./painelStore";
import { usePainelHydration } from "./usePainelActions";

export function PainelBackdrop({
  config,
  className,
}: {
  readonly config: PainelProjectConfig;
  readonly className?: string;
}) {
  const [first, second, third] = config.blobs;
  return (
    <div
      aria-hidden
      className={cn("pointer-events-none absolute inset-0 overflow-hidden", className)}
      style={{ backgroundColor: config.base }}
    >
      <div
        className="absolute -inset-[20%] blur-3xl"
        style={{
          background: [
            `radial-gradient(50% 50% at 28% 28%, ${first} 0%, transparent 75%)`,
            `radial-gradient(55% 50% at 75% 68%, ${second} 0%, transparent 75%)`,
            `radial-gradient(45% 45% at 45% 95%, ${third} 0%, transparent 75%)`,
          ].join(","),
        }}
      />
      <div className="absolute inset-0 bg-[radial-gradient(circle_at_50%_40%,transparent_30%,rgba(0,0,0,0.35)_100%)]" />
    </div>
  );
}

function ProjectCard({ config }: { readonly config: PainelProjectConfig }) {
  const navigate = useNavigate();
  const { tasks } = usePainelProject(config.key);
  const doing = tasks.filter((task) => task.column === "doing").length;
  const todo = tasks.filter((task) => task.column === "todo").length;
  const hold = tasks.filter((task) => task.column === "hold").length;

  return (
    <button
      type="button"
      onClick={() => {
        void navigate({ to: "/painel/$projectKey", params: { projectKey: config.key } });
      }}
      className="group relative flex min-h-0 min-w-0 flex-1 cursor-pointer flex-col items-center justify-center overflow-hidden rounded-3xl border border-white/10 text-white shadow-lg outline-none transition-[flex-grow,box-shadow,border-color] duration-500 ease-out hover:flex-[1.7] hover:border-white/30 hover:shadow-2xl focus-visible:flex-[1.7] focus-visible:ring-2 focus-visible:ring-white/60 max-md:min-h-48"
    >
      <PainelBackdrop config={config} />
      <div className="relative flex flex-col items-center gap-5 px-6 text-center">
        <img
          src={config.logo}
          alt=""
          className="size-20 drop-shadow-[0_6px_24px_rgba(0,0,0,0.35)] transition-transform duration-500 group-hover:scale-110"
        />
        <div className="flex flex-col items-center gap-1">
          <span className="text-4xl font-semibold tracking-tight drop-shadow-sm">
            {config.name}
          </span>
          <span className="text-sm text-white/70">{config.subtitle}</span>
        </div>
        <div className="flex gap-2 text-xs font-medium text-white/85 opacity-0 transition-opacity duration-300 group-hover:opacity-100 group-focus-visible:opacity-100">
          <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-sm">
            {doing} fazendo
          </span>
          <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-sm">
            {todo} a fazer
          </span>
          {hold > 0 ? (
            <span className="rounded-full bg-white/15 px-2.5 py-1 backdrop-blur-sm">
              {hold} on hold
            </span>
          ) : null}
        </div>
      </div>
    </button>
  );
}

export function PainelHome() {
  usePainelHydration();
  return (
    <SidebarInset role="main" className="h-dvh min-h-0 overflow-hidden overscroll-y-none">
      {isElectron ? <WorkspacePageHeader electron /> : null}
      <div className="flex min-h-0 flex-1 gap-4 p-4 pt-2 max-md:flex-col max-md:overflow-y-auto">
        {PAINEL_PROJECTS.map((config) => (
          <ProjectCard key={config.key} config={config} />
        ))}
      </div>
    </SidebarInset>
  );
}
