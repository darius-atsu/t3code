// dstktop, the owner's terminal work desk, inside T3: reads what dstktop serves on 127.0.0.1:47380.
// Fork-only. Kept to this folder, the route and two one-line hooks, so upstream rebases stay easy.
// English only, for one reader: the catalog rule is off for this file.
/* oxlint-disable t3code/no-untranslated-copy */

import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useEffect, useState } from "react";

import { isElectron } from "~/env";
import { cn } from "../../lib/utils";
import { workspaceAreaProps } from "../../lib/workspaceFocus";
import { SidebarInset } from "../ui/sidebar";
import {
  WorkspaceBreadcrumb,
  WorkspaceBreadcrumbItem,
  WorkspaceBreadcrumbText,
} from "../WorkspaceBreadcrumb";
import { WorkspacePageHeader } from "../WorkspacePageHeader";

export const DSTKTOP_URL = "http://127.0.0.1:47380/state";
const EVERY_MS = 5000;

interface DstktopProject {
  name: string;
  path: string;
  status: string;
  stage: string;
  inKnowledge: boolean;
  git: boolean;
  branch: string;
  dirty: number;
  ahead: number;
  behind: number;
  lastAt: number;
  lastSubject: string;
  threads: { waiting: number; running: number; unsettled: number };
}

interface DstktopThread {
  id: string;
  title: string;
  project: string;
  state: "waiting" | "running" | "unsettled" | "settled";
  pending: number;
  updatedAt: number;
  link: string;
}

interface DstktopState {
  host: string;
  at: number;
  projects: DstktopProject[];
  projectsAt: number;
  threads: DstktopThread[];
  threadsAt: number;
  remote: {
    ok: boolean | null;
    error: string;
    checkedAt: number;
    uptime: string;
    load: number[];
    cores: number;
    memory: { total: number; used: number; available: number };
    disks: { mount: string; size: number; used: number; share: number }[];
    failed: { name: string; scope: string; description: string }[];
    running: number;
  };
  frontend: {
    fork: string;
    forkTag: string;
    appVersion: string;
    behind: boolean;
    devUp: boolean;
    devUrl: string;
  };
}

/** Polls dstktop. `error` is set while it doesn't answer; the last good state stays shown. */
export function useDstktop() {
  const [state, setState] = useState<DstktopState | null>(null);
  const [error, setError] = useState("");
  // oxlint-disable-next-line t3code/no-unreasoned-state-sync -- polls dstktop's local HTTP server on a timer while mounted
  useEffect(() => {
    let live = true;
    const read = async () => {
      try {
        const response = await fetch(DSTKTOP_URL, { cache: "no-store" });
        if (!response.ok) throw new Error(`dstktop answered ${response.status}`);
        const next = (await response.json()) as DstktopState;
        if (live) {
          setState(next);
          setError("");
        }
      } catch {
        if (live)
          setError(
            "dstktop isn't running. Start `dstktop` in a terminal, or `dstktopd` to serve without the screen.",
          );
      }
    };
    void read();
    const timer = window.setInterval(() => void read(), EVERY_MS);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, []);
  return { state, error };
}

function ago(at: number) {
  if (!at) return "never";
  const seconds = Math.max(0, Math.round((Date.now() - at) / 1000));
  if (seconds < 60) return `${seconds}s ago`;
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  return `${Math.floor(seconds / 86400)}d ago`;
}

function gb(bytes: number) {
  return `${(bytes / 1e9).toFixed(1)} GB`;
}

const STATE_LABEL: Record<DstktopThread["state"], string> = {
  waiting: "Waiting on you",
  running: "Running",
  unsettled: "To settle",
  settled: "Settled",
};

const STATE_TONE: Record<DstktopThread["state"], string> = {
  waiting: "bg-warning",
  running: "bg-success",
  unsettled: "bg-info",
  settled: "bg-muted-foreground",
};

function Section(props: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="rounded-lg border bg-card">
      <header className="flex items-baseline justify-between gap-3 border-b px-4 py-2.5">
        <h2 className="text-sm font-medium">{props.title}</h2>
        {props.note ? (
          <span className="truncate text-xs text-muted-foreground">{props.note}</span>
        ) : null}
      </header>
      <div className="px-4 py-3">{props.children}</div>
    </section>
  );
}

function threadPath(link: string) {
  const match = /^t3code:\/\/threads\/([^/]+)\/([^/?#]+)/.exec(link);
  return match ? `/${match[1]}/${match[2]}` : null;
}

function Threads({ threads }: { threads: DstktopThread[] }) {
  const navigate = useNavigate();
  if (!threads.length) return <p className="text-sm text-muted-foreground">Nothing open.</p>;
  const order: DstktopThread["state"][] = ["waiting", "running", "unsettled"];
  const sorted = [...threads].sort(
    (a, b) => order.indexOf(a.state) - order.indexOf(b.state) || b.updatedAt - a.updatedAt,
  );
  return (
    <ul className="flex flex-col gap-1">
      {sorted.map((thread) => {
        const path = threadPath(thread.link);
        return (
          <li key={thread.id}>
            <button
              type="button"
              disabled={!path}
              onClick={() => path && void navigate({ href: path })}
              className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-accent disabled:cursor-default"
            >
              <span className={cn("size-2 shrink-0 rounded-full", STATE_TONE[thread.state])} />
              <span className="min-w-0 flex-1 truncate">
                {thread.title}
                {thread.pending > 0 ? ` (${thread.pending})` : ""}
              </span>
              <span className="hidden shrink-0 text-xs text-muted-foreground sm:inline">
                {thread.project}
              </span>
              <span className="w-20 shrink-0 text-right text-xs text-muted-foreground">
                {STATE_LABEL[thread.state]}
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function Projects({ projects }: { projects: DstktopProject[] }) {
  const sorted = [...projects].sort(
    (a, b) =>
      b.threads.waiting - a.threads.waiting || b.lastAt - a.lastAt || a.name.localeCompare(b.name),
  );
  return (
    <table className="w-full text-sm">
      <thead>
        <tr className="text-left text-xs text-muted-foreground">
          <th className="pb-1.5 font-normal">Project</th>
          <th className="pb-1.5 font-normal">Git</th>
          <th className="hidden pb-1.5 font-normal md:table-cell">Stage</th>
          <th className="pb-1.5 text-right font-normal">Commit</th>
        </tr>
      </thead>
      <tbody>
        {sorted.map((project) => (
          <tr key={project.path} className="border-t align-top">
            <td className="py-1.5 pr-3">
              <div className="truncate">{project.name}</div>
              {!project.inKnowledge ? (
                <div className="text-xs text-warning">not in Knowledge</div>
              ) : null}
            </td>
            <td className="py-1.5 pr-3 whitespace-nowrap text-muted-foreground">
              {project.git
                ? [
                    project.branch,
                    project.dirty ? `●${project.dirty}` : "",
                    project.ahead ? `↑${project.ahead}` : "",
                    project.behind ? `↓${project.behind}` : "",
                  ]
                    .filter(Boolean)
                    .join(" ")
                : "no git"}
            </td>
            <td className="hidden max-w-md py-1.5 pr-3 text-muted-foreground md:table-cell">
              <div className="line-clamp-2">{project.stage}</div>
            </td>
            <td className="py-1.5 text-right whitespace-nowrap text-muted-foreground">
              {project.lastAt ? ago(project.lastAt) : "–"}
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

function Remote({ remote }: { remote: DstktopState["remote"] }) {
  if (remote.ok === null) return <p className="text-sm text-muted-foreground">Checking…</p>;
  if (!remote.ok) return <p className="text-sm text-error">Unreachable: {remote.error}</p>;
  const root = remote.disks.find((disk) => disk.mount === "/") ?? remote.disks[0];
  return (
    <div className="flex flex-col gap-2 text-sm">
      <div className="grid grid-cols-2 gap-x-4 gap-y-1 text-muted-foreground">
        <span>Up {remote.uptime}</span>
        <span>
          Load {remote.load[0]?.toFixed(2)} on {remote.cores} cores
        </span>
        <span>
          Memory {gb(remote.memory.used)} of {gb(remote.memory.total)}
        </span>
        <span>{root ? `Disk ${Math.round(root.share * 100)}% of ${gb(root.size)}` : "Disk –"}</span>
      </div>
      <div>
        {remote.failed.length ? (
          <ul className="flex flex-col gap-0.5">
            {remote.failed.map((service) => (
              <li key={`${service.scope}/${service.name}`} className="text-error">
                Failed: {service.name}{" "}
                <span className="text-muted-foreground">
                  ({service.scope}) {service.description}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <span className="text-success">All {remote.running} services running</span>
        )}
      </div>
    </div>
  );
}

function Frontend({ frontend }: { frontend: DstktopState["frontend"] }) {
  if (!frontend.fork)
    return <p className="text-sm text-muted-foreground">No fork checkout found.</p>;
  return (
    <div className="flex flex-col gap-1 text-sm text-muted-foreground">
      <span>
        Fork at <span className="text-foreground">{frontend.forkTag || "?"}</span>, app{" "}
        <span className="text-foreground">v{frontend.appVersion || "?"}</span>
        {frontend.behind ? (
          <span className="text-warning">
            {" "}
            · the app is newer: ctrl-f on t3code in dstktop starts the update thread
          </span>
        ) : (
          " · in step"
        )}
      </span>
      <span>
        Dev server{" "}
        {frontend.devUp ? (
          <span className="text-success">up at {frontend.devUrl}</span>
        ) : (
          "off · ctrl-v on t3code in dstktop starts it"
        )}
      </span>
    </div>
  );
}

export function DstktopPage() {
  const { state, error } = useDstktop();
  return (
    <SidebarInset
      {...workspaceAreaProps("dstktop", 1)}
      className="h-dvh min-h-0 overflow-hidden overscroll-y-none"
    >
      <div className="flex min-h-0 min-w-0 flex-1 flex-col bg-background">
        <WorkspacePageHeader electron={isElectron} className="border-b">
          <WorkspaceBreadcrumb ariaLabel="dstktop breadcrumb" className="flex-1">
            <WorkspaceBreadcrumbItem current>
              <WorkspaceBreadcrumbText>dstktop</WorkspaceBreadcrumbText>
            </WorkspaceBreadcrumbItem>
          </WorkspaceBreadcrumb>
          <span className="shrink-0 text-xs text-muted-foreground">
            {state ? `${state.host} · read ${ago(state.at)}` : ""}
          </span>
        </WorkspacePageHeader>
        <div className="min-h-0 flex-1 overflow-y-auto scrollbar-gutter-both">
          <div className="mx-auto flex max-w-5xl flex-col gap-4 p-4">
            {error ? (
              <p className="rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
                {error}
              </p>
            ) : null}
            {state ? (
              <>
                <Section title="Threads" note={`${state.threads.length} open`}>
                  <Threads threads={state.threads} />
                </Section>
                <div className="grid gap-4 md:grid-cols-2">
                  <Section
                    title="dstack-linux"
                    note={state.remote.checkedAt ? `checked ${ago(state.remote.checkedAt)}` : ""}
                  >
                    <Remote remote={state.remote} />
                  </Section>
                  <Section title="This frontend">
                    <Frontend frontend={state.frontend} />
                  </Section>
                </div>
                <Section
                  title="Projects"
                  note={`${state.projects.length} · git read ${ago(state.projectsAt)}`}
                >
                  <Projects projects={state.projects} />
                </Section>
              </>
            ) : null}
          </div>
        </div>
      </div>
    </SidebarInset>
  );
}
