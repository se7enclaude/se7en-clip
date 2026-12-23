import clsx from "clsx";
import { Clapperboard, History, ListOrdered, ScrollText, Settings as SettingsIcon } from "lucide-react";
import { ReactNode, useEffect, useMemo, useState } from "react";
import { resolveLang, useT } from "../i18n";
import { Page, useApp } from "../store/app";

export function Wordmark({ size = 26, onClick }: { size?: number; onClick?: () => void }) {
  return (
    <span className="wordmark brand" style={{ fontSize: size }} onClick={onClick} role={onClick ? "button" : undefined} title={onClick ? "se7en" : undefined}>
      <b style={{ fontSize: size }}>
        SE<span className="seven">7</span>EN
      </b>
      <i style={{ fontSize: size }}>CLIP</i>
    </span>
  );
}

export const TABS: { id: Page; key: string; icon: ReactNode }[] = [
  { id: "clips", key: "nav.clips", icon: <Clapperboard size={15} /> },
  { id: "queue", key: "nav.queue", icon: <ListOrdered size={15} /> },
  { id: "history", key: "nav.history", icon: <History size={15} /> },
];

function useClock() {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  return now;
}

/** Barre système de la console : voyant + nom, onglets (LB / RB), état du GPU, logs, réglages, heure. */
export function TopBar({ onLogo }: { onLogo: () => void }) {
  const t = useT();
  const page = useApp((s) => s.page);
  const setPage = useApp((s) => s.setPage);
  const jobs = useApp((s) => s.jobs);
  const hw = useApp((s) => s.hardware);
  const caps = useApp((s) => s.capabilities);
  const connected = useApp((s) => s.connected);
  const language = useApp((s) => s.settings?.general.language);
  const now = useClock();

  const active = useMemo(() => Object.values(jobs).filter((j) => ["waiting", "analyzing", "downloading", "processing"].includes(j.status)).length, [jobs]);
  const gpu = hw?.gpus?.[0];
  const aiReady = caps?.backends.some((b) => b.id !== "classic" && b.available);
  const status = !connected
    ? { cls: "off", text: t("app.reconnecting") }
    : gpu && aiReady
      ? { cls: "ok", text: t("top.gpuReady") }
      : gpu
        ? { cls: "warn", text: t("top.gpuNoAi") }
        : { cls: "warn", text: t("top.cpuOnly") };
  const tip = gpu
    ? `${gpu.name}\n${gpu.utilization ?? "—"}% · ${gpu.temperature ?? "—"}°C · VRAM ${gpu.vram_used_mb != null ? (gpu.vram_used_mb / 1024).toFixed(1) : "—"} / ${((gpu.vram_total_mb ?? 0) / 1024).toFixed(0)} GB`
    : undefined;
  const locale = resolveLang(language ?? "system") === "fr" ? "fr-FR" : "en-GB";
  const clock = now.toLocaleTimeString(locale, { hour: "2-digit", minute: "2-digit" });
  const date = now.toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" }).replace(/\./g, "");

  return (
    <header className="topbar">
      <button className="brand" onClick={onLogo} title="se7en Clip">
        <span className="power" aria-hidden />
        <b>
          SE<span className="seven">7</span>EN
        </b>
        <i>CLIP</i>
      </button>
      <nav className="ctabs" aria-label={t("nav.workspace")}>
        <span className="key" aria-hidden>
          LB
        </span>
        {TABS.map((tab) => {
          const on = page === tab.id;
          return (
            <button key={tab.id} className={clsx("ctab", on && "on")} onClick={() => setPage(tab.id)} aria-current={on ? "page" : undefined}>
              {tab.icon}
              <span className="ctab-label">{t(tab.key)}</span>
              {tab.id === "queue" && active > 0 && <span className="tab-badge">{active}</span>}
            </button>
          );
        })}
        <span className="key" aria-hidden>
          RB
        </span>
      </nav>
      <div className="spacer" />
      <div className="sys">
        <span className={`cstatus ${status.cls}`} data-tip={tip}>
          <span className="led" />
          {status.text}
          {gpu && connected && <span className="topbar-extra">· {gpu.temperature ?? "—"}°C · {gpu.utilization ?? 0}%</span>}
        </span>
        <button className={clsx("sysbtn", page === "logs" && "on")} data-tip={t("nav.logs")} aria-label={t("nav.logs")} onClick={() => setPage("logs")}>
          <ScrollText size={18} />
        </button>
        <button className={clsx("sysbtn", page === "settings" && "on")} data-tip={t("nav.settings")} aria-label={t("nav.settings")} onClick={() => setPage("settings")}>
          <SettingsIcon size={18} />
        </button>
        <span className="csep" aria-hidden />
        <div className="ctime" aria-hidden>
          <span className="cclock">{clock}</span>
          <span className="cdate">{date}</span>
        </div>
      </div>
    </header>
  );
}
