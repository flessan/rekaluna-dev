import { useEffect, useRef, useState } from "react";
import type { LocalPdf } from "./localPdf";
import { useI18n } from "../../lib/i18n";

export default function PdfPagePicker({ file, onInsert, onSkip }: {
  file: File;
  onInsert: (pages: { src: string; width: number; height: number; number: number }[]) => void;
  onSkip: () => void;
}) {
  const { t } = useI18n();
  const [pdf, setPdf] = useState<LocalPdf>();
  const [page, setPage] = useState(1);
  const [picked, setPicked] = useState<number[]>([]);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState(false);
  const [previewError, setPreviewError] = useState(false);
  const [busy, setBusy] = useState(false);
  const activeFile = useRef<symbol | null>(null);

  useEffect(() => {
    let active = true;
    const key = Symbol();
    activeFile.current = key;
    let task: ReturnType<typeof import("./localPdf")["openPdf"]> | undefined;
    void (async () => {
      try {
        const [module, bytes] = await Promise.all([import("./localPdf"), file.arrayBuffer()]);
        if (!active) return;
        task = module.openPdf(bytes);
        const loaded = await task.promise;
        if (active) setPdf(loaded);
      } catch {
        if (active) setError(true);
      }
    })();
    return () => {
      active = false;
      if (activeFile.current === key) activeFile.current = null;
      void task?.destroy().catch(() => undefined);
    };
  }, [file]);

  useEffect(() => {
    if (!pdf) return;
    let active = true;
    let url = "";
    setPreview("");
    setPreviewError(false);
    void import("./localPdf").then(({ renderPdfPage }) => renderPdfPage(pdf, page, true)).then(({ src }) => {
      if (!active) URL.revokeObjectURL(src);
      else {
        url = src;
        setPreview(src);
      }
    }).catch(() => { if (active) setPreviewError(true); });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [pdf, page]);

  const insert = async () => {
    if (!pdf || busy || !picked.length) return;
    const key = activeFile.current;
    setBusy(true);
    setError(false);
    const rendered: Parameters<typeof onInsert>[0] = [];
    try {
      const { renderPdfPage } = await import("./localPdf");
      for (const number of [...picked].sort((a, b) => a - b)) {
        rendered.push({ ...await renderPdfPage(pdf, number), number });
      }
    } catch {
      for (const { src } of rendered) URL.revokeObjectURL(src);
      if (key === activeFile.current) {
        setError(true);
        setBusy(false);
      }
      return;
    }
    if (key === activeFile.current) onInsert(rendered);
    else for (const { src } of rendered) URL.revokeObjectURL(src);
  };

  return (
    <section className="card mb-4 p-4 space-y-3" aria-label={t("pdfChoosePages")}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0">
          <h3 className="font-semibold">{t("pdfChoosePages")}</h3>
          <p className="text-xs text-muted break-all">{file.name}</p>
        </div>
        <button className="btn btn-secondary" onClick={onSkip} disabled={busy}>{t("cancel")}</button>
      </div>
      {error && <p role="alert" className="text-sm text-[color:var(--brand)]">{t("pdfReadError")}</p>}
      {!pdf && !error && <p role="status" className="text-sm text-muted">{t("loading")}</p>}
      {pdf && (
        <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="rounded-xl bg-slate-100 p-3 min-h-48 flex items-center justify-center">
            {preview ? <img className="max-h-64 max-w-full object-contain shadow" src={preview} alt={t("page") + " " + page} />
              : <span className="text-xs text-slate-600" role="status">{t(previewError ? "pdfReadError" : "loading")}</span>}
          </div>
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <button className="btn btn-secondary" aria-label={t("previousPage")} disabled={busy || page <= 1} onClick={() => setPage(page - 1)}>‹</button>
              <label className="flex items-center gap-2 text-sm">{t("page")}
                <input className="input w-20" type="number" min={1} max={pdf.numPages} value={page} disabled={busy} onChange={(event) => {
                  const value = event.currentTarget.valueAsNumber;
                  if (Number.isInteger(value) && value >= 1 && value <= pdf.numPages) setPage(value);
                }} />
                / {pdf.numPages}
              </label>
              <button className="btn btn-secondary" aria-label={t("nextPage")} disabled={busy || page >= pdf.numPages} onClick={() => setPage(page + 1)}>›</button>
            </div>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={picked.includes(page)} disabled={busy}
                onChange={(event) => setPicked(event.target.checked ? [...picked, page] : picked.filter((number) => number !== page))} />
              {t("pdfSelectPage")}
            </label>
            <p className="text-xs text-muted" aria-live="polite">{t("pdfSelectedPages")} {picked.length ? [...picked].sort((a, b) => a - b).join(", ") : "–"}</p>
            <button className="btn btn-primary" disabled={!picked.length || busy} onClick={() => void insert()}>
              {t(busy ? "loading" : "pdfInsertPages")}
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
