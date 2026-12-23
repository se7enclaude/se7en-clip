import { useT } from "../i18n";

/** Bas de l'écran, façon console : les touches utiles (clavier et manette). */
export function HintsBar({ pad, onHelp }: { pad: boolean; onHelp: () => void }) {
  const t = useT();
  return (
    <footer className="chints">
      <span className="h opt">
        <span className="key">◀ ▶</span>
        {t("hints.move")}
      </span>
      <span className="h a">
        <span className="key round">A</span>
        <span className="key">{t("hints.enter")}</span>
        {t("hints.select")}
      </span>
      <span className="h">
        <span className="key round">B</span>
        <span className="key">{t("hints.esc")}</span>
        {t("hints.back")}
      </span>
      <span className="h opt">
        <span className="key">LB</span>
        <span className="key">RB</span>
        {t("hints.tabs")}
      </span>
      <span className="grow" />
      {pad && (
        <span className="pad">
          <span className="led" />
          {t("hints.pad")}
        </span>
      )}
      <button className="h link-button" style={{ color: "var(--text-2)", textDecoration: "none" }} onClick={onHelp}>
        <span className="key">?</span>
        {t("hints.help")}
      </button>
    </footer>
  );
}
