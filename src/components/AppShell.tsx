import { NavLink, useLocation, useNavigate } from "react-router-dom";
import { Icon } from "../lib/icons";
import { useCommandPalette } from "../lib/commands";
import clsx from "clsx";
import { useI18n, type MessageKey } from "../lib/i18n";
import type { ReactNode } from "react";

const WORK_NAV = [
  { to: "/", label: "workspace", icon: "house" },
  { to: "/print", label: "quickPrint", icon: "print" },
  { to: "/price", label: "priceDesk", icon: "calculator" },
] as const;

const REFERENCE_NAV = [
  { to: "/resources", label: "resources", icon: "folder" },
] as const;

const SECONDARY_NAV = [
  { to: "/support", label: "support", icon: "heart" },
  { to: "/about", label: "about", icon: "circle-info" },
] as const;

const MOBILE_NAV = [
  { to: "/", label: "home", icon: "house" },
  { to: "/print", label: "print", icon: "print" },
  { to: "/price", label: "price", icon: "calculator" },
  { to: "/resources", label: "tools", icon: "folder" },
] as const;

export function AppShell({
  children,
  onOpenModal,
}: {
  children: ReactNode;
  onOpenModal: (id: string) => void;
}) {
  const loc = useLocation();
  const nav = useNavigate();
  const palette = useCommandPalette();
  const { t } = useI18n();

  const onQuickPrintPage = loc.pathname === "/print";
  const runPrimaryAction = () => {
    if (onQuickPrintPage) {
      window.dispatchEvent(new CustomEvent("rekaluna:print-sheet"));
      return;
    }
    nav("/print");
  };
  const primaryActionLabel = onQuickPrintPage ? t("printSheet") : t("quickPrint");
  const sectionTitle = t(
    ((WORK_NAV.find((n) => n.to === loc.pathname)
      ?? REFERENCE_NAV.find((n) => n.to === loc.pathname)
      ?? SECONDARY_NAV.find((n) => n.to === loc.pathname)
      ?? { label: "workspace" }).label) as MessageKey,
  );

  return (
    <div className="min-h-full flex">
      <a className="skip-link" href="#main-content">{t("skipToContent")}</a>

      {/* Desktop sidebar ------------------------------------------------- */}
      <aside
        className="hidden md:flex w-[246px] shrink-0 flex-col border-r sticky top-0 h-screen"
        style={{ borderColor: "var(--line)", background: "var(--surface)" }}
      >
        <div className="px-4 pt-5 pb-4 flex items-center gap-2.5">
          <span
            className="w-9 h-9 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand)" }}
            aria-hidden="true"
          >
            <Icon name="print" />
          </span>
          <span className="min-w-0">
            <span className="block font-bold tracking-tight leading-none">Rekaluna</span>
            <span className="block text-[10px] uppercase tracking-[0.09em] text-muted mt-1.5">
              {t("printWorkspace")}
            </span>
          </span>
        </div>

        <nav className="px-3 flex-1 overflow-y-auto pb-4" aria-label={t("navigate")}>
          <NavGroup label={t("navWork")}>
            {WORK_NAV.map((item) => (
              <li key={item.to}>
                <NavItem {...item} labelText={t(item.label as MessageKey)} />
              </li>
            ))}
          </NavGroup>
          <NavGroup label={t("navReference")}>
            {REFERENCE_NAV.map((item) => (
              <li key={item.to}>
                <NavItem {...item} labelText={t(item.label as MessageKey)} />
              </li>
            ))}
          </NavGroup>
        </nav>

        <div className="px-3 pb-3 border-t pt-3" style={{ borderColor: "var(--line)" }}>
          <ul className="mb-2">
            {SECONDARY_NAV.map((item) => (
              <li key={item.to}>
                <NavItem {...item} labelText={t(item.label as MessageKey)} />
              </li>
            ))}
          </ul>
          <ul>
            <li>
              <NavItem to="/settings" icon="gear" labelText={t("settings")} />
            </li>
          </ul>
          <button
            onClick={() => palette.open()}
            className="mt-2 w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm text-muted hover:text-[color:var(--ink)] hover:bg-[color:var(--surface-3)] transition-colors text-left"
          >
            <Icon name="magnifying-glass" />
            <span className="flex-1">{t("searchCommands")}</span>
            <span className="kbd">Ctrl K</span>
          </button>
          <p className="px-3 pt-3 text-[10.5px] text-muted leading-relaxed">{t("localFirst")}</p>
        </div>
      </aside>

      {/* Main column ----------------------------------------------------- */}
      <div className="flex-1 flex flex-col min-w-0">
        <header
          className="h-14 px-4 md:px-5 border-b flex items-center gap-2 sticky top-0 z-30"
          style={{ borderColor: "var(--line)", background: "color-mix(in srgb, var(--surface) 92%, transparent)", backdropFilter: "blur(10px)" }}
        >
          {/* Mobile brand */}
          <span
            className="md:hidden w-8 h-8 rounded-lg flex items-center justify-center text-white shrink-0"
            style={{ background: "var(--brand)" }}
            aria-hidden="true"
          >
            <Icon name="print" size="sm" />
          </span>

          {/* Mobile section label */}
          <span className="md:hidden text-[13px] font-semibold truncate">{sectionTitle}</span>

          {/* Desktop search */}
          <button
            onClick={() => palette.open()}
            className="hidden md:flex items-center gap-2 px-3 h-9 rounded-lg border text-sm text-muted w-[300px] hover:border-[color:var(--brand-line)] transition-colors"
            style={{ borderColor: "var(--line)", background: "var(--surface)" }}
          >
            <Icon name="search" size="sm" />
            <span className="flex-1 text-left">{t("searchRekaluna")}</span>
            <span className="kbd">Ctrl K</span>
          </button>

          <div className="flex-1" />

          {/* Mobile search */}
          <button
            onClick={() => palette.open()}
            className="md:hidden icon-btn"
            aria-label={t("search")}
          >
            <Icon name="search" />
          </button>

          <button onClick={runPrimaryAction} className="btn btn-primary" title={primaryActionLabel}>
            <Icon name="print" />
            <span className="hidden md:inline">{primaryActionLabel}</span>
            <span className="sr-only md:hidden">{primaryActionLabel}</span>
          </button>
        </header>

        <main
          id="main-content"
          className="flex-1 px-4 md:px-6 py-4 md:py-6 pb-[calc(4.75rem+env(safe-area-inset-bottom))] md:pb-6 min-w-0"
          key={loc.pathname}
        >
          {children}
        </main>
      </div>

      {/* Mobile bottom navigation ---------------------------------------- */}
      <nav
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t flex items-stretch"
        style={{
          borderColor: "var(--line)",
          background: "color-mix(in srgb, var(--surface) 96%, transparent)",
          backdropFilter: "blur(10px)",
          paddingBottom: "env(safe-area-inset-bottom)",
        }}
        aria-label={t("navigate")}
      >
        {MOBILE_NAV.map((item) => {
          const isActive = item.to === "/" ? loc.pathname === "/" : loc.pathname.startsWith(item.to);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/"}
              aria-current={isActive ? "page" : undefined}
              className={clsx(
                "flex-1 flex flex-col items-center justify-center gap-1 pt-2 pb-2.5 text-[11px] font-medium relative transition-colors",
                isActive ? "text-[color:var(--brand-text)]" : "text-muted",
              )}
            >
              {isActive && (
                <span
                  aria-hidden="true"
                  className="absolute top-0 left-1/2 -translate-x-1/2 w-8 h-[3px] rounded-b"
                  style={{ background: "var(--brand)" }}
                />
              )}
              <Icon name={item.icon} className="text-[17px]" />
              <span>{t(item.label as MessageKey)}</span>
            </NavLink>
          );
        })}
        <button
          onClick={() => onOpenModal("more")}
          className="flex-1 flex flex-col items-center justify-center gap-1 pt-2 pb-2.5 text-[11px] font-medium text-muted"
          aria-haspopup="dialog"
        >
          <Icon name="bars" className="text-[17px]" />
          <span>{t("more")}</span>
        </button>
      </nav>
    </div>
  );
}

function NavGroup({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="mb-4">
      <div className="px-3 pb-1.5 label">{label}</div>
      <ul className="space-y-0.5">{children}</ul>
    </div>
  );
}

function NavItem({
  to,
  icon,
  labelText,
}: {
  to: string;
  icon: string;
  labelText: string;
}) {
  return (
    <NavLink
      to={to}
      end={to === "/"}
      className={({ isActive }) =>
        clsx(
          "flex items-center gap-2.5 px-3 py-2 rounded-lg text-sm transition-colors",
          isActive
            ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-text)] font-semibold"
            : "text-[color:var(--ink)] hover:bg-[color:var(--surface-3)]",
        )
      }
    >
      <Icon name={icon} />
      <span className="truncate">{labelText}</span>
    </NavLink>
  );
}
