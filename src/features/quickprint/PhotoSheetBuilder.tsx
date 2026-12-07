import { useEffect, useMemo, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { createPortal } from "react-dom";
import PdfPagePicker from "./PdfPagePicker";
import { paginate } from "./sheetSequence";
import { Icon } from "../../lib/icons";
import { useStorage } from "../../lib/storage-hooks";
import type { PhotoSheetPrefs } from "../../lib/storage";
import { useI18n } from "../../lib/i18n";
import { useOverlayMotion } from "../../lib/motion";
import { useDialogAccessibility } from "../../lib/dialog-accessibility";
import { PAPER_PRESETS, paperPreset } from "./paper";

interface PhotoImage {
  id: string;
  name: string;
  src: string;
  width: number;
  height: number;
  pdfPage?: number;
}

const toMm = (points: number) => (points * 25.4 / 72).toFixed(4);

const PER_PAGE = [
  { count: 2, key: "layout2" },
  { count: 4, key: "layout4" },
  { count: 6, key: "layout6" },
  { count: 9, key: "layout9" },
  { count: 16, key: "layout16" },
] as const;

const GRIDS: Record<number, { columns: number; rows: number }> = {
  2: { columns: 1, rows: 2 },
  4: { columns: 2, rows: 2 },
  6: { columns: 2, rows: 3 },
  9: { columns: 3, rows: 3 },
  16: { columns: 4, rows: 4 },
};

function makeId() {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2, 10);
}

function readPhoto(file: File): Promise<PhotoImage> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Could not read image"));
    reader.onload = () => {
      const src = String(reader.result ?? "");
      const image = new Image();
      image.onerror = () => reject(new Error("Could not decode image"));
      image.onload = () => resolve({
        id: makeId(),
        name: file.name || "image",
        src,
        width: image.naturalWidth,
        height: image.naturalHeight,
      });
      image.src = src;
    };
    reader.readAsDataURL(file);
  });
}

function escapeAttribute(value: string) {
  return value.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

function gridColumns(perPage: PhotoSheetPrefs["perPage"], orientation: PhotoSheetPrefs["orientation"]) {
  if (perPage === 2) return orientation === "portrait" ? 1 : 2;
  if (perPage === 6) return orientation === "portrait" ? 2 : 3;
  return Math.sqrt(perPage);
}

function shouldRotate(image: PhotoImage, cellWidth: number, cellHeight: number, enabled: boolean) {
  if (!enabled || !image.width || !image.height) return false;
  const imageRatio = image.width / image.height;
  const slotRatio = cellWidth / cellHeight;
  const normalDifference = Math.abs(Math.log(slotRatio / imageRatio));
  const rotatedDifference = Math.abs(Math.log(slotRatio / (1 / imageRatio)));
  return rotatedDifference + 0.02 < normalDifference;
}

function PhotoCell({
  image,
  cellWidth,
  cellHeight,
  fit,
  autoRotate,
  cutLines,
  emptyLabel,
}: {
  image?: PhotoImage;
  cellWidth: number;
  cellHeight: number;
  fit: PhotoSheetPrefs["fit"];
  autoRotate: boolean;
  cutLines: boolean;
  emptyLabel: string;
}) {
  const rotated = image ? shouldRotate(image, cellWidth, cellHeight, autoRotate) : false;
  return (
    <div
      className="relative min-w-0 min-h-0 overflow-hidden flex items-center justify-center"
      style={{
        aspectRatio: cellWidth + " / " + cellHeight,
        border: cutLines ? "1px solid #92979d" : "1px dashed #c8cdd1",
        background: "#fff",
      }}
      title={image?.name ?? emptyLabel}
    >
      {image ? (
        <img
          src={image.src}
          alt={image.name}
          draggable={false}
          className="block max-w-none max-h-none"
          style={{
            width: rotated ? (cellHeight / cellWidth * 100) + "%" : "100%",
            height: rotated ? (cellWidth / cellHeight * 100) + "%" : "100%",
            objectFit: fit === "fit" ? "contain" : "cover",
            transform: rotated ? "rotate(90deg)" : "none",
            flex: "none",
          }}
        />
      ) : (
        <span className="text-[10px] text-slate-400 select-none">{emptyLabel}</span>
      )}
    </div>
  );
}

export default function PhotoSheetBuilder({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, update } = useStorage();
  const { t } = useI18n();
  const settings = data.settings.photoSheet;
  const [images, setImages] = useState<PhotoImage[]>([]);
  const [selectedPage, setPageIndex] = useState(0);
  const [pdfFiles, setPdfFiles] = useState<{ id: string; file: File }[]>([]);
  const [originalPdfSize, setOriginalPdfSize] = useState(false);
  const urls = useRef(new Set<string>());
  const overlayRef = useRef<HTMLDivElement>(null);
  useOverlayMotion(overlayRef, open);
  useDialogAccessibility(overlayRef, open, onClose);

  useEffect(() => {
    const allUrls = urls.current;
    return () => {
      allUrls.forEach((url) => URL.revokeObjectURL(url));
      allUrls.clear();
    };
  }, []);
  const [dragOver, setDragOver] = useState(false);
  const [isPrinting, setIsPrinting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && !isPrinting) onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, isPrinting, onClose]);

  const updatePrefs = (patch: Partial<PhotoSheetPrefs>) => {
    update((current) => ({
      ...current,
      settings: {
        ...current.settings,
        photoSheet: { ...current.settings.photoSheet, ...patch },
      },
    }));
  };

  const paperBase = paperPreset(settings.paper);
  const paperWidth = settings.orientation === "portrait" ? paperBase.w : paperBase.h;
  const paperHeight = settings.orientation === "portrait" ? paperBase.h : paperBase.w;
  const columns = gridColumns(settings.perPage, settings.orientation);
  const rows = Math.ceil(settings.perPage / columns);
  const sheets = useMemo(() => paginate(images, settings.perPage), [images, settings.perPage]);
  const pageCount = sheets.length;
  const pageIndex = Math.min(selectedPage, Math.max(0, pageCount - 1));
  const currentSheet = sheets[pageIndex];
  const currentPdf = currentSheet && "pdf" in currentSheet ? currentSheet.pdf : undefined;
  const currentImages = currentSheet && "photos" in currentSheet ? currentSheet.photos : [];
  const hasPdf = images.some((image) => image.pdfPage !== undefined);
  const innerWidth = paperWidth - 10;
  const innerHeight = paperHeight - 10;
  const gap = Math.max(0, Math.min(20, settings.gap));
  const cellWidth = (innerWidth - gap * (columns - 1)) / columns;
  const cellHeight = (innerHeight - gap * (rows - 1)) / rows;
  const pageNumbers = useMemo(() => Array.from({ length: pageCount }, (_, index) => index), [pageCount]);

  const addFiles = async (files: File[]) => {
    const pdfs = files.filter((file) => file.type === "application/pdf" || /\.pdf$/i.test(file.name));
    if (pdfs.length) setPdfFiles((current) => [...current, ...pdfs.map((file) => ({ file, id: makeId() }))]);
    const selected = files.filter((file) => !pdfs.includes(file) && file.type.startsWith("image/"));
    if (!selected.length) return;
    const loaded = (await Promise.all(selected.map((file) => readPhoto(file).catch(() => null))))
      .filter((item): item is PhotoImage => item !== null);
    if (!loaded.length) return;

    setImages((current) => [...current, ...loaded]);
  };

  const skipPdf = () => setPdfFiles((current) => current.slice(1));

  const moveImage = (from: number, to: number) => {
    setImages((current) => {
      if (to < 0 || to >= current.length || from === to) return current;
      const next = [...current];
      const [moving] = next.splice(from, 1);
      next.splice(to, 0, moving);
      return next;
    });
  };

  const removeImage = (index: number) => {
    const target = images[index];
    if (target?.pdfPage !== undefined) {
      URL.revokeObjectURL(target.src);
      urls.current.delete(target.src);
    }
    setImages((current) => current.filter((_, itemIndex) => itemIndex !== index));
  };

  const handleInput = (event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.target.files ?? []);
    if (files.length) void addFiles(files);
    event.target.value = "";
  };

  const handleDrop = (event: DragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (files.length) {
      void addFiles(files);
      return;
    }
    const sourceValue = event.dataTransfer.getData("text/photo-sheet-index");
    const targetValue = event.currentTarget.getAttribute("data-drop-index");
    if (!sourceValue || targetValue === null) return;
    const source = Number(sourceValue);
    const target = Number(targetValue);
    if (Number.isInteger(source) && Number.isInteger(target)) moveImage(source, target);
  };

  const printSheets = async () => {
    if (!images.length || isPrinting || pdfFiles.length) return;
    setIsPrinting(true);

    const frame = document.createElement("iframe");
    frame.title = t("photoSheet");
    frame.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;border:0;opacity:0;pointer-events:none;z-index:2147483647;";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    document.body.appendChild(frame);

    const printWindow = frame.contentWindow;
    const printDocument = frame.contentDocument;
    if (!printWindow || !printDocument) {
      frame.remove();
      setIsPrinting(false);
      return;
    }

    const pages: string[] = [];
    let namedPages = "";
    for (const [page, sheet] of sheets.entries()) {
      if ("pdf" in sheet) {
        const { pdf } = sheet;
        const width = originalPdfSize ? toMm(pdf.width) : String(paperWidth);
        const height = originalPdfSize ? toMm(pdf.height) : String(paperHeight);
        const name = "pdf-sheet-" + page;
        if (originalPdfSize) namedPages += "@page " + name + "{size:" + width + "mm " + height + "mm;margin:0}";
        pages.push('<section class="sheet-page pdf-sheet" style="width:' + width + 'mm;height:' + height + 'mm;padding:' +
          (originalPdfSize ? "0;page:" + name : "5mm") + '"><img src="' + escapeAttribute(pdf.src) +
          '" alt="' + escapeAttribute(pdf.name) + '"></section>');
        continue;
      }
      const pageImages = sheet.photos;
      const cells = Array.from({ length: settings.perPage }, (_, index) => {
        const image = pageImages[index];
        if (!image) {
          return "<div class=\"photo-cell empty\" aria-hidden=\"true\"></div>";
        }
        const rotated = shouldRotate(image, cellWidth, cellHeight, settings.autoRotate);
        const imageWidth = rotated ? (cellHeight / cellWidth * 100) : 100;
        const imageHeight = rotated ? (cellWidth / cellHeight * 100) : 100;
        const imageStyle = "width:" + imageWidth + "%;height:" + imageHeight + "%;object-fit:" + (settings.fit === "fit" ? "contain" : "cover") + ";transform:" + (rotated ? "rotate(90deg)" : "none") + ";display:block;max-width:none;max-height:none;";
        return "<div class=\"photo-cell" + (settings.cutLines ? " cut-lines" : "") + "\"><img src=\"" + image.src + "\" alt=\"" + escapeAttribute(image.name) + "\" style=\"" + imageStyle + "\"></div>";
      }).join("");
      pages.push("<section class=\"sheet-page\"><div class=\"sheet-grid\">" + cells + "</div></section>");
    }

    const printStyles =
      "@page{size:" + paperWidth + "mm " + paperHeight + "mm;margin:0}" + namedPages +
      "*{box-sizing:border-box;-webkit-print-color-adjust:exact;print-color-adjust:exact}" +
      "html,body{margin:0!important;padding:0!important;background:#fff!important}" +
      "body{font-family:Arial,sans-serif}" +
      ".sheet-page{width:" + paperWidth + "mm;height:" + paperHeight + "mm;padding:5mm;overflow:hidden;break-after:page;page-break-after:always;background:#fff}" +
      ".sheet-page:last-child{break-after:auto;page-break-after:auto}" +
      ".sheet-grid{width:100%;height:100%;display:grid;grid-template-columns:repeat(" + columns + ",minmax(0,1fr));grid-template-rows:repeat(" + rows + ",minmax(0,1fr));column-gap:" + gap + "mm;row-gap:" + gap + "mm}" +
      ".photo-cell{min-width:0;min-height:0;display:flex;align-items:center;justify-content:center;overflow:hidden;background:#fff;border:1px solid transparent}" +
      ".photo-cell.cut-lines{border:.18mm solid #777}" +
      ".photo-cell.empty{border:1px dashed #d7dce0;background:#fafafa}" +
      ".photo-cell img{display:block}" +
      ".pdf-sheet{display:flex;align-items:center;justify-content:center}.pdf-sheet img{display:block;width:100%;height:100%;object-fit:contain}" +
      "@media screen{body{background:#fff}}";

    printDocument.open();
    printDocument.write("<!doctype html><html><head><meta charset=\"utf-8\"><title>" + t("photoSheet") + "</title><style>" + printStyles + "</style></head><body>" + pages.join("") + "</body></html>");
    printDocument.close();

    try {
      await Promise.all(Array.from(printDocument.images).map((image) => {
        if (typeof image.decode === "function") return image.decode().catch(() => undefined);
        if (image.complete) return Promise.resolve();
        return new Promise<void>((resolve) => {
          image.addEventListener("load", () => resolve(), { once: true });
          image.addEventListener("error", () => resolve(), { once: true });
        });
      }));
    } catch {
      // Continue to print even if a browser cannot decode an image.
    }

    let cleaned = false;
    const cleanup = () => {
      if (cleaned) return;
      cleaned = true;
      if (frame.isConnected) frame.remove();
      setIsPrinting(false);
    };

    await new Promise<void>((resolve) => window.requestAnimationFrame(() => window.requestAnimationFrame(() => resolve())));
    printWindow.addEventListener("afterprint", cleanup, { once: true });
    window.addEventListener("afterprint", cleanup, { once: true });
    printWindow.focus();
    try {
      printWindow.print();
    } catch {
      cleanup();
      window.print();
    }
    window.setTimeout(cleanup, 120000);
  };

  if (!open) return null;

  const printLabel = t("photoSheetPrint").replace("{pages}", String(pageCount));

  return createPortal(
    <div
      ref={overlayRef}
      className="fixed inset-0 z-[100] backdrop flex items-center justify-center p-0 md:p-5"
      role="dialog"
      aria-modal="true"
      aria-label={t("photoSheet")}
      onDragOver={(event) => { event.preventDefault(); setDragOver(true); }}
      onDragLeave={(event) => { if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setDragOver(false); }}
      onDrop={handleDrop}
    >
      <div
        className="motion-panel w-full max-w-[1180px] h-[100dvh] md:h-[94dvh] overflow-hidden flex flex-col bg-[color:var(--canvas)] md:rounded-2xl border"
        style={{ borderColor: "var(--line)" }}
      >
        <header className="px-4 md:px-5 py-3 border-b flex items-center gap-3 shrink-0" style={{ borderColor: "var(--line)", background: "var(--surface)" }}>
          <div className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0" style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}>
            <Icon name="image" />
          </div>
          <div className="min-w-0 flex-1">
            <h2 className="font-semibold text-[15px] leading-tight">{t("photoSheet")}</h2>
            <p className="text-[11.5px] text-muted truncate">
              {images.length} {t(hasPdf ? "pdfItems" : "images")} · {pageCount} {t("pages")}
            </p>
          </div>
          <button className="btn btn-secondary !py-2 !px-3 text-xs" onClick={() => inputRef.current?.click()}>
            <Icon name="plus" /> <span className="hidden sm:inline">{t("pdfAddFiles")}</span>
          </button>
          <button className="icon-btn" onClick={onClose} aria-label={t("close")} disabled={isPrinting}><Icon name="xmark" /></button>
        </header>

        <div className="min-h-0 flex-1 overflow-y-auto p-3 md:p-5 flex flex-col">
          {!!pdfFiles.length && (
            <PdfPagePicker key={pdfFiles[0].id} file={pdfFiles[0].file} onSkip={skipPdf} onInsert={(pages) => {
              const entries = pages.map((page) => {
                urls.current.add(page.src);
                return { id: makeId(), name: pdfFiles[0].file.name + " · " + t("page") + " " + page.number,
                  src: page.src, width: page.width, height: page.height, pdfPage: page.number };
              });
              setImages((current) => [...current, ...entries]);
              skipPdf();
            }} />
          )}

          {images.length === 0 && !pdfFiles.length ? (
            <div
              className={
                "flex-1 min-h-[360px] rounded-2xl border-2 border-dashed flex flex-col items-center justify-center text-center p-6 transition-colors " +
                (dragOver ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)]" : "border-[color:var(--line)]")
              }
              style={{ background: dragOver ? undefined : "var(--surface)" }}
            >
              <div className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4" style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}>
                <Icon name="image" size="2xl" />
              </div>
              <h3 className="text-lg font-semibold">{t("pdfStartTitle")}</h3>
              <p className="text-sm text-muted max-w-sm mt-2 leading-relaxed">{t("pdfStartHint")}</p>
              <button className="btn btn-primary mt-5 px-5 py-3" onClick={() => inputRef.current?.click()}>
                <Icon name="plus" /> {t("pdfAddFiles")}
              </button>
              <p className="text-xs text-muted mt-3">{t("pdfDropFiles")}</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-[320px_minmax(0,1fr)] gap-4 items-start flex-1">
              {/* Setup ---------------------------------------------------- */}
              <section className="space-y-3 min-w-0 order-2 lg:order-1">
                <div className="card p-3.5 space-y-3.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">{t("photoSheetSettings")}</h3>
                    <span className="chip">{t("chooseLayout")}</span>
                  </div>

                  <div>
                    <div className="label mb-1.5">{t("paperSize")}</div>
                    <select
                      className="input"
                      value={paperBase.id}
                      onChange={(event) => updatePrefs({ paper: event.target.value })}
                    >
                      {PAPER_PRESETS.map((paper) => (
                        <option key={paper.id} value={paper.id}>
                          {paper.label} · {paper.w}×{paper.h} mm
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <div className="label mb-1.5">{t("orientation")}</div>
                    <div className="grid grid-cols-2 gap-1.5">
                      {(["portrait", "landscape"] as const).map((orientation) => (
                        <button
                          key={orientation}
                          type="button"
                          aria-pressed={settings.orientation === orientation}
                          onClick={() => updatePrefs({ orientation })}
                          className={
                            "rounded-lg border py-2 text-xs font-medium transition-colors " +
                            (settings.orientation === orientation
                              ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-text)]"
                              : "border-[color:var(--line)] text-muted hover:bg-[color:var(--surface-3)]")
                          }
                        >
                          <Icon name={orientation === "portrait" ? "mobile" : "image"} className="mr-1" />
                          {t(orientation)}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="label mb-1.5">{t("chooseLayout")}</div>
                    <div className="grid grid-cols-5 gap-1.5">
                      {PER_PAGE.map((option) => (
                        <LayoutButton
                          key={option.count}
                          count={option.count}
                          label={t(option.key)}
                          active={settings.perPage === option.count}
                          onClick={() => { updatePrefs({ perPage: option.count }); setPageIndex(0); }}
                        />
                      ))}
                    </div>
                  </div>

                  <div>
                    <div className="label mb-1.5">{t("photoPlacement")}</div>
                    <div className="grid grid-cols-2 gap-2">
                      {(["fit", "crop"] as const).map((fit) => (
                        <button
                          key={fit}
                          type="button"
                          aria-pressed={settings.fit === fit}
                          onClick={() => updatePrefs({ fit })}
                          className={
                            "rounded-lg border p-2.5 text-left transition-colors " +
                            (settings.fit === fit
                              ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)]"
                              : "border-[color:var(--line)] hover:bg-[color:var(--surface-3)]")
                          }
                        >
                          <span className="block text-sm font-semibold">{t(fit === "fit" ? "fit" : "fill")}</span>
                          <span className="block text-[10.5px] leading-snug text-muted mt-1">{t(fit === "fit" ? "fitDescription" : "cropDescription")}</span>
                        </button>
                      ))}
                    </div>
                  </div>

                  <label className="flex items-center gap-2 text-xs text-muted cursor-pointer pt-1 border-t" style={{ borderColor: "var(--line)" }}>
                    <input
                      type="checkbox"
                      className="check"
                      checked={settings.cutLines}
                      onChange={(event) => updatePrefs({ cutLines: event.target.checked })}
                    />
                    <span>{t("cutLines")}</span>
                  </label>

                  <label className="block text-xs border-t pt-3" style={{ borderColor: "var(--line)" }}>
                    <span className="flex items-center justify-between text-muted mb-1">
                      <span>{t("gapMm")}</span>
                      <span className="num font-semibold">{gap.toFixed(1)} mm</span>
                    </span>
                    <input
                      type="range"
                      min="0"
                      max="12"
                      step="0.5"
                      value={gap}
                      onChange={(event) => updatePrefs({ gap: Number(event.target.value) })}
                      className="w-full"
                    />
                  </label>

                  <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
                    <input
                      type="checkbox"
                      className="check"
                      checked={settings.autoRotate}
                      onChange={(event) => updatePrefs({ autoRotate: event.target.checked })}
                    />
                    <span>{t("autoRotate")}</span>
                  </label>
                </div>

                {/* Order ---------------------------------------------------- */}
                <div className="card p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-sm">{t(hasPdf ? "pdfPrintOrder" : "photoOrder")}</h3>
                    <span className="text-xs text-muted num">{images.length}</span>
                  </div>
                  <p className="text-[11.5px] text-muted leading-relaxed">{t(hasPdf ? "pdfReorderHint" : "reorderHint")}</p>
                  <div className={"grid gap-2 " + (hasPdf ? "grid-cols-3" : "grid-cols-3 sm:grid-cols-4")}>
                    {images.map((image, index) => (
                      <div
                        key={image.id}
                        data-drop-index={index}
                        draggable
                        onDragStart={(event) => {
                          event.dataTransfer.setData("text/photo-sheet-index", String(index));
                          event.dataTransfer.effectAllowed = "move";
                        }}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                          event.preventDefault();
                          event.stopPropagation();
                          setDragOver(false);
                          handleDrop(event);
                        }}
                        className="relative aspect-square rounded-lg overflow-hidden border group"
                        style={{ borderColor: "var(--line)", background: "var(--surface)" }}
                        title={image.name}
                      >
                        <img src={image.src} alt={image.name} draggable={false} className="w-full h-full object-contain" />
                        {image.pdfPage !== undefined && (
                          <span className="absolute inset-x-0 top-7 text-center text-[9px] font-bold text-white bg-slate-800/85">
                            PDF · {image.pdfPage}
                          </span>
                        )}
                        <span className="absolute left-1 top-1 rounded-md px-1.5 py-0.5 text-[10px] font-semibold bg-black/65 text-white">{index + 1}</span>
                        <button
                          type="button"
                          className="absolute right-1 top-1 w-6 h-6 rounded-full bg-white/95 text-slate-700 flex items-center justify-center shadow-sm"
                          title={t(hasPdf ? "pdfRemoveItem" : "removePhoto")}
                          aria-label={(t(hasPdf ? "pdfRemoveItem" : "removePhoto") + " " + image.name)}
                          onClick={() => removeImage(index)}
                        >
                          <Icon name="xmark" size="xs" />
                        </button>
                        <div className="absolute inset-x-1 bottom-1 flex justify-between gap-1">
                          <button
                            type="button"
                            className="w-7 h-7 rounded-md bg-white/95 text-slate-700 flex items-center justify-center shadow-sm disabled:opacity-30"
                            aria-label={t("moveUp")}
                            title={t("moveUp")}
                            disabled={index === 0}
                            onClick={() => moveImage(index, index - 1)}
                          >
                            <Icon name="chevron-up" size="xs" />
                          </button>
                          <button
                            type="button"
                            className="w-7 h-7 rounded-md bg-white/95 text-slate-700 flex items-center justify-center shadow-sm disabled:opacity-30"
                            aria-label={t("moveDown")}
                            title={t("moveDown")}
                            disabled={index === images.length - 1}
                            onClick={() => moveImage(index, index + 1)}
                          >
                            <Icon name="chevron-down" size="xs" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </section>

              {/* Preview -------------------------------------------------- */}
              <section className="card p-3 md:p-4 min-w-0 space-y-3 order-1 lg:order-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-semibold text-sm">{t("sheetPreview")}</h3>
                    <p className="text-xs text-muted mt-0.5">{pageCount} {t("pages")}</p>
                  </div>
                  {pageCount > 1 && (
                    <div className="flex items-center gap-1 shrink-0">
                      <button className="icon-btn !w-9 !h-9" aria-label={t("previousPage")} disabled={pageIndex === 0} onClick={() => setPageIndex(Math.max(0, pageIndex - 1))}>
                        <Icon name="chevron-left" />
                      </button>
                      <span className="text-xs num whitespace-nowrap">{pageIndex + 1} / {pageCount}</span>
                      <button className="icon-btn !w-9 !h-9" aria-label={t("nextPage")} disabled={pageIndex >= pageCount - 1} onClick={() => setPageIndex(Math.min(pageCount - 1, pageIndex + 1))}>
                        <Icon name="chevron-right" />
                      </button>
                    </div>
                  )}
                </div>

                {hasPdf && (
                  <label className="flex items-start gap-2 text-xs cursor-pointer">
                    <input
                      className="check mt-0.5"
                      type="checkbox"
                      checked={originalPdfSize}
                      onChange={(event) => setOriginalPdfSize(event.target.checked)}
                    />
                    <span>{t("pdfOriginalSize")} <span className="block text-muted mt-0.5">{t("pdfSizeHint")}</span></span>
                  </label>
                )}

                <div
                  className="rounded-xl p-3 md:p-4 flex justify-center overflow-auto"
                  style={{ background: "color-mix(in srgb, var(--canvas) 88%, var(--ink))", minHeight: 260 }}
                >
                  {currentPdf ? (
                    <div
                      className="shrink-0 bg-white shadow-lg flex items-center justify-center"
                      style={{
                        width: "min(100%, 480px)",
                        aspectRatio: originalPdfSize
                          ? currentPdf.width + " / " + currentPdf.height
                          : paperWidth + " / " + paperHeight,
                        padding: originalPdfSize ? 0 : "2.38%",
                      }}
                    >
                      <img className="w-full h-full object-contain" src={currentPdf.src} alt={currentPdf.name} draggable={false} />
                    </div>
                  ) : (
                    <div
                      className="shrink-0 bg-white shadow-lg"
                      style={{
                        width: "min(100%, 620px)",
                        aspectRatio: paperWidth + " / " + paperHeight,
                        padding: "2.38%",
                        display: "grid",
                        gridTemplateColumns: "repeat(" + columns + ", minmax(0, 1fr))",
                        gridTemplateRows: "repeat(" + rows + ", minmax(0, 1fr))",
                        columnGap: (gap / paperWidth * 100) + "%",
                        rowGap: (gap / paperHeight * 100) + "%",
                        alignContent: "stretch",
                      }}
                    >
                      {Array.from({ length: settings.perPage }, (_, index) => (
                        <PhotoCell
                          key={currentImages[index]?.id ?? "empty-" + index}
                          image={currentImages[index]}
                          cellWidth={cellWidth}
                          cellHeight={cellHeight}
                          fit={settings.fit}
                          autoRotate={settings.autoRotate}
                          cutLines={settings.cutLines}
                          emptyLabel="+"
                        />
                      ))}
                    </div>
                  )}
                </div>

                {pageNumbers.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto no-scrollbar pb-1">
                    {pageNumbers.map((number) => (
                      <button
                        key={number}
                        className={"chip shrink-0 " + (pageIndex === number ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")}
                        aria-pressed={pageIndex === number}
                        onClick={() => setPageIndex(number)}
                      >
                        {t("page")} {number + 1}
                      </button>
                    ))}
                  </div>
                )}

                <div className="rounded-lg p-3 text-[12px] leading-relaxed flex gap-2" style={{ background: "var(--surface-2)", color: "var(--muted)" }}>
                  <Icon name="circle-info" size="sm" className="mt-0.5 shrink-0" />
                  <span>{t(hasPdf ? "pdfPrintNote" : "photoSheetPrintNote")}</span>
                </div>

                <div className="hidden lg:flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                  <span className="text-xs text-muted">{t(hasPdf ? "pdfLocalNote" : "photoSheetLocalNote")}</span>
                  <button className="btn btn-primary shrink-0 !py-3" onClick={() => void printSheets()} disabled={!images.length || isPrinting || !!pdfFiles.length}>
                    <Icon name="print" /> {isPrinting ? t("loading") : printLabel}
                  </button>
                </div>
              </section>
            </div>
          )}
        </div>

        {/* Mobile action bar ------------------------------------------- */}
        {images.length > 0 && (
          <div
            className="lg:hidden shrink-0 border-t px-4 py-3 flex items-center gap-3"
            style={{ borderColor: "var(--line)", background: "var(--surface)", paddingBottom: "max(0.75rem, env(safe-area-inset-bottom))" }}
          >
            <span className="text-[11.5px] text-muted flex-1 min-w-0 leading-tight">{t(hasPdf ? "pdfLocalNote" : "photoSheetLocalNote")}</span>
            <button
              className="btn btn-primary shrink-0 !py-3"
              onClick={() => void printSheets()}
              disabled={!images.length || isPrinting || !!pdfFiles.length}
            >
              <Icon name="print" /> {isPrinting ? t("loading") : printLabel}
            </button>
          </div>
        )}

        <input ref={inputRef} type="file" accept="image/*,application/pdf,.pdf" multiple className="hidden" onChange={handleInput} />
      </div>
    </div>,
    document.body,
  );
}

/** A layout button that shows the actual grid shape. */
function LayoutButton({ count, label, active, onClick }: { count: number; label: string; active: boolean; onClick: () => void }) {
  const grid = GRIDS[count] ?? GRIDS[4];
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      title={label}
      className={
        "rounded-lg border py-2 flex flex-col items-center gap-1.5 transition-colors " +
        (active
          ? "border-[color:var(--brand)] bg-[color:var(--brand-soft)] text-[color:var(--brand-text)]"
          : "border-[color:var(--line)] hover:bg-[color:var(--surface-3)]")
      }
    >
      <span
        className="grid gap-[2px]"
        style={{ gridTemplateColumns: `repeat(${grid.columns}, 1fr)`, width: grid.columns * 8 }}
        aria-hidden="true"
      >
        {Array.from({ length: count }, (_, index) => (
          <span
            key={index}
            className="block rounded-[1px]"
            style={{
              width: 7,
              height: grid.columns === 1 ? 4 : grid.columns >= 3 ? 5 : 6,
              background: active ? "var(--brand)" : "var(--line-strong)",
            }}
          />
        ))}
      </span>
      <span className="text-[11px] font-semibold num">{count}</span>
    </button>
  );
}
