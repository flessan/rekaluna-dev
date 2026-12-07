import { useEffect, useRef, useState } from "react";
import { Icon } from "../lib/icons";
import { storage, format, type ThemeMode } from "../lib/storage";
import { useStorage } from "../lib/storage-hooks";
import { applyTheme } from "../lib/theme";
import { useToast } from "../lib/toast";
import { useI18n, type MessageKey } from "../lib/i18n";
import { usePageMotion } from "../lib/motion";
import { Field, Segmented } from "../components/ui";
import { PAPER_PRESETS } from "../features/quickprint/paper";

export default function SettingsPage() {
  const { data, update, reset } = useStorage();
  const toast = useToast();
  const { t, locale, setLocale } = useI18n();
  const s = data.settings;
  const fileRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  usePageMotion(pageRef, "settings");

  const [moneyInput, setMoneyInput] = useState(s.quickMoney.map((n) => String(n)).join(", "));
  useEffect(() => {
    setMoneyInput(s.quickMoney.map((n) => String(n)).join(", "));
  }, [s.quickMoney]);

  const setTheme = (theme: ThemeMode) => {
    update((d) => ({ ...d, settings: { ...d.settings, theme } }));
    applyTheme(theme);
  };

  const setPrint = (patch: Partial<typeof s.print>) =>
    update((d) => ({ ...d, settings: { ...d.settings, print: { ...d.settings.print, ...patch } } }));

  const setPhotoSheet = (patch: Partial<typeof s.photoSheet>) =>
    update((d) => ({ ...d, settings: { ...d.settings, photoSheet: { ...d.settings.photoSheet, ...patch } } }));

  const saveQuickMoney = () => {
    const nums = moneyInput
      .split(/[,\s]+/)
      .map((x) => Number(x.replace(/[^0-9]/g, "")))
      .filter((n) => Number.isFinite(n) && n > 0);
    if (nums.length === 0) {
      toast.push(t("addAmountError"), "error");
      return;
    }
    update((d) => ({ ...d, settings: { ...d.settings, quickMoney: nums } }));
    toast.push(t("quickMoneySaved"));
  };

  const doExport = () => {
    const blob = new Blob([storage.export()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `rekaluna-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast.push(t("dataExported"));
  };

  const doImport = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      const ok = storage.import(String(reader.result));
      toast.push(ok ? t("dataImported") : t("importFailed"), ok ? "success" : "error");
      if (ok) {
        applyTheme(storage.getAll().settings.theme);
      }
    };
    reader.readAsText(file);
  };

  const doClear = () => {
    if (!confirm(t("clearConfirm"))) return;
    reset();
    applyTheme(storage.getAll().settings.theme);
    toast.push(t("dataCleared"));
  };

  const shortcuts: [string, MessageKey][] = [
    ["Ctrl K", "shortcutSearch"],
    ["Ctrl V", "shortcutPaste"],
    ["Ctrl P", "shortcutPrint"],
    ["Esc", "shortcutClose"],
    ["Arrow keys", "shortcutMove"],
    ["Ctrl A", "shortcutSelectAll"],
    ["Ctrl Z", "shortcutUndo"],
    ["Ctrl 0", "shortcutFit"],
    ["Ctrl + / -", "shortcutZoom"],
    ["Up / Down / Enter", "shortcutNavigate"],
  ];

  return (
    <div ref={pageRef} className="max-w-4xl mx-auto space-y-6">
      <header>
        <h1 className="text-[24px] md:text-3xl font-bold tracking-tight">{t("settingsTitle")}</h1>
        <p className="text-sm text-muted mt-1.5">{t("settingsSubtitle")}</p>
      </header>

      <div className="grid md:grid-cols-2 gap-4 items-start">
        {/* Printing ------------------------------------------------------ */}
        <section className="card p-4 md:p-5 space-y-4">
          <SectionTitle icon="print" title={t("printingDefaults")} />
          <Field label={t("paperSize")}>
            <select className="input" value={s.print.paper} onChange={(e) => setPrint({ paper: e.target.value })}>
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
              value={s.print.orientation}
              onChange={(value) => setPrint({ orientation: value })}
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
              value={s.print.margin}
              onChange={(value) => setPrint({ margin: value })}
              options={[
                { value: "none", label: t("noMargin") },
                { value: "small", label: t("small") },
                { value: "normal", label: t("normal") },
                { value: "large", label: t("large") },
              ] as const}
            />
          </Field>
          <Field label={t("paperBackground")}>
            <div className="flex items-center gap-3">
              <input
                type="color"
                aria-label={t("chooseBackground")}
                value={/^#[\da-f]{6}$/i.test(s.print.background) ? s.print.background : "#FFFFFF"}
                onChange={(event) => setPrint({ background: event.target.value.toUpperCase() })}
                className="w-12 h-10 rounded-lg border cursor-pointer bg-transparent"
                style={{ borderColor: "var(--line)" }}
              />
              <span className="text-[12px] text-muted leading-relaxed">{t("colorPrintNote")}</span>
            </div>
          </Field>
        </section>

        {/* Photo sheet ---------------------------------------------------- */}
        <section className="card p-4 md:p-5 space-y-4">
          <SectionTitle icon="image" title={t("photoSheetSettings")} />
          <Field label={t("paperSize")}>
            <select className="input" value={s.photoSheet.paper} onChange={(e) => setPhotoSheet({ paper: e.target.value })}>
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
              value={s.photoSheet.orientation}
              onChange={(value) => setPhotoSheet({ orientation: value })}
              options={[
                { value: "portrait", label: t("portrait"), icon: "mobile" },
                { value: "landscape", label: t("landscape"), icon: "image" },
              ] as const}
            />
          </Field>
          <Field label={t("chooseLayout")}>
            <Segmented
              label={t("chooseLayout")}
              size="sm"
              value={String(s.photoSheet.perPage)}
              onChange={(value) => setPhotoSheet({ perPage: Number(value) as typeof s.photoSheet.perPage })}
              options={[
                { value: "2", label: "2" },
                { value: "4", label: "4" },
                { value: "6", label: "6" },
                { value: "9", label: "9" },
                { value: "16", label: "16" },
              ] as const}
            />
          </Field>
          <Field label={t("photoPlacement")}>
            <Segmented
              label={t("photoPlacement")}
              value={s.photoSheet.fit}
              onChange={(value) => setPhotoSheet({ fit: value })}
              options={[
                { value: "fit", label: t("fit") },
                { value: "crop", label: t("fill") },
              ] as const}
            />
          </Field>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              className="check"
              checked={s.photoSheet.cutLines}
              onChange={(event) => setPhotoSheet({ cutLines: event.target.checked })}
            />
            <span>{t("cutLines")}</span>
          </label>
          <label className="flex items-center gap-2.5 text-sm cursor-pointer">
            <input
              type="checkbox"
              className="check"
              checked={s.photoSheet.autoRotate}
              onChange={(event) => setPhotoSheet({ autoRotate: event.target.checked })}
            />
            <span>{t("autoRotate")}</span>
          </label>
          <Field label={t("gapMm")}>
            <div className="flex items-center gap-3">
              <input
                type="range"
                aria-label={t("gapMm")}
                min="0"
                max="12"
                step="0.5"
                value={s.photoSheet.gap}
                onChange={(event) => setPhotoSheet({ gap: Number(event.target.value) })}
                className="flex-1"
              />
              <span className="num text-sm font-semibold w-16 text-right">{s.photoSheet.gap.toFixed(1)} mm</span>
            </div>
          </Field>
        </section>

        {/* Price desk ----------------------------------------------------- */}
        <section className="card p-4 md:p-5 space-y-4">
          <SectionTitle icon="cash" title={t("priceDeskSection")} />
          <Field label={t("quickMoney")} hint={t("quickMoneyHint")}>
            <input
              className="input num"
              value={moneyInput}
              onChange={(e) => setMoneyInput(e.target.value)}
              placeholder="250, 500, 1000"
              inputMode="numeric"
            />
          </Field>
          <button className="btn btn-secondary" onClick={saveQuickMoney}>
            <Icon name="save" /> {t("saveAmounts")}
          </button>
          <p className="text-[12px] text-muted leading-relaxed">{t("editServicesHint")}</p>
        </section>

        {/* Interface ------------------------------------------------------ */}
        <section className="card p-4 md:p-5 space-y-4">
          <SectionTitle icon="sun" title={t("interface")} />
          <Field label={t("theme")}>
            <Segmented
              label={t("theme")}
              value={s.theme}
              onChange={(value) => setTheme(value as ThemeMode)}
              options={[
                { value: "light", label: t("light"), icon: "sun" },
                { value: "dark", label: t("dark"), icon: "moon" },
                { value: "system", label: t("system"), icon: "theme" },
              ] as const}
            />
          </Field>
          <Field label={t("language")} hint={t("languageHint")}>
            <Segmented
              label={t("language")}
              value={locale}
              onChange={(value) => setLocale(value)}
              options={[
                { value: "en", label: t("english") },
                { value: "id", label: t("indonesian") },
              ] as const}
            />
          </Field>
        </section>

        {/* Data ----------------------------------------------------------- */}
        <section className="card p-4 md:p-5 space-y-4 md:col-span-2">
          <SectionTitle icon="save" title={t("dataSection")} />
          <div className="flex flex-wrap gap-2">
            <button className="btn btn-secondary" onClick={doExport}>
              <Icon name="download" /> {t("exportData")}
            </button>
            <button className="btn btn-secondary" onClick={() => fileRef.current?.click()}>
              <Icon name="folder" /> {t("importData")}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) doImport(f);
                e.target.value = "";
              }}
            />
            <button className="btn btn-danger" onClick={doClear}>
              <Icon name="trash" /> {t("clearData")}
            </button>
          </div>
          <p className="text-[12px] text-muted leading-relaxed">{t("dataStored")}</p>
          <p className="text-[12px] text-muted">
            {t("currentQuickMoney")} {s.quickMoney.map((q) => format.rupiah(q)).join(", ")}
          </p>
        </section>

        {/* Shortcuts ------------------------------------------------------ */}
        <section id="shortcuts" className="card p-4 md:p-5 space-y-3 md:col-span-2 scroll-mt-20">
          <SectionTitle icon="keyboard" title={t("shortcutsSection")} />
          <dl className="grid sm:grid-cols-2 gap-x-6 gap-y-2 text-[13px]">
            {shortcuts.map(([key, label]) => (
              <div key={key} className="flex items-center gap-2.5">
                <dt className="kbd whitespace-nowrap">{key}</dt>
                <dd className="text-muted">{t(label)}</dd>
              </div>
            ))}
          </dl>
        </section>
      </div>
    </div>
  );
}

function SectionTitle({ icon, title }: { icon: string; title: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="w-8 h-8 rounded-lg flex items-center justify-center shrink-0"
        style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
      >
        <Icon name={icon} size="sm" />
      </span>
      <h2 className="font-semibold text-[15px]">{title}</h2>
    </div>
  );
}
