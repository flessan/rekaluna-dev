import { useMemo, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../lib/icons";
import { useStorage } from "../lib/storage-hooks";
import { format, storage } from "../lib/storage";
import { useI18n, type MessageKey } from "../lib/i18n";
import { usePageMotion } from "../lib/motion";
import { Field, Segmented } from "../components/ui";
import { useToast } from "../lib/toast";
import { PAPER_PRESETS, normalizePaperSize } from "../features/quickprint/paper";

function greetingKey() {
  const hour = new Date().getHours();
  if (hour < 11) return "morning" as const;
  if (hour < 15) return "afternoon" as const;
  if (hour < 20) return "evening" as const;
  return "welcomeBack" as const;
}

const START = [
  { to: "/print", label: "startPrintTitle", desc: "startPrintDesc", icon: "print", tone: "brand" },
  { to: "/print?tool=photo-sheet", label: "startSheetTitle", desc: "startSheetDesc", icon: "image", tone: "plain" },
  { to: "/price", label: "startPriceTitle", desc: "startPriceDesc", icon: "calculator", tone: "plain" },
] as const;

function timeAgo(ts: number, locale: "en" | "id"): string {
  const s = Math.floor((Date.now() - ts) / 1000);
  if (s < 60) return locale === "id" ? "baru saja" : "just now";
  const m = Math.floor(s / 60);
  if (m < 60) return locale === "id" ? `${m} menit lalu` : `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return locale === "id" ? `${h} jam lalu` : `${h}h ago`;
  const d = Math.floor(h / 24);
  return locale === "id" ? `${d} hari lalu` : `${d}d ago`;
}

export default function WorkspacePage() {
  const { data, update } = useStorage();
  const nav = useNavigate();
  const { t, locale } = useI18n();
  const toast = useToast();
  const pageRef = useRef<HTMLDivElement>(null);
  usePageMotion(pageRef, "workspace");

  const recents = useMemo(() => data.recents.slice(0, 6), [data.recents]);
  const pinned = data.favorites;
  const printPrefs = data.settings.print;

  const setPrintPrefs = (patch: Partial<typeof printPrefs>) =>
    update((d) => ({ ...d, settings: { ...d.settings, print: { ...d.settings.print, ...patch } } }));

  const togglePin = (id: string) => {
    update((d) => {
      const exists = d.favorites.find((f) => f.id === id);
      return {
        ...d,
        favorites: exists
          ? d.favorites.filter((f) => f.id !== id)
          : [...d.favorites, {
              id,
              kind: "tool" as const,
              label: t(labelForTarget(id)),
              icon: iconForTarget(id),
              target: id,
            }],
      };
    });
  };

  const openFavorite = (target: string, kind: string) => {
    if (kind === "tool" || kind === "action") {
      nav(target);
      return;
    }
    window.open(target, "_blank", "noopener,noreferrer");
    storage.addRecent({ kind: "resource", label: target });
  };

  return (
    <div ref={pageRef} className="max-w-6xl mx-auto space-y-7">
      {/* Greeting ------------------------------------------------------- */}
      <header className="flex flex-wrap items-end justify-between gap-3 motion-enter">
        <div className="min-w-0">
          <h1 className="text-[26px] md:text-3xl font-bold tracking-tight leading-tight">
            {t(greetingKey())}
          </h1>
          <p className="text-sm text-muted mt-1.5">{t("workspaceTagline")}</p>
        </div>
        <span className="chip">
          <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 inline-block" aria-hidden="true" />
          {t("localOnly")}
        </span>
      </header>

      {/* Start ---------------------------------------------------------- */}
      <section className="motion-enter">
        <h2 className="label mb-3">{t("startSection")}</h2>
        <div className="grid gap-3 sm:grid-cols-3">
          {START.map((item) => (
            <button
              key={item.to}
              onClick={() => nav(item.to)}
              className={
                "group text-left rounded-xl border p-4 flex flex-col gap-3 transition-colors " +
                (item.tone === "brand"
                  ? "text-white border-transparent"
                  : "border-[color:var(--line)] bg-[color:var(--surface)] hover:border-[color:var(--brand-line)]")
              }
              style={item.tone === "brand" ? { background: "var(--brand)" } : undefined}
            >
              <span
                className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
                style={
                  item.tone === "brand"
                    ? { background: "rgba(255,255,255,0.16)", color: "#fff" }
                    : { background: "var(--brand-soft)", color: "var(--brand-text)" }
                }
              >
                <Icon name={item.icon} />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold leading-snug">{t(item.label)}</span>
                <span
                  className="block text-[12.5px] mt-1 leading-relaxed"
                  style={{ color: item.tone === "brand" ? "rgba(255,255,255,0.82)" : "var(--muted)" }}
                >
                  {t(item.desc)}
                </span>
              </span>
            </button>
          ))}
        </div>
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px] items-start">
        <div className="space-y-5 min-w-0">
          {/* Pinned tools ------------------------------------------------ */}
          <section className="motion-enter">
            <div className="flex items-center justify-between gap-3 mb-2.5">
              <h2 className="label">{t("pinnedTools")}</h2>
              {pinned.length > 0 && (
                <span className="text-[11px] text-muted">{pinned.length}</span>
              )}
            </div>
            {pinned.length === 0 ? (
              <div className="card p-5">
                <p className="text-sm text-muted leading-relaxed">{t("noFavorites")}</p>
              </div>
            ) : (
              <ul className="grid gap-2 sm:grid-cols-2">
                {pinned.map((favorite) => (
                  <li key={favorite.id}>
                    <div className="card flex items-center gap-2 pr-1.5 transition-colors hover:border-[color:var(--brand-line)]">
                      <button
                        onClick={() => openFavorite(favorite.target, favorite.kind)}
                        className="flex-1 min-w-0 flex items-center gap-2.5 px-3 py-3 text-left"
                      >
                        <span
                          className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                          style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
                        >
                          <Icon name={favorite.icon} size="sm" />
                        </span>
                        <span className="flex-1 truncate text-sm font-medium">{favorite.label}</span>
                      </button>
                      <button
                        onClick={() => togglePin(favorite.id)}
                        className="icon-btn !w-9 !h-9 text-muted hover:text-[color:var(--brand-text)]"
                        aria-label={t("removeFavorite")}
                        title={t("removeFavorite")}
                      >
                        <Icon name="xmark" size="sm" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Price list --------------------------------------------------- */}
          {data.services.length > 0 && (
            <section className="motion-enter">
              <div className="flex items-end justify-between gap-3 mb-2.5">
                <h2 className="label">{t("priceListTitle")}</h2>
                <span className="text-[11.5px] text-muted">{t("priceListHint")}</span>
              </div>
              <ul className="card divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
                {data.services.slice(0, 6).map((service) => (
                  <li key={service.id}>
                    <button
                      className="w-full flex items-center gap-3 px-3.5 py-2.5 text-left hover:bg-[color:var(--surface-3)] transition-colors"
                      onClick={() => {
                        navigator.clipboard?.writeText(String(service.price)).then(
                          () => toast.push(t("priceCopied")),
                          () => toast.push(t("priceCopied")),
                        );
                      }}
                    >
                      <span className="flex-1 min-w-0 text-sm truncate">{service.name}</span>
                      <span className="num text-sm font-semibold shrink-0" style={{ color: "var(--brand-text)" }}>
                        {format.rupiah(service.price)}
                      </span>
                      <Icon name="copy" size="sm" className="text-muted shrink-0" />
                    </button>
                  </li>
                ))}
              </ul>
            </section>
          )}

          {/* Recent ------------------------------------------------------ */}
          <section className="motion-enter">
            <h2 className="label mb-2.5">{t("recent")}</h2>
            {recents.length === 0 ? (
              <div className="card p-5">
                <p className="text-sm text-muted leading-relaxed">{t("nothingRecent")}</p>
              </div>
            ) : (
              <ul className="card divide-y overflow-hidden" style={{ borderColor: "var(--line)" }}>
                {recents.map((item) => (
                  <li key={item.id} className="flex items-center gap-3 px-3.5 py-3">
                    <span
                      className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
                      style={{ background: "var(--surface-2)", color: "var(--muted)" }}
                    >
                      <Icon
                        name={
                          item.kind === "print"
                            ? "print"
                            : item.kind === "price"
                              ? "cash"
                              : item.kind === "resource"
                                ? "folder"
                                : "calculator"
                        }
                        size="sm"
                      />
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="block text-sm font-medium truncate">{item.label}</span>
                      <span className="block text-[11.5px] text-muted mt-0.5">
                        {timeAgo(item.createdAt, locale)}
                        {item.meta ? ` · ${item.meta}` : ""}
                      </span>
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>

        <div className="space-y-5 min-w-0">
          {/* Print defaults --------------------------------------------- */}
          <section className="card p-4 space-y-4 motion-enter">
            <div>
              <h2 className="label">{t("printDefaults")}</h2>
              <p className="text-[12px] text-muted mt-1.5 leading-relaxed">{t("printDefaultsHint")}</p>
            </div>
            <Field label={t("paperSize")}>
              <select
                className="input"
                value={normalizePaperSize(printPrefs.paper)}
                onChange={(event) => setPrintPrefs({ paper: event.target.value })}
              >
                {PAPER_PRESETS.map((paper) => (
                  <option key={paper.id} value={paper.id}>
                    {paper.label} · {paper.w}×{paper.h} mm
                  </option>
                ))}
              </select>
            </Field>
            <Field label={t("orientation")}>
              <Segmented
                label={t("orientation")}
                value={printPrefs.orientation}
                onChange={(value) => setPrintPrefs({ orientation: value })}
                options={[
                  { value: "portrait", label: t("portrait"), icon: "mobile" },
                  { value: "landscape", label: t("landscape"), icon: "image" },
                ] as const}
              />
            </Field>
            <Field label={t("margin")}>
              <Segmented
                label={t("margin")}
                size="sm"
                value={printPrefs.margin}
                onChange={(value) => setPrintPrefs({ margin: value })}
                options={[
                  { value: "none", label: t("noMargin") },
                  { value: "small", label: t("small") },
                  { value: "normal", label: t("normal") },
                  { value: "large", label: t("large") },
                ] as const}
              />
            </Field>
          </section>

          {/* Device ------------------------------------------------------ */}
          <section className="card p-4 space-y-3 motion-enter">
            <h2 className="label">{t("deviceCard")}</h2>
            <p className="text-[12.5px] text-muted leading-relaxed">{t("deviceCardHint")}</p>
            <hr className="perf" />
            <div className="flex flex-wrap gap-2">
              <span className="chip chip-strong">
                <Icon name="shield" size="xs" /> {t("localOnlyShort")}
              </span>
              <span className="chip">
                <Icon name="wifi" size="xs" /> {t("offlineReady")}
              </span>
            </div>
          </section>

          {/* Shortcuts --------------------------------------------------- */}
          <section className="card p-4 motion-enter hidden lg:block">
            <h2 className="label mb-3">{t("keyboardFirst")}</h2>
            <dl className="space-y-2 text-[12.5px]">
              {[
                ["Ctrl K", "commandSearch"],
                ["Ctrl V", "pasteIntoPrint"],
                ["Ctrl P", "printSheet"],
                ["Esc", "closePanels"],
              ].map(([key, label]) => (
                <div key={key} className="flex items-center gap-2.5">
                  <dt className="kbd">{key}</dt>
                  <dd className="text-muted">{t(label as MessageKey)}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>
      </div>
    </div>
  );
}

function labelForTarget(id: string): MessageKey {
  switch (id) {
    case "/print":
      return "quickPrint";
    case "/price":
      return "priceDesk";
    case "/resources":
      return "resources";
    case "/support":
      return "support";
    default:
      return "favorite";
  }
}

function iconForTarget(id: string): string {
  switch (id) {
    case "/print":
      return "print";
    case "/price":
      return "calculator";
    case "/resources":
      return "folder";
    case "/support":
      return "heart";
    default:
      return "star";
  }
}
