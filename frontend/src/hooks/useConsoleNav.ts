import { useEffect, useState } from "react";
import { Page, useApp } from "../store/app";

/** Onglets parcourus par LB / RB (Q / E, Page préc. / Page suiv.), dans l'ordre de la barre du haut. */
export const TAB_ORDER: Page[] = ["clips", "queue", "history", "settings"];

export type Dir = "left" | "right" | "up" | "down";

const FOCUSABLE =
  'button:not([disabled]), a[href], input:not([disabled]):not([type="hidden"]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';

function typingIn(el: Element | null): boolean {
  if (!el) return false;
  const h = el as HTMLElement;
  if (h.isContentEditable) return true;
  if (el.tagName === "TEXTAREA" || el.tagName === "SELECT") return true;
  if (el.tagName === "INPUT") {
    const type = (el as HTMLInputElement).type;
    return !["checkbox", "radio", "button", "submit"].includes(type);
  }
  return false;
}

function visible(el: HTMLElement): boolean {
  if (!el.getClientRects().length) return false;
  if (el.closest("[inert], [aria-hidden='true']")) return false;
  const s = getComputedStyle(el);
  return s.visibility !== "hidden" && s.pointerEvents !== "none";
}

/** La zone où l'on se déplace : la fenêtre ouverte si il y en a une, sinon toute l'app. */
function scope(): ParentNode {
  const modals = document.querySelectorAll<HTMLElement>(".modal");
  return modals.length ? modals[modals.length - 1] : document.querySelector(".app") ?? document;
}

function focusables(root: ParentNode): HTMLElement[] {
  return [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter(visible);
}

export function focusEl(el: HTMLElement) {
  // focusVisible : l'anneau de focus s'affiche même quand on vient de la manette
  (el.focus as (o?: object) => void)({ preventScroll: true, focusVisible: true });
  el.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function focusFirst(): boolean {
  const root = scope();
  const page = root === document.querySelector(".app") ? document.querySelector(".page:not(.hidden)") : null;
  const list = focusables(page ?? root);
  const first = list.find((el) => el.matches(".btn-primary")) ?? list[0] ?? focusables(root)[0];
  if (!first) return false;
  focusEl(first);
  return true;
}

/** Déplacement spatial : l'élément le plus proche dans la direction voulue, en privilégiant la même ligne / colonne. */
export function moveFocus(dir: Dir): boolean {
  const root = scope();
  const items = focusables(root);
  const cur = document.activeElement as HTMLElement | null;
  if (!cur || cur === document.body || !items.includes(cur)) return focusFirst();
  const r = cur.getBoundingClientRect();
  const cx = r.left + r.width / 2;
  const cy = r.top + r.height / 2;
  let best: HTMLElement | null = null;
  let bestScore = Infinity;
  for (const el of items) {
    if (el === cur || el.contains(cur) || cur.contains(el)) continue;
    const o = el.getBoundingClientRect();
    const ox = o.left + o.width / 2;
    const oy = o.top + o.height / 2;
    let primary: number;
    let secondary: number;
    if (dir === "left" || dir === "right") {
      if (dir === "right" ? ox <= cx + 2 : ox >= cx - 2) continue;
      primary = dir === "right" ? o.left - r.right : r.left - o.right;
      const gap = Math.max(0, Math.max(r.top, o.top) - Math.min(r.bottom, o.bottom));
      secondary = gap * 3 + Math.abs(oy - cy) * 0.3;
    } else {
      if (dir === "down" ? oy <= cy + 2 : oy >= cy - 2) continue;
      primary = dir === "down" ? o.top - r.bottom : r.top - o.bottom;
      const gap = Math.max(0, Math.max(r.left, o.left) - Math.min(r.right, o.right));
      secondary = gap * 3 + Math.abs(ox - cx) * 0.15;
    }
    const score = Math.max(primary, 0) + secondary;
    if (score < bestScore) {
      bestScore = score;
      best = el;
    }
  }
  if (!best) return false;
  focusEl(best);
  return true;
}

/** Retour (B / Échap) : ferme la fenêtre ouverte (géré par la fenêtre elle-même), sinon le bouton « retour » de la page. */
function back(): boolean {
  if (document.querySelector(".modal-backdrop, .select.open")) return false;
  const btn = [...document.querySelectorAll<HTMLElement>(".page:not(.hidden) [data-back]")].find(visible);
  if (!btn) return false;
  btn.click();
  return true;
}

function sendKey(key: string) {
  const target = (document.activeElement as HTMLElement | null) ?? document.body;
  target.dispatchEvent(new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true }));
}

function switchTab(step: 1 | -1) {
  const { page, setPage } = useApp.getState();
  const n = TAB_ORDER.length;
  const i = TAB_ORDER.indexOf(page);
  // depuis les logs (hors de la liste) : RB va au premier onglet, LB au dernier
  setPage(i === -1 ? TAB_ORDER[step === 1 ? 0 : n - 1] : TAB_ORDER[(i + step + n) % n]);
}

type Btn = "A" | "B" | "X" | "Y" | "LB" | "RB" | "start" | Dir;
const PAD_BTN: Record<number, Btn> = { 0: "A", 1: "B", 2: "X", 3: "Y", 4: "LB", 5: "RB", 9: "start", 12: "up", 13: "down", 14: "left", 15: "right" };

/**
 * Navigation façon console, au clavier et à la manette (API Gamepad, comme Seventh OS) :
 * flèches / croix / stick = se déplacer, Entrée / A = valider, Échap / B = retour,
 * Q E / Page préc. Page suiv. / LB RB = changer d'onglet, Menu = raccourcis.
 * Renvoie true quand une manette est branchée (la barre du bas l'affiche).
 */
export function useConsoleNav(openHelp: () => void): boolean {
  const [pad, setPad] = useState(false);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.ctrlKey || e.altKey || e.metaKey) return;
      const target = e.target as HTMLElement | null;
      const typing = typingIn(target);
      if (e.key === "Escape") {
        if (!typing && back()) e.preventDefault();
        return;
      }
      if (typing) {
        // un champ d'une ligne n'utilise pas ↑ ↓ : on en sort comme à la manette
        if (target instanceof HTMLInputElement && (e.key === "ArrowUp" || e.key === "ArrowDown") && !target.closest(".select")) {
          if (moveFocus(e.key === "ArrowUp" ? "up" : "down")) e.preventDefault();
        }
        return;
      }
      if (target?.closest(".select.open, .compare, .cue-list, .sub-tl, video")) return;
      if (target instanceof HTMLInputElement && target.type === "range") return;
      const dirs: Record<string, Dir> = { ArrowLeft: "left", ArrowRight: "right", ArrowUp: "up", ArrowDown: "down" };
      const dir = dirs[e.key];
      if (dir) {
        if (moveFocus(dir)) e.preventDefault();
        return;
      }
      if (e.shiftKey) return;
      const k = e.key.toLowerCase();
      if (k === "q" || e.key === "PageUp") {
        e.preventDefault();
        switchTab(-1);
      } else if (k === "e" || e.key === "PageDown") {
        e.preventDefault();
        switchTab(1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  useEffect(() => {
    if (!navigator.getGamepads) return;
    let raf = 0;
    let prev: Partial<Record<Btn, boolean>> = {};
    const next: Partial<Record<Btn, number>> = {};
    const seen = new Set<number>();

    const press = (b: Btn) => {
      const selectOpen = document.querySelector(".select.open");
      if (b === "up" || b === "down" || b === "left" || b === "right") {
        if (selectOpen && (b === "up" || b === "down")) sendKey(b === "up" ? "ArrowUp" : "ArrowDown");
        else moveFocus(b);
      } else if (b === "A") {
        const el = document.activeElement as HTMLElement | null;
        if (selectOpen) sendKey("Enter");
        else if (!el || el === document.body || !visible(el)) focusFirst();
        else if (typingIn(el)) el.focus();
        else el.click();
      } else if (b === "B") {
        if (!back()) sendKey("Escape");
      } else if (b === "LB") switchTab(-1);
      else if (b === "RB") switchTab(1);
      else if (b === "start") openHelp();
    };

    const poll = () => {
      const gps = [...navigator.getGamepads()].filter((g): g is Gamepad => !!g && g.mapping === "standard");
      const now = performance.now();
      const cur: Partial<Record<Btn, boolean>> = {};
      for (const g of gps) {
        const fresh = !seen.has(g.index);
        seen.add(g.index);
        for (const [i, name] of Object.entries(PAD_BTN)) if (g.buttons[Number(i)]?.pressed) cur[name] = true;
        const x = g.axes[0] || 0;
        const y = g.axes[1] || 0;
        if (x < -0.6) cur.left = true;
        if (x > 0.6) cur.right = true;
        if (y < -0.6) cur.up = true;
        if (y > 0.6) cur.down = true;
        // ce qui est déjà enfoncé quand la manette apparaît (stick qui dérive) est ignoré jusqu'au relâchement
        if (fresh) Object.assign(prev, cur);
      }
      if (document.hasFocus()) {
        for (const name of Object.keys(cur) as Btn[]) {
          const dir = name === "up" || name === "down" || name === "left" || name === "right";
          if (!prev[name]) {
            press(name);
            next[name] = now + 380;
          } else if (dir && now >= (next[name] ?? 0)) {
            press(name);
            next[name] = now + 130;
          }
        }
      }
      prev = cur;
      raf = gps.length ? requestAnimationFrame(poll) : 0;
    };

    const start = () => {
      setPad(true);
      if (!raf) raf = requestAnimationFrame(poll);
    };
    const stop = () => {
      const still = [...navigator.getGamepads()].some(Boolean);
      setPad(still);
    };
    window.addEventListener("gamepadconnected", start);
    window.addEventListener("gamepaddisconnected", stop);
    if ([...navigator.getGamepads()].some(Boolean)) start();
    return () => {
      window.removeEventListener("gamepadconnected", start);
      window.removeEventListener("gamepaddisconnected", stop);
      cancelAnimationFrame(raf);
    };
  }, [openHelp]);

  return pad;
}
