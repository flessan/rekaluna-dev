import { getDocument, GlobalWorkerOptions } from "pdfjs-dist";
import workerUrl from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import rendererUrl from "pdfjs-dist/build/pdf.renderer.min.mjs?url";

GlobalWorkerOptions.workerSrc = workerUrl;
GlobalWorkerOptions.rendererSrc = rendererUrl;

export function openPdf(data: ArrayBuffer) {
  const assets = new URL(import.meta.env.BASE_URL + "pdf-assets/", window.location.origin).href;
  return getDocument({
    data, cMapUrl: assets + "cmaps/", cMapPacked: true,
    standardFontDataUrl: assets + "standard_fonts/", wasmUrl: assets + "wasm/",
    useSystemFonts: false, iccUrl: assets + "iccs/",
  });
}
export type LocalPdf = Awaited<ReturnType<typeof openPdf>["promise"]>;

export async function renderPdfPage(document: LocalPdf, number: number, preview = false) {
  const page = await document.getPage(number);
  const size = page.getViewport({ scale: 1 });
  const limit = preview ? 550 : 4200;
  const scale = Math.min(preview ? 1.5 : 200 / 72, limit / Math.max(size.width, size.height));
  const viewport = page.getViewport({ scale });
  const canvas = window.document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(viewport.width));
  canvas.height = Math.max(1, Math.ceil(viewport.height));
  try {
    await page.render({ canvas, viewport, background: "#fff" }).promise;
    const blob = await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob((result) => result ? resolve(result) : reject(new Error("PDF rasterization failed")), "image/png"),
    );
    return { src: URL.createObjectURL(blob), width: size.width, height: size.height };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
    page.cleanup();
  }
}
