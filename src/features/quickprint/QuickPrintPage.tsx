import { useCallback, useEffect, useMemo, useRef, useState, type DragEvent as ReactDragEvent, type PointerEvent as ReactPointerEvent } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../../lib/icons";
import { useStorage } from "../../lib/storage-hooks";
import { storage, uid } from "../../lib/storage";
import { useI18n } from "../../lib/i18n";
import { useToast } from "../../lib/toast";
import PhotoSheetBuilder from "./PhotoSheetBuilder";
import { usePageMotion, usePanelMotion } from "../../lib/motion";
import { Modal } from "../../components/Modal";
import { Field, Segmented } from "../../components/ui";
import { PAPER_PRESETS, MARGINS, paperDimensions } from "./paper";
import { useMediaQuery } from "../../lib/useMediaQuery";

type Orientation = "portrait" | "landscape";
type Margin = "none" | "small" | "normal" | "large";
type FrameShape = "square" | "rounded" | "circle";
type ImageFit = "cover" | "contain";
type InspectorTab = "sheet" | "object" | "layers";

interface CanvasObject {
  id: string;
  kind: "image" | "frame";
  src: string | null;
  name: string;
  naturalWidth: number;
  naturalHeight: number;
  x: number;
  y: number;
  width: number;
  height: number;
  rotation: number;
  shape: FrameShape;
  lockAspect: boolean;
  fit: ImageFit;
  cropScale: number;
  cropX: number;
  cropY: number;
  zIndex: number;
}

interface DragState {
  id: string;
  pointerId: number;
  mode: "move" | "resize" | "crop" | "rotate";
  clientX: number;
  clientY: number;
  x: number;
  y: number;
  width: number;
  height: number;
  cropX: number;
  cropY: number;
  rotation: number;
  startAngle: number;
  selectedIds: string[];
  initialObjects: CanvasObject[];
  resizeHandle?: "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
}

interface MarqueeState {
  pointerId: number;
  startX: number;
  startY: number;
  additive: boolean;
}

const PAPER_DIMS: Record<string, { w: number; h: number }> = Object.fromEntries(
  PAPER_PRESETS.map((paper) => [paper.id, { w: paper.w, h: paper.h }]),
);

const PAPER_COLORS = [
  { value: "#FFFFFF", key: "white" },
  { value: "#F3EEE5", key: "warm" },
  { value: "#E7F1FA", key: "sky" },
  { value: "#E7F3E9", key: "mint" },
  { value: "#FCE9E8", key: "blush" },
  { value: "#F0EAF8", key: "lavender" },
  { value: "#DCE3EA", key: "slate" },
  { value: "#27313D", key: "charcoal" },
] as const;

const SHAPE_STYLE: Record<FrameShape, { borderRadius: string; clipPath: string }> = {
  square: { borderRadius: "0", clipPath: "none" },
  rounded: { borderRadius: "14%", clipPath: "inset(0 round 14%)" },
  circle: { borderRadius: "50%", clipPath: "circle(50% at 50% 50%)" },
};

function clamp(value: number, min: number, max: number) {
  return Math.min(Math.max(value, min), Math.max(min, max));
}

export default function QuickPrintPage() {
  const { data, update } = useStorage();
  const { t } = useI18n();
  const toast = useToast();
  const prefs = data.settings.print;
  const setPrefs = (patch: Partial<typeof prefs>) =>
    update((d) => ({ ...d, settings: { ...d.settings, print: { ...d.settings.print, ...patch } } }));

  const [objects, setObjects] = useState<CanvasObject[]>([]);
  const [photoSheetOpen, setPhotoSheetOpen] = useState(false);
  const [printDialogOpen, setPrintDialogOpen] = useState(false);
  const photoSheetButtonRef = useRef<HTMLButtonElement>(null);
  const isWide = useMediaQuery("(min-width: 1024px)");

  useEffect(() => {
    // AppShell mounts once; the tool query opens Photo Sheet straight away.
    if (new URLSearchParams(window.location.search).get("tool") === "photo-sheet") {
      setPhotoSheetOpen(true);
    }
  }, []);

  const objectsRef = useRef<CanvasObject[]>([]);
  const undoStack = useRef<CanvasObject[][]>([]);
  const redoStack = useRef<CanvasObject[][]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [inspectorTab, setInspectorTab] = useState<InspectorTab>("sheet");
  const [selectionRect, setSelectionRect] = useState<{ x: number; y: number; width: number; height: number } | null>(null);
  const [cropMode, setCropMode] = useState(false);
  const [contextMenu, setContextMenu] = useState<{ x: number; y: number; objectId: string | null } | null>(null);
  const [contextMenuPosition, setContextMenuPosition] = useState<{ left: number; top: number } | null>(null);
  const contextMenuRef = useRef<HTMLDivElement>(null);
  const [dropTargetId, setDropTargetId] = useState<string | null>(null);
  const clipboardRef = useRef<CanvasObject[]>([]);
  const clipboardMarker = useRef<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [snapEnabled, setSnapEnabled] = useState(true);
  const [precise, setPrecise] = useState(false);
  const [previewScale, setPreviewScale] = useState(1);
  const [zoom, setZoom] = useState(1);
  const [fileTargetId, setFileTargetId] = useState<string | undefined>();
  const [guides, setGuides] = useState<{ x: number | null; y: number | null }>({ x: null, y: null });
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  usePageMotion(pageRef, "quick-print", false);
  const inspectorRef = useRef<HTMLDivElement>(null);
  usePanelMotion(inspectorRef, inspectorTab, ".motion-tab-panel");
  const previewRef = useRef<HTMLDivElement>(null);
  const artboardRef = useRef<HTMLDivElement>(null);
  const dragRef = useRef<DragState | null>(null);
  const marqueeRef = useRef<MarqueeState | null>(null);

  const paper = PAPER_DIMS[prefs.paper] ?? PAPER_DIMS.A4;
  // The editing canvas follows the selected orientation. Landscape is rotated
  // onto a portrait physical page only when the print document is generated.
  const paperWidth = prefs.orientation === "portrait" ? paper.w : paper.h;
  const paperHeight = prefs.orientation === "portrait" ? paper.h : paper.w;
  const printPaperWidth = paper.w;
  const printPaperHeight = paper.h;
  const margin = MARGINS[prefs.margin as Margin] ?? MARGINS.normal;
  const paperBackground = /^#[\da-f]{6}$/i.test(prefs.background ?? "") ? prefs.background : "#FFFFFF";
  const innerWidth = Math.max(10, paperWidth - margin * 2);
  const innerHeight = Math.max(10, paperHeight - margin * 2);
  const selected = objects.find((item) => item.id === selectedId) ?? null;
  const selectedCount = selectedIds.length || (selectedId ? 1 : 0);
  const contextObject = contextMenu?.objectId ? objects.find((item) => item.id === contextMenu.objectId) ?? null : null;

  const replaceWithoutHistory = useCallback((next: CanvasObject[]) => {
    objectsRef.current = next;
    setObjects(next);
  }, []);

  const commit = useCallback((nextOrFn: CanvasObject[] | ((current: CanvasObject[]) => CanvasObject[])) => {
    const current = objectsRef.current;
    const next = typeof nextOrFn === "function" ? nextOrFn(current) : nextOrFn;
    if (next === current) return;
    undoStack.current = [...undoStack.current.slice(-39), current];
    redoStack.current = [];
    objectsRef.current = next;
    setObjects(next);
  }, []);

  const undo = useCallback(() => {
    const previous = undoStack.current.pop();
    if (!previous) return;
    redoStack.current = [...redoStack.current.slice(-39), objectsRef.current];
    replaceWithoutHistory(previous);
    setSelectedId(previous.length ? previous[previous.length - 1].id : null);
    setSelectedIds(previous.length ? [previous[previous.length - 1].id] : []);
  }, [replaceWithoutHistory]);

  const redo = useCallback(() => {
    const next = redoStack.current.pop();
    if (!next) return;
    undoStack.current = [...undoStack.current.slice(-39), objectsRef.current];
    replaceWithoutHistory(next);
    setSelectedId(next.length ? next[next.length - 1].id : null);
    setSelectedIds(next.length ? [next[next.length - 1].id] : []);
  }, [replaceWithoutHistory]);

  useEffect(() => {
    const measure = () => {
      const width = previewRef.current?.clientWidth ?? 640;
      const available = Math.max(160, width - 72);
      setPreviewScale(Math.max(0.55, Math.min(2.2, (available / paperWidth) * zoom)));
    };
    measure();
    const observer = typeof ResizeObserver !== "undefined" && previewRef.current
      ? new ResizeObserver(measure)
      : null;
    if (observer && previewRef.current) observer.observe(previewRef.current);
    window.addEventListener("resize", measure);
    return () => {
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [paperWidth, zoom]);

  const addFrame = (shape: FrameShape = "square") => {
    const width = 62;
    const height = 62;
    const item: CanvasObject = {
      id: uid(), kind: "frame", src: null, name: t("frame"),
      naturalWidth: 0, naturalHeight: 0,
      x: clamp((paperWidth - width) / 2, margin, paperWidth - margin - width),
      y: clamp((paperHeight - height) / 2, margin, paperHeight - margin - height),
      width, height,
      rotation: 0, shape, lockAspect: false, fit: "cover", cropScale: 1, cropX: 50, cropY: 50,
      zIndex: objectsRef.current.length + 1,
    };
    commit([...objectsRef.current, item]);
    setSelectedId(item.id);
    setSelectedIds([item.id]);
    setInspectorTab("object");
  };

  const loadFiles = useCallback((files: File[], targetId?: string, dropPoint?: { x: number; y: number }) => {
    const imageFiles = files.filter((file) => file.type.startsWith("image/"));
    if (!imageFiles.length) return;

    imageFiles.forEach((file, index) => {
      const reader = new FileReader();
      reader.onload = () => {
        const src = String(reader.result);
        const image = new Image();
        image.onload = () => {
          const current = objectsRef.current;
          const frameTarget = index === 0 && targetId
            ? current.find((item) => item.id === targetId)
            : undefined;

          if (frameTarget) {
            const filled = current.map((item) => item.id === frameTarget.id
              ? { ...item, src, name: file.name || t("image"), naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight, lockAspect: true, fit: "cover" as ImageFit, cropScale: 1, cropX: 50, cropY: 50 }
              : item);
            commit(filled);
            setSelectedId(frameTarget.id);
            setSelectedIds([frameTarget.id]);
            setInspectorTab("object");
          } else {
            const size = clamp(Math.min(innerWidth * 0.52, innerHeight * 0.36), 28, 90);
            const aspect = image.naturalWidth > 0 && image.naturalHeight > 0
              ? image.naturalWidth / image.naturalHeight
              : 1;
            const width = aspect >= 1 ? size : size * aspect;
            const height = aspect >= 1 ? size / aspect : size;
            const cascade = current.length % 7;
            const pointX = dropPoint ? dropPoint.x - width / 2 : margin + (innerWidth - width) / 2 + cascade * 3;
            const pointY = dropPoint ? dropPoint.y - height / 2 : margin + (innerHeight - height) / 2 + cascade * 3;
            const item: CanvasObject = {
              id: uid(), kind: "image", src, name: file.name || t("image"),
              naturalWidth: image.naturalWidth, naturalHeight: image.naturalHeight,
              x: clamp(pointX + index * 3, 0, paperWidth - width),
              y: clamp(pointY + index * 3, 0, paperHeight - height),
              width, height, rotation: 0, shape: "square", lockAspect: true,
              fit: "contain", cropScale: 1, cropX: 50, cropY: 50, zIndex: current.length + 1,
            };
            commit([...objectsRef.current, item]);
            setSelectedId(item.id);
            setSelectedIds([item.id]);
            setInspectorTab("object");
          }

          storage.addRecent({
            kind: "print",
            label: file.name || "Pasted image",
            meta: image.naturalWidth + "×" + image.naturalHeight,
          });
        };
        image.src = src;
      };
      reader.readAsDataURL(file);
    });
  }, [commit, innerHeight, innerWidth, margin, paperHeight, paperWidth, t]);

  const copySelection = useCallback(() => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    clipboardRef.current = objectsRef.current.filter((item) => ids.includes(item.id)).map((item) => ({ ...item }));
    const marker = `rekaluna://objects/${uid()}`;
    clipboardMarker.current = marker;
    // A text marker lets the paste handler tell Rekaluna objects apart from
    // a photo that was copied from another app.
    void navigator.clipboard?.writeText(marker).catch(() => undefined);
  }, [selectedId, selectedIds]);

  const pasteSelection = useCallback(() => {
    if (!clipboardRef.current.length) return;
    const current = objectsRef.current;
    const copies = clipboardRef.current.map((item, index) => ({
      ...item, id: uid(), name: item.name + " (" + t("copySuffix") + ")",
      x: clamp(item.x + 8, 0, paperWidth - item.width), y: clamp(item.y + 8, 0, paperHeight - item.height),
      zIndex: current.length + index + 1,
    }));
    commit([...current, ...copies]); setSelectedId(copies[copies.length - 1].id); setSelectedIds(copies.map((item) => item.id));
  }, [commit, paperHeight, paperWidth, t]);

  const handlePaste = useCallback((event: ClipboardEvent) => {
    const active = document.activeElement;
    if (active && ["INPUT", "TEXTAREA", "SELECT"].includes(active.tagName)) return;
    const files: File[] = [];
    for (const item of Array.from(event.clipboardData?.items ?? [])) {
      if (item.type.startsWith("image/")) {
        const file = item.getAsFile();
        if (file) files.push(file);
      }
    }
    if (files.length) {
      event.preventDefault();
      loadFiles(files);
      return;
    }
    // No image on the clipboard: fall back to objects copied inside Rekaluna.
    const marker = event.clipboardData?.getData("text/plain") ?? "";
    if (marker.startsWith("rekaluna://objects/")) {
      event.preventDefault();
      pasteSelection();
    }
  }, [loadFiles, pasteSelection]);

  useEffect(() => {
    window.addEventListener("paste", handlePaste);
    return () => window.removeEventListener("paste", handlePaste);
  }, [handlePaste]);

  const snapAxis = (value: number, size: number, axis: "x" | "y", id: string) => {
    const length = axis === "x" ? paperWidth : paperHeight;
    const candidates: Array<{ value: number; guide: number }> = [
      { value: 0, guide: 0 },
      { value: length - size, guide: length },
      { value: (length - size) / 2, guide: length / 2 },
    ];
    for (const other of objectsRef.current) {
      if (other.id === id) continue;
      const start = axis === "x" ? other.x : other.y;
      const extent = axis === "x" ? other.width : other.height;
      candidates.push(
        { value: start, guide: start },
        { value: start + extent - size, guide: start + extent },
        { value: start + (extent - size) / 2, guide: start + extent / 2 },
      );
    }
    let best = value;
    let guide: number | null = null;
    let distance = 2.6;
    for (const candidate of candidates) {
      const delta = Math.abs(candidate.value - value);
      if (delta < distance) {
        best = candidate.value;
        guide = candidate.guide;
        distance = delta;
      }
    }
    return { value: clamp(best, 0, length - size), guide };
  };

  const getFrameAtClientPoint = useCallback((clientX: number, clientY: number, excludeId?: string) => {
    const rect = artboardRef.current?.getBoundingClientRect();
    if (!rect) return null;
    const x = (clientX - rect.left) / previewScale, y = (clientY - rect.top) / previewScale;
    return objectsRef.current.filter((item) => item.kind === "frame" && item.id !== excludeId
      && x >= item.x && x <= item.x + item.width && y >= item.y && y <= item.y + item.height)
      .sort((a, b) => b.zIndex - a.zIndex)[0] ?? null;
  }, [previewScale]);

  const startDrag = (
    event: ReactPointerEvent<HTMLElement>,
    item: CanvasObject,
    mode: "move" | "resize" | "rotate" = "move",
    resizeHandle: DragState["resizeHandle"] = "se",
  ) => {
    event.stopPropagation();
    if (event.button !== 0) return;
    if (mode === "move" && (event.ctrlKey || event.metaKey || event.shiftKey)) {
      event.preventDefault();
      const nextIds = event.shiftKey
        ? (selectedIds.includes(item.id) ? selectedIds : [...selectedIds, item.id])
        : (selectedIds.includes(item.id) ? selectedIds.filter((id) => id !== item.id) : [...selectedIds, item.id]);
      setSelectedIds(nextIds);
      setSelectedId(nextIds.includes(item.id) ? item.id : nextIds[nextIds.length - 1] ?? null);
      setInspectorTab("object");
      setContextMenu(null);
      return;
    }
    event.preventDefault();
    event.currentTarget.setPointerCapture(event.pointerId);
    const ids = selectedIds.includes(item.id) ? selectedIds : [item.id];
    setSelectedId(item.id);
    setInspectorTab("object");
    if (!selectedIds.includes(item.id)) setSelectedIds([item.id]);
    const boardRect = artboardRef.current?.getBoundingClientRect();
    const centerX = boardRect ? boardRect.left + (item.x + item.width / 2) * previewScale : event.clientX;
    const centerY = boardRect ? boardRect.top + (item.y + item.height / 2) * previewScale : event.clientY;
    dragRef.current = {
      id: item.id, pointerId: event.pointerId,
      mode: mode === "resize" ? "resize" : mode === "rotate" ? "rotate" : cropMode && item.src ? "crop" : "move",
      clientX: event.clientX, clientY: event.clientY,
      x: item.x, y: item.y, width: item.width, height: item.height,
      cropX: item.cropX, cropY: item.cropY, rotation: item.rotation,
      startAngle: Math.atan2(event.clientY - centerY, event.clientX - centerX),
      selectedIds: ids, initialObjects: objectsRef.current,
      resizeHandle,
    };
  };

  const handlePointerMove = (event: ReactPointerEvent<HTMLDivElement>) => {
    const marquee = marqueeRef.current;
    if (marquee && marquee.pointerId === event.pointerId) {
      const rect = artboardRef.current?.getBoundingClientRect();
      if (!rect) return;
      const x = (event.clientX - rect.left) / previewScale;
      const y = (event.clientY - rect.top) / previewScale;
      setSelectionRect({
        x: Math.min(marquee.startX, x),
        y: Math.min(marquee.startY, y),
        width: Math.abs(x - marquee.startX),
        height: Math.abs(y - marquee.startY),
      });
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const dx = (event.clientX - drag.clientX) / previewScale, dy = (event.clientY - drag.clientY) / previewScale;
    const current = objectsRef.current, item = current.find((object) => object.id === drag.id);
    if (!item) return;
    if (drag.mode === "resize") {
      const handle = drag.resizeHandle ?? "se";
      let x = drag.x, y = drag.y, width = drag.width, height = drag.height;
      if (handle.includes("e")) width = clamp(drag.width + dx, 8, paperWidth - drag.x);
      if (handle.includes("s")) height = clamp(drag.height + dy, 8, paperHeight - drag.y);
      if (handle.includes("w")) {
        x = clamp(drag.x + dx, 0, drag.x + drag.width - 8);
        width = drag.width - (x - drag.x);
      }
      if (handle.includes("n")) {
        y = clamp(drag.y + dy, 0, drag.y + drag.height - 8);
        height = drag.height - (y - drag.y);
      }
      if (item.lockAspect) {
        const aspect = drag.width / drag.height;
        const widthChange = Math.abs(width - drag.width) / drag.width;
        const heightChange = Math.abs(height - drag.height) / drag.height;
        const useWidth = handle === "e" || handle === "w"
          ? true
          : handle === "n" || handle === "s"
            ? false
            : widthChange >= heightChange;
        if (useWidth) height = width / aspect;
        else width = height * aspect;
        x = handle.includes("w")
          ? drag.x + drag.width - width
          : handle.includes("e")
            ? drag.x
            : drag.x + (drag.width - width) / 2;
        y = handle.includes("n")
          ? drag.y + drag.height - height
          : handle.includes("s")
            ? drag.y
            : drag.y + (drag.height - height) / 2;
        const fitScale = Math.min(1, paperWidth / width, paperHeight / height);
        width = Math.max(8, width * fitScale);
        height = Math.max(8, height * fitScale);
        x = clamp(x, 0, paperWidth - width);
        y = clamp(y, 0, paperHeight - height);
      }
      replaceWithoutHistory(current.map((object) => object.id === drag.id ? { ...object, x, y, width, height } : object));
      setGuides({ x: null, y: null }); return;
    }
    if (drag.mode === "rotate") {
      const rect = artboardRef.current?.getBoundingClientRect();
      if (!rect) return;
      const centerX = rect.left + (drag.x + drag.width / 2) * previewScale;
      const centerY = rect.top + (drag.y + drag.height / 2) * previewScale;
      const currentAngle = Math.atan2(event.clientY - centerY, event.clientX - centerX);
      const delta = (currentAngle - drag.startAngle) * (180 / Math.PI);
      const rotation = ((drag.rotation + delta) % 360 + 360) % 360;
      replaceWithoutHistory(current.map((object) => object.id === drag.id ? { ...object, rotation } : object));
      setGuides({ x: null, y: null });
      setDropTargetId(null);
      return;
    }
    if (drag.mode === "crop") {
      const cropX = clamp(drag.cropX - dx / Math.max(8, drag.width) * 100, 0, 100);
      const cropY = clamp(drag.cropY - dy / Math.max(8, drag.height) * 100, 0, 100);
      replaceWithoutHistory(current.map((object) => object.id === drag.id ? { ...object, cropX, cropY } : object));
      setGuides({ x: null, y: null }); setDropTargetId(null); return;
    }
    if (drag.selectedIds.length > 1) {
      const moving = drag.initialObjects.filter((object) => drag.selectedIds.includes(object.id));
      const minX = Math.min(...moving.map((object) => object.x)), minY = Math.min(...moving.map((object) => object.y));
      const maxX = Math.max(...moving.map((object) => object.x + object.width)), maxY = Math.max(...moving.map((object) => object.y + object.height));
      const moveX = clamp(dx, -minX, paperWidth - maxX), moveY = clamp(dy, -minY, paperHeight - maxY);
      const byId = new Map<string, CanvasObject>(moving.map((object) => [object.id, object] as const));
      replaceWithoutHistory(current.map((object) => {
        const original = byId.get(object.id);
        return original ? { ...object, x: original.x + moveX, y: original.y + moveY } : object;
      }));
      setGuides({ x: null, y: null }); setDropTargetId(null); return;
    }
    let x = clamp(drag.x + dx, 0, paperWidth - item.width), y = clamp(drag.y + dy, 0, paperHeight - item.height);
    let guideX: number | null = null, guideY: number | null = null;
    if (snapEnabled) {
      const sx = snapAxis(x, item.width, "x", item.id), sy = snapAxis(y, item.height, "y", item.id);
      x = sx.value; y = sy.value; guideX = sx.guide; guideY = sy.guide;
    }
    replaceWithoutHistory(current.map((object) => object.id === drag.id ? { ...object, x, y } : object));
    setGuides({ x: guideX, y: guideY });
    const frame = item.src ? getFrameAtClientPoint(event.clientX, event.clientY, item.id) : null;
    setDropTargetId(frame?.id ?? null);
  };

  const handlePointerUp = (event: ReactPointerEvent<HTMLDivElement>) => {
    if (event.type === "pointercancel") {
      marqueeRef.current = null;
      dragRef.current = null;
      setSelectionRect(null);
      setGuides({ x: null, y: null });
      setDropTargetId(null);
      return;
    }
    const marquee = marqueeRef.current;
    if (marquee && marquee.pointerId === event.pointerId) {
      const rect = artboardRef.current?.getBoundingClientRect();
      if (rect) {
        const endX = (event.clientX - rect.left) / previewScale;
        const endY = (event.clientY - rect.top) / previewScale;
        const x = Math.min(marquee.startX, endX);
        const y = Math.min(marquee.startY, endY);
        const width = Math.abs(endX - marquee.startX);
        const height = Math.abs(endY - marquee.startY);
        const hits = objectsRef.current.filter((item) =>
          item.x < x + width &&
          item.x + item.width > x &&
          item.y < y + height &&
          item.y + item.height > y
        ).map((item) => item.id);
        const nextIds = marquee.additive
          ? Array.from(new Set([...selectedIds, ...hits]))
          : hits;
        setSelectedIds(nextIds);
        setSelectedId(nextIds[nextIds.length - 1] ?? null);
        if (nextIds.length) setInspectorTab("object");
      }
      marqueeRef.current = null;
      setSelectionRect(null);
      return;
    }
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    let finalObjects = objectsRef.current;
    const source = drag.initialObjects.find((object) => object.id === drag.id);
    const target = dropTargetId ? finalObjects.find((object) => object.id === dropTargetId && object.kind === "frame") : null;
    if (drag.mode === "move" && drag.selectedIds.length === 1 && source?.src && target && source.id !== target.id) {
      finalObjects = finalObjects.filter((object) => object.id !== source.id).map((object) => object.id === target.id
        ? { ...object, src: source.src, name: source.name, naturalWidth: source.naturalWidth, naturalHeight: source.naturalHeight, fit: "cover" as ImageFit, cropScale: 1, cropX: 50, cropY: 50 }
        : object);
      setSelectedId(target.id); setSelectedIds([target.id]);
    }
    if (JSON.stringify(drag.initialObjects) !== JSON.stringify(finalObjects)) {
      undoStack.current = [...undoStack.current.slice(-39), drag.initialObjects];
      redoStack.current = [];
      objectsRef.current = finalObjects; setObjects(finalObjects);
    }
    dragRef.current = null; setGuides({ x: null, y: null }); setDropTargetId(null);
  };

  const updateSelected = useCallback((patch: Partial<CanvasObject>) => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    commit((current) => current.map((item) => ids.includes(item.id) ? { ...item, ...patch } : item));
  }, [commit, selectedId, selectedIds]);

  const updateSelectedShape = (shape: FrameShape) => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    commit((current) => current.map((item) => {
      if (!ids.includes(item.id)) return item;
      if (shape !== "square" && shape !== "circle") return { ...item, shape };
      const side = Math.min(item.width, item.height);
      const centerX = item.x + item.width / 2;
      const centerY = item.y + item.height / 2;
      return {
        ...item,
        shape,
        width: side,
        height: side,
        x: clamp(centerX - side / 2, 0, paperWidth - side),
        y: clamp(centerY - side / 2, 0, paperHeight - side),
      };
    }));
  };

  const duplicateSelected = useCallback(() => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    const current = objectsRef.current, chosen = current.filter((item) => ids.includes(item.id));
    if (!chosen.length) return;
    const copies = chosen.map((item, index) => ({
      ...item, id: uid(), name: item.name + " (" + t("copySuffix") + ")",
      x: clamp(item.x + 8, 0, paperWidth - item.width), y: clamp(item.y + 8, 0, paperHeight - item.height),
      zIndex: current.length + index + 1,
    }));
    commit([...current, ...copies]); setSelectedId(copies[copies.length - 1].id); setSelectedIds(copies.map((item) => item.id));
  }, [commit, paperHeight, paperWidth, selectedId, selectedIds, t]);

  const deleteSelected = useCallback(() => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    commit(objectsRef.current.filter((item) => !ids.includes(item.id)));
    setSelectedId(null); setSelectedIds([]); setCropMode(false);
  }, [commit, selectedId, selectedIds]);

  const rotateSelected = useCallback(() => {
    if (!selected) return;
    const ids = selectedIds.length ? selectedIds : [selected.id], chosen = objectsRef.current.filter((item) => ids.includes(item.id));
    if (chosen.length === 1) { updateSelected({ rotation: (selected.rotation + 90) % 360 }); return; }
    const cx = (Math.min(...chosen.map((item) => item.x)) + Math.max(...chosen.map((item) => item.x + item.width))) / 2;
    const cy = (Math.min(...chosen.map((item) => item.y)) + Math.max(...chosen.map((item) => item.y + item.height))) / 2;
    commit((current) => current.map((item) => {
      if (!ids.includes(item.id)) return item;
      const ox = item.x + item.width / 2, oy = item.y + item.height / 2;
      return { ...item, x: clamp(cx - (oy - cy) - item.width / 2, 0, paperWidth - item.width),
        y: clamp(cy + (ox - cx) - item.height / 2, 0, paperHeight - item.height), rotation: (item.rotation + 90) % 360 };
    }));
  }, [commit, paperHeight, paperWidth, selected, selectedIds, updateSelected]);

  /** Align the selection to the paper, or to the selection itself. */
  const alignObjects = (axis: "x" | "y", mode: "start" | "center" | "end", toSelection: boolean) => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    const chosen = objectsRef.current.filter((item) => ids.includes(item.id));
    if (!chosen.length) return;
    const extent = axis === "x" ? paperWidth : paperHeight;
    const useSelection = toSelection && chosen.length > 1;
    const start = useSelection
      ? (axis === "x" ? Math.min(...chosen.map((item) => item.x)) : Math.min(...chosen.map((item) => item.y)))
      : 0;
    const end = useSelection
      ? (axis === "x" ? Math.max(...chosen.map((item) => item.x + item.width)) : Math.max(...chosen.map((item) => item.y + item.height)))
      : extent;
    commit((current) => current.map((item) => {
      if (!ids.includes(item.id)) return item;
      const size = axis === "x" ? item.width : item.height;
      const position = mode === "start" ? start : mode === "center" ? (start + end) / 2 - size / 2 : end - size;
      return axis === "x"
        ? { ...item, x: clamp(position, 0, paperWidth - item.width) }
        : { ...item, y: clamp(position, 0, paperHeight - item.height) };
    }));
  };

  /** Spread the selection evenly between the first and the last object. */
  const distributeSelected = (axis: "x" | "y") => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    const chosen = objectsRef.current.filter((item) => ids.includes(item.id));
    if (chosen.length < 3) return;
    const sorted = [...chosen].sort((a, b) => (axis === "x" ? a.x - b.x : a.y - b.y));
    const first = sorted[0];
    const last = sorted[sorted.length - 1];
    const start = axis === "x" ? first.x : first.y;
    const end = axis === "x" ? last.x + last.width : last.y + last.height;
    const used = sorted.reduce((sum, item) => sum + (axis === "x" ? item.width : item.height), 0);
    const gap = (end - start - used) / (sorted.length - 1);
    let cursor = start;
    const positions = new Map<string, number>();
    for (const item of sorted) {
      positions.set(item.id, cursor);
      cursor += (axis === "x" ? item.width : item.height) + gap;
    }
    commit((current) => current.map((item) => {
      if (!ids.includes(item.id)) return item;
      const position = positions.get(item.id);
      if (position === undefined) return item;
      return axis === "x"
        ? { ...item, x: clamp(position, 0, paperWidth - item.width) }
        : { ...item, y: clamp(position, 0, paperHeight - item.height) };
    }));
  };

  /** Stretch the selected object over the printable area. */
  const fillPaper = () => {
    if (!selected) return;
    updateSelected({ x: margin, y: margin, width: innerWidth, height: innerHeight, rotation: 0 });
  };

  /** Scale the selected object to fit inside the printable area. */
  const fitPaper = () => {
    if (!selected) return;
    const ratio = selected.width / selected.height;
    let width = innerWidth;
    let height = width / ratio;
    if (height > innerHeight) {
      height = innerHeight;
      width = height * ratio;
    }
    updateSelected({
      width,
      height,
      x: clamp(margin + (innerWidth - width) / 2, 0, paperWidth - width),
      y: clamp(margin + (innerHeight - height) / 2, 0, paperHeight - height),
    });
  };

  const changeOrientationMode = (orientation: Orientation) => {
    if (orientation === prefs.orientation) return;
    setPrefs({ orientation });
  };

  const printSheet = useCallback(async () => {
    const source = document.getElementById("print-area");
    if (!source || objectsRef.current.length === 0) return;

    const frame = document.createElement("iframe");
    frame.title = t("printSheet");
    frame.style.cssText = "position:fixed;inset:0;width:100vw;height:100vh;border:0;opacity:0;pointer-events:none;z-index:2147483647;";
    frame.setAttribute("aria-hidden", "true");
    frame.tabIndex = -1;
    document.body.appendChild(frame);

    const printWindow = frame.contentWindow;
    const printDocument = frame.contentDocument;
    if (!printWindow || !printDocument) {
      frame.remove();
      return;
    }

    const printRoot = source.cloneNode(true) as HTMLElement;
    printRoot.querySelectorAll(".no-print").forEach((element) => element.remove());
    const landscapePrint = prefs.orientation === "landscape";
    printRoot.style.position = landscapePrint ? "absolute" : "relative";
    printRoot.style.left = landscapePrint ? "50%" : "0";
    printRoot.style.top = landscapePrint ? "50%" : "0";
    printRoot.style.display = "block";
    printRoot.style.width = `${paperWidth}mm`;
    printRoot.style.height = `${paperHeight}mm`;
    printRoot.style.margin = "0";
    printRoot.style.transform = landscapePrint ? "translate(-50%, -50%) rotate(90deg)" : "none";
    printRoot.style.transformOrigin = "center center";
    printRoot.style.boxShadow = "none";
    printRoot.style.overflow = "hidden";
    printRoot.style.backgroundColor = paperBackground;

    printRoot.querySelectorAll<HTMLElement>(".canvas-object").forEach((element) => {
      element.style.outline = "none";
      element.style.cursor = "default";
    });

    const printStyles = `
      @page { size: ${printPaperWidth}mm ${printPaperHeight}mm; margin: 0; }
      * { box-sizing: border-box; }
      html, body {
        width: ${printPaperWidth}mm;
        height: ${printPaperHeight}mm;
        margin: 0 !important;
        padding: 0 !important;
        background: ${paperBackground} !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      body { display: block; overflow: hidden; }
      #print-area {
        position: ${landscapePrint ? "absolute" : "relative"} !important;
        left: ${landscapePrint ? "50%" : "0"} !important;
        top: ${landscapePrint ? "50%" : "0"} !important;
        display: block !important;
        width: ${paperWidth}mm !important;
        height: ${paperHeight}mm !important;
        margin: 0 !important;
        overflow: hidden !important;
        transform: ${landscapePrint ? "translate(-50%, -50%) rotate(90deg)" : "none"} !important;
        transform-origin: center center !important;
        box-shadow: none !important;
        background: ${paperBackground} !important;
        -webkit-print-color-adjust: exact !important;
        print-color-adjust: exact !important;
      }
      #print-area .canvas-object {
        position: absolute !important;
        display: block !important;
        outline: none !important;
        user-select: none !important;
      }
      #print-area .canvas-object > div:first-child {
        position: absolute !important;
        inset: 0 !important;
        overflow: hidden !important;
      }
      #print-area .canvas-object img {
        display: block !important;
        width: 100% !important;
        height: 100% !important;
      }
      #print-area .canvas-frame-placeholder {
        display: block !important;
        width: 100% !important;
        height: 100% !important;
        background: transparent !important;
      }
      #print-area .canvas-frame-placeholder svg,
      #print-area .canvas-frame-hint { display: none !important; }
    `;

    printDocument.open();
    printDocument.write(`<!doctype html><html><head><meta charset="utf-8"><title>${t("printSheet")}</title><style>${printStyles}</style></head><body style="position:relative;width:${printPaperWidth}mm;height:${printPaperHeight}mm;margin:0;overflow:hidden">${printRoot.outerHTML}</body></html>`);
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
      if (printDocument.fonts?.ready) await printDocument.fonts.ready.catch(() => undefined);
    } catch {
      // Keep printing even if a browser cannot decode an image or wait for fonts.
    }

    const cleanup = () => {
      if (frame.isConnected) frame.remove();
    };
    const requestFrame = printWindow.requestAnimationFrame?.bind(printWindow);
    if (requestFrame) {
      await new Promise<void>((resolve) => requestFrame(() => requestFrame(() => resolve())));
    } else {
      await new Promise<void>((resolve) => window.setTimeout(resolve, 80));
    }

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
  }, [paperBackground, paperHeight, paperWidth, prefs.orientation, printPaperHeight, printPaperWidth, t]);

  // Every "print" entry point (toolbar button, app bar, Ctrl+P, command
  // palette) opens the same summary dialog first, so the operator always
  // sees the size, orientation and background before anything is sent to
  // the printer.
  useEffect(() => {
    const onPrintRequest = () => {
      if (!objectsRef.current.length) {
        toast.push(t("addImagesFirst"), "error");
        return;
      }
      setPrintDialogOpen(true);
    };
    window.addEventListener("rekaluna:print-sheet", onPrintRequest);
    return () => window.removeEventListener("rekaluna:print-sheet", onPrintRequest);
  }, [t, toast]);

  // Keep everything on the sheet when the paper size or orientation changes.
  useEffect(() => {
    const current = objectsRef.current;
    if (!current.length) return;
    const clamped = current.map((item) => {
      const width = Math.min(item.width, paperWidth);
      const height = Math.min(item.height, paperHeight);
      return {
        ...item,
        width,
        height,
        x: clamp(item.x, 0, paperWidth - width),
        y: clamp(item.y, 0, paperHeight - height),
      };
    });
    const changed = clamped.some((item, index) => {
      const before = current[index];
      return item.x !== before.x || item.y !== before.y || item.width !== before.width || item.height !== before.height;
    });
    if (!changed) return;
    undoStack.current = [...undoStack.current.slice(-39), current];
    redoStack.current = [];
    objectsRef.current = clamped;
    setObjects(clamped);
  }, [paperWidth, paperHeight, prefs.paper]);

  const reorderLayers = (sourceId: string, targetId: string) => {
    if (!sourceId || !targetId || sourceId === targetId) return;
    const ordered = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
    const from = ordered.findIndex((item) => item.id === sourceId);
    const to = ordered.findIndex((item) => item.id === targetId);
    if (from < 0 || to < 0) return;
    const [moving] = ordered.splice(from, 1);
    ordered.splice(to, 0, moving);
    commit(ordered.map((item, index) => ({ ...item, zIndex: index + 1 })));
  };

  const changeLayer = (direction: -1 | 1) => {
    if (!selected) return;
    const current = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
    const index = current.findIndex((item) => item.id === selected.id);
    const nextIndex = clamp(index + direction, 0, current.length - 1);
    if (index === nextIndex) return;
    const swap = current[index];
    current[index] = current[nextIndex];
    current[nextIndex] = swap;
    const next = current.map((item, i) => ({ ...item, zIndex: i + 1 }));
    commit(next);
  };

  const bringToFront = useCallback(() => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    const all = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
    const moving = all.filter((item) => ids.includes(item.id)), rest = all.filter((item) => !ids.includes(item.id));
    commit([...rest, ...moving].map((item, index) => ({ ...item, zIndex: index + 1 })));
  }, [commit, selectedId, selectedIds]);

  const sendToBack = useCallback(() => {
    const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
    if (!ids.length) return;
    const all = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
    const moving = all.filter((item) => ids.includes(item.id)), rest = all.filter((item) => !ids.includes(item.id));
    commit([...moving, ...rest].map((item, index) => ({ ...item, zIndex: index + 1 })));
  }, [commit, selectedId, selectedIds]);

  const runContextAction = (action: string) => {
    const target = contextMenu?.objectId ? objectsRef.current.find((item) => item.id === contextMenu.objectId) : null;
    setContextMenu(null);
    switch (action) {
      case "select-all": setSelectedIds(objectsRef.current.map((item) => item.id)); setSelectedId(objectsRef.current[objectsRef.current.length - 1]?.id ?? null); break;
      case "copy": copySelection(); break;
      case "cut": copySelection(); deleteSelected(); break;
      case "paste": pasteSelection(); break;
      case "add-selected-frame": addFrame(); break;
      case "duplicate": duplicateSelected(); break;
      case "delete": deleteSelected(); break;
      case "replace": if (target) { setFileTargetId(target.id); fileInputRef.current?.click(); } break;
      case "crop": setCropMode(true); if (target?.src) updateSelected({ fit: "cover" }); break;
      case "cover": updateSelected({ fit: "cover", cropScale: 1 }); break;
      case "contain": updateSelected({ fit: "contain", cropScale: 1 }); break;
      case "reset-crop": updateSelected({ cropScale: 1, cropX: 50, cropY: 50 }); break;
      case "rotate": rotateSelected(); break;
      case "front": bringToFront(); break;
      case "back": sendToBack(); break;
      default: break;
    }
  };

  useEffect(() => {
    if (!contextMenu) return;
    const frame = window.requestAnimationFrame(() => {
      contextMenuRef.current?.querySelector<HTMLButtonElement>('[role="menuitem"]')?.focus({ preventScroll: true });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [contextMenu]);

  useEffect(() => {
    if (!contextMenu) {
      setContextMenuPosition(null);
      return;
    }

    const positionMenu = () => {
      const menu = contextMenuRef.current;
      if (!menu) return;
      const rect = menu.getBoundingClientRect();
      const edge = 10;
      const gap = 8;
      const viewportWidth = document.documentElement.clientWidth || window.innerWidth;
      const viewportHeight = document.documentElement.clientHeight || window.innerHeight;

      let left = contextMenu.x + gap;
      let top = contextMenu.y + gap;
      if (left + rect.width > viewportWidth - edge) left = contextMenu.x - rect.width - gap;
      if (top + rect.height > viewportHeight - edge) top = contextMenu.y - rect.height - gap;

      setContextMenuPosition({
        left: clamp(left, edge, viewportWidth - rect.width - edge),
        top: clamp(top, edge, viewportHeight - rect.height - edge),
      });
    };

    positionMenu();
    window.addEventListener("resize", positionMenu);
    window.addEventListener("scroll", positionMenu, true);
    const dismiss = (event: PointerEvent) => {
      if ((event.target as HTMLElement | null)?.closest("[data-context-menu]")) return;
      setContextMenu(null);
    };
    document.addEventListener("pointerdown", dismiss);
    return () => {
      window.removeEventListener("resize", positionMenu);
      window.removeEventListener("scroll", positionMenu, true);
      document.removeEventListener("pointerdown", dismiss);
    };
  }, [contextMenu, contextObject]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-context-menu]")) return;
      if (target && (["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName) || target.isContentEditable)) return;
      const modifier = event.ctrlKey || event.metaKey, key = event.key.toLowerCase();
      if (event.key === "Escape") {
        if (contextMenu) setContextMenu(null);
        else if (printDialogOpen) setPrintDialogOpen(false);
        else { setSelectedId(null); setSelectedIds([]); setCropMode(false); }
        return;
      }
      if (modifier && key === "a") { event.preventDefault(); setSelectedIds(objectsRef.current.map((item) => item.id)); setSelectedId(objectsRef.current[objectsRef.current.length - 1]?.id ?? null); return; }
      if (modifier && key === "c" && selectedCount) { event.preventDefault(); copySelection(); return; }
      if (modifier && key === "x" && selectedCount) { event.preventDefault(); copySelection(); deleteSelected(); return; }
      if (modifier && key === "v" && clipboardRef.current.length && !clipboardMarker.current) { event.preventDefault(); pasteSelection(); return; }
      if (modifier && key === "z") { event.preventDefault(); if (event.shiftKey) redo(); else undo(); return; }
      if (modifier && key === "y") { event.preventDefault(); redo(); return; }
      if (modifier && key === "d" && selectedCount) { event.preventDefault(); duplicateSelected(); return; }
      if (modifier && key === "]" && selectedCount) { event.preventDefault(); bringToFront(); return; }
      if (modifier && key === "[") { event.preventDefault(); sendToBack(); return; }
      if (modifier && key === "0") { event.preventDefault(); setZoom(1); return; }
      if (modifier && (key === "+" || key === "=")) { event.preventDefault(); setZoom((value) => clamp(value + 0.1, 0.5, 2)); return; }
      if (modifier && key === "-") { event.preventDefault(); setZoom((value) => clamp(value - 0.1, 0.5, 2)); return; }
      if ((event.key === "Delete" || event.key === "Backspace") && selectedCount) { event.preventDefault(); deleteSelected(); return; }
      if (!selectedCount || !["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight"].includes(event.key)) return;
      event.preventDefault();
      const step = event.shiftKey ? 10 : event.altKey || precise ? 0.1 : 1;
      const ids = selectedIds.length ? selectedIds : selectedId ? [selectedId] : [];
      const chosen = objectsRef.current.filter((item) => ids.includes(item.id));
      if (!chosen.length) return;
      const minX = Math.min(...chosen.map((item) => item.x)), minY = Math.min(...chosen.map((item) => item.y));
      const maxX = Math.max(...chosen.map((item) => item.x + item.width)), maxY = Math.max(...chosen.map((item) => item.y + item.height));
      const dx = event.key === "ArrowLeft" ? -step : event.key === "ArrowRight" ? step : 0;
      const dy = event.key === "ArrowUp" ? -step : event.key === "ArrowDown" ? step : 0;
      const moveX = clamp(dx, -minX, paperWidth - maxX), moveY = clamp(dy, -minY, paperHeight - maxY);
      commit((current) => current.map((item) => ids.includes(item.id) ? { ...item, x: item.x + moveX, y: item.y + moveY } : item));
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [bringToFront, commit, contextMenu, copySelection, deleteSelected, duplicateSelected, pasteSelection, paperHeight, paperWidth, precise, printDialogOpen, redo, selectedCount, selectedId, selectedIds, sendToBack, undo]);

  const handleDrop = (event: ReactDragEvent<HTMLDivElement>) => {
    event.preventDefault();
    setDragOver(false); setDropTargetId(null);
    const files = Array.from(event.dataTransfer.files ?? []);
    if (!files.length) return;
    const element = (event.target as HTMLElement).closest("[data-object-id]") as HTMLElement | null;
    const frame = getFrameAtClientPoint(event.clientX, event.clientY);
    const targetId = frame?.id ?? element?.dataset.objectId;
    const rect = artboardRef.current?.getBoundingClientRect();
    const point = rect ? { x: (event.clientX - rect.left) / previewScale, y: (event.clientY - rect.top) / previewScale } : undefined;
    loadFiles(files, targetId, point);
  };

  const handleClear = () => {
    if (!objectsRef.current.length || !window.confirm(t("confirmClear"))) return;
    commit([]);
    setSelectedId(null); setSelectedIds([]); setCropMode(false); setDropTargetId(null);
  };

  const objectCount = objects.length;
  const sortedObjects = useMemo(() => [...objects].sort((a, b) => b.zIndex - a.zIndex), [objects]);
  const paperLabel = prefs.paper;
  const paperSize = paperDimensions(prefs.paper);

  const inspector = (
    <div ref={inspectorRef} className="space-y-3">
      <div className="card p-1 grid grid-cols-3 gap-1" role="tablist" aria-label={t("inspector")}>
        {([
          { id: "sheet", label: t("sheetTab"), icon: "file-pdf" },
          { id: "object", label: t("objectTab"), icon: "expand" },
          { id: "layers", label: t("layersTab"), icon: "object-group" },
        ] as const).map((tab) => (
          <button
            key={tab.id}
            type="button"
            role="tab"
            aria-selected={inspectorTab === tab.id}
            onClick={() => setInspectorTab(tab.id)}
            className={
              "rounded-lg px-2 py-2 flex items-center justify-center gap-1.5 text-xs font-medium transition-colors " +
              (inspectorTab === tab.id
                ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-text)]"
                : "text-muted hover:bg-[color:var(--surface-3)]")
            }
          >
            <Icon name={tab.icon} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      {inspectorTab === "sheet" && (
        <section className="card p-4 space-y-4 motion-tab-panel">
          <Field label={t("paperSize")}>
            <select
              className="input"
              value={paperLabel}
              onChange={(event) => setPrefs({ paper: event.target.value })}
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
              value={prefs.orientation}
              onChange={(value) => changeOrientationMode(value)}
              options={[
                { value: "portrait", label: t("portrait"), icon: "mobile" },
                { value: "landscape", label: t("landscape"), icon: "image" },
              ] as const}
            />
            <p className="text-[11.5px] text-muted mt-2 leading-relaxed">{t("orientationPrintHint")}</p>
          </Field>

          <Field label={t("margin")} hint={t("marginHint")}>
            <Segmented
              label={t("margin")}
              size="sm"
              value={prefs.margin}
              onChange={(value) => setPrefs({ margin: value })}
              options={[
                { value: "none", label: t("noMargin") },
                { value: "small", label: t("small") },
                { value: "normal", label: t("normal") },
                { value: "large", label: t("large") },
              ] as const}
            />
          </Field>

          <div className="pt-3 border-t space-y-3" style={{ borderColor: "var(--line)" }}>
            <div className="label">{t("paperBackground")}</div>
            <div className="grid grid-cols-4 gap-2">
              {PAPER_COLORS.map((color) => {
                const active = paperBackground.toUpperCase() === color.value;
                return (
                  <button
                    key={color.value}
                    type="button"
                    title={t(color.key)}
                    aria-label={t(color.key)}
                    aria-pressed={active}
                    onClick={() => setPrefs({ background: color.value })}
                    className={
                      "h-9 rounded-lg border-2 flex items-center justify-center transition-colors " +
                      (active ? "ring-2 ring-[color:var(--brand)] ring-offset-1" : "hover:border-[color:var(--line-strong)]")
                    }
                    style={{ backgroundColor: color.value, borderColor: active ? "var(--brand)" : "var(--line)" }}
                  >
                    {active && <Icon name="check" className={color.key === "charcoal" ? "text-white" : "text-[color:var(--brand-text)]"} size="sm" />}
                  </button>
                );
              })}
            </div>
            <label className="flex items-center justify-between gap-3 text-xs text-muted">
              <span>{t("customColor")}</span>
              <input
                type="color"
                aria-label={t("chooseBackground")}
                value={paperBackground}
                onChange={(event) => setPrefs({ background: event.target.value.toUpperCase() })}
                className="w-10 h-8 rounded-md border cursor-pointer bg-transparent"
                style={{ borderColor: "var(--line)" }}
              />
            </label>
            <p className="text-[11.5px] text-muted leading-relaxed">{t("colorPrintNote")}</p>
          </div>
        </section>
      )}

      {inspectorTab === "object" && (
        <section className="card p-4 space-y-4 motion-tab-panel">
          <div className="flex items-center justify-between gap-2">
            <div className="label">{t("selectedObject")}</div>
            {selected && (
              <span className="text-[11px] text-muted truncate max-w-[140px]">
                {selectedCount > 1 ? `${selectedCount} ${t("selectedCount")}` : selected.name}
              </span>
            )}
          </div>
          {!selected ? (
            <p className="text-sm text-muted leading-relaxed">{t("noSelection")}</p>
          ) : selectedCount > 1 ? (
            <>
              <p className="rounded-lg p-3 text-xs text-muted leading-relaxed" style={{ background: "var(--surface-2)" }}>
                {t("multipleSelectionHint")}
              </p>
              <AlignTools
                onAlign={(axis, mode, toSelection) => alignObjects(axis, mode, toSelection)}
                onDistribute={(axis) => distributeSelected(axis)}
                canDistribute={selectedCount > 2}
              />
            </>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <NumberField label={t("xPosition")} value={selected.x} step={precise ? 0.1 : 1} onChange={(value) => updateSelected({ x: clamp(value, 0, paperWidth - selected.width) })} />
                <NumberField label={t("yPosition")} value={selected.y} step={precise ? 0.1 : 1} onChange={(value) => updateSelected({ y: clamp(value, 0, paperHeight - selected.height) })} />
                <NumberField label={t("width")} value={selected.width} step={precise ? 0.1 : 1} onChange={(value) => {
                  if (!selected.lockAspect) {
                    updateSelected({ width: clamp(value, 8, paperWidth - selected.x) });
                    return;
                  }
                  const ratio = selected.width / selected.height;
                  const width = clamp(value, 8, Math.min(paperWidth - selected.x, (paperHeight - selected.y) * ratio));
                  updateSelected({ width, height: width / ratio });
                }} />
                <NumberField label={t("height")} value={selected.height} step={precise ? 0.1 : 1} onChange={(value) => {
                  if (!selected.lockAspect) {
                    updateSelected({ height: clamp(value, 8, paperHeight - selected.y) });
                    return;
                  }
                  const ratio = selected.width / selected.height;
                  const height = clamp(value, 8, Math.min(paperHeight - selected.y, (paperWidth - selected.x) / ratio));
                  updateSelected({ width: height * ratio, height });
                }} />
                <NumberField label={t("rotation")} value={selected.rotation} step={1} suffix="°" onChange={(value) => updateSelected({ rotation: ((value % 360) + 360) % 360 })} />
              </div>

              {selected.src && (
                <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
                  <input
                    type="checkbox"
                    className="check"
                    checked={selected.lockAspect}
                    onChange={(event) => updateSelected({ lockAspect: event.target.checked })}
                  />
                  <span>{t("keepProportions")}</span>
                </label>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-secondary" onClick={fillPaper}><Icon name="expand" />{t("fillPaper")}</button>
                <button className="btn btn-secondary" onClick={fitPaper}><Icon name="compress" />{t("fitPaper")}</button>
              </div>

              <div>
                <div className="label mb-1.5">{t("shape")}</div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(["square", "rounded", "circle"] as FrameShape[]).map((shape) => (
                    <button
                      key={shape}
                      aria-pressed={selected.shape === shape}
                      onClick={() => updateSelectedShape(shape)}
                      className={
                        "border rounded-lg py-2 text-[11px] capitalize transition-colors " +
                        (selected.shape === shape
                          ? "border-[color:var(--brand)] text-[color:var(--brand-text)] bg-[color:var(--brand-soft)]"
                          : "border-[color:var(--line)] text-muted hover:bg-[color:var(--surface-3)]")
                      }
                    >
                      {t(shape)}
                    </button>
                  ))}
                </div>
              </div>

              {selected.src ? (
                <div>
                  <div className="label mb-1.5">{t("imageAdjustment")}</div>
                  <p className="text-[11.5px] text-muted leading-relaxed mb-2">{t("imageAdjustmentHint")}</p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(["contain", "cover"] as ImageFit[]).map((fit) => (
                      <button
                        key={fit}
                        onClick={() => updateSelected({ fit })}
                        className={
                          "btn btn-secondary " +
                          (selected.fit === fit ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")
                        }
                      >
                        {t(fit)}
                      </button>
                    ))}
                  </div>
                  <button className="btn btn-secondary w-full mt-2" onClick={() => { setFileTargetId(selected.id); fileInputRef.current?.click(); }}>
                    <Icon name="image" />{t("replaceImage")}
                  </button>
                  <div className="grid grid-cols-2 gap-1.5 mt-2">
                    <button
                      className={
                        "btn btn-secondary !py-1.5 text-xs " +
                        (cropMode ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")
                      }
                      onClick={() => { setCropMode((value) => !value); updateSelected({ fit: "cover" }); }}
                    >
                      <Icon name="crop" />{cropMode ? t("finishCrop") : t("cropMode")}
                    </button>
                    <button className="btn btn-secondary !py-1.5 text-xs" onClick={() => updateSelected({ cropScale: 1, cropX: 50, cropY: 50 })}>
                      <Icon name="rotate" />{t("resetCrop")}
                    </button>
                  </div>
                  <label className="block mt-3 text-xs text-muted">
                    <span className="flex justify-between mb-1"><span>{t("cropZoom")}</span><span className="num">{(selected.cropScale || 1).toFixed(2)}×</span></span>
                    <input type="range" min="1" max="4" step="0.05" value={selected.cropScale || 1} onChange={(event) => updateSelected({ cropScale: Number(event.target.value), fit: "cover" })} className="w-full" />
                  </label>
                  <label className="block mt-2 text-xs text-muted">
                    <span className="flex justify-between mb-1"><span>{t("cropHorizontal")}</span><span className="num">{Math.round(selected.cropX)}%</span></span>
                    <input type="range" min="0" max="100" step="1" value={selected.cropX} onChange={(event) => updateSelected({ cropX: Number(event.target.value) })} className="w-full" />
                  </label>
                  <label className="block mt-2 text-xs text-muted">
                    <span className="flex justify-between mb-1"><span>{t("cropVertical")}</span><span className="num">{Math.round(selected.cropY)}%</span></span>
                    <input type="range" min="0" max="100" step="1" value={selected.cropY} onChange={(event) => updateSelected({ cropY: Number(event.target.value) })} className="w-full" />
                  </label>
                  {cropMode && <p className="text-[11.5px] text-muted mt-2">{t("cropDragHint")}</p>}
                </div>
              ) : (
                <button className="btn btn-primary w-full" onClick={() => { setFileTargetId(selected.id); fileInputRef.current?.click(); }}>
                  <Icon name="image" />{t("addImage")}
                </button>
              )}

              <div className="grid grid-cols-2 gap-2">
                <button className="btn btn-secondary whitespace-nowrap" onClick={() => changeLayer(1)}><Icon name="chevron-up" />{t("layerForward")}</button>
                <button className="btn btn-secondary whitespace-nowrap" onClick={() => changeLayer(-1)}><Icon name="chevron-down" />{t("layerBackward")}</button>
              </div>
            </>
          )}
        </section>
      )}

      {inspectorTab === "layers" && (
        <section className="card p-4 space-y-3 motion-tab-panel">
          <div className="flex items-center justify-between gap-2">
            <div className="label">{t("layers")} · {objectCount}</div>
            <label className="inline-flex gap-1.5 items-center text-[11px] text-muted cursor-pointer">
              <input type="checkbox" className="check" checked={precise} onChange={(event) => setPrecise(event.target.checked)} />
              {t("precise")}
            </label>
          </div>
          <label className="flex items-center gap-2 text-xs text-muted cursor-pointer">
            <input type="checkbox" className="check" checked={snapEnabled} onChange={(event) => setSnapEnabled(event.target.checked)} />
            <span>{t("snapping")}</span>
          </label>
          <p className="text-[11.5px] text-muted leading-relaxed">{t("moveHint")}</p>
          {sortedObjects.length === 0 ? (
            <p className="text-sm text-muted py-2">{t("noObjects")}</p>
          ) : (
            <div className="space-y-1 max-h-64 overflow-auto -mx-1 px-1">
              {sortedObjects.map((item, index) => (
                <div
                  key={item.id}
                  className={
                    "flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs " +
                    (selectedIds.includes(item.id) || selectedId === item.id
                      ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-text)]"
                      : "hover:bg-[color:var(--surface-3)]")
                  }
                >
                  <button
                    draggable
                    onClick={() => { setSelectedId(item.id); setSelectedIds([item.id]); }}
                    onDragStart={(event) => {
                      event.dataTransfer.setData("text/plain", item.id);
                      event.dataTransfer.effectAllowed = "move";
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={(event) => {
                      event.preventDefault();
                      reorderLayers(event.dataTransfer.getData("text/plain"), item.id);
                    }}
                    className="flex-1 min-w-0 flex items-center gap-2 py-1.5 text-left cursor-grab active:cursor-grabbing"
                    title={t("reorderLayers")}
                  >
                    <Icon name="grip" className="text-muted shrink-0" />
                    <Icon name={item.src ? "image" : "frame"} className="shrink-0" />
                    <span className="flex-1 truncate">{item.name || (item.src ? t("image") : t("frame"))}</span>
                    <span className="text-[10px] opacity-70 num shrink-0">{Math.round(item.width)}×{Math.round(item.height)}</span>
                  </button>
                  <button
                    className="icon-btn !w-7 !h-7 shrink-0"
                    aria-label={t("moveUp")}
                    disabled={index === 0}
                    onClick={() => {
                      const ordered = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
                      const target = ordered[index - 1];
                      if (target) reorderLayers(item.id, target.id);
                    }}
                  >
                    <Icon name="chevron-up" size="xs" />
                  </button>
                  <button
                    className="icon-btn !w-7 !h-7 shrink-0"
                    aria-label={t("moveDown")}
                    disabled={index === sortedObjects.length - 1}
                    onClick={() => {
                      const ordered = [...objectsRef.current].sort((a, b) => a.zIndex - b.zIndex);
                      const target = ordered[index + 1];
                      if (target) reorderLayers(item.id, target.id);
                    }}
                  >
                    <Icon name="chevron-down" size="xs" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );

  return (
    <div ref={pageRef} className="max-w-[1500px] mx-auto">
      <div className="flex flex-wrap items-end justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-[24px] md:text-3xl font-bold tracking-tight">{t("qpTitle")}</h1>
          <p className="text-sm text-muted mt-1">
            {t("qpSubtitle")} <span className="kbd ml-1 hidden md:inline">Ctrl V</span>
          </p>
        </div>
        <div className="flex flex-wrap gap-2 no-print">
          <button className="btn btn-secondary" onClick={undo} disabled={!undoStack.current.length} title={t("undo")}>
            <Icon name="undo" /><span className="hidden sm:inline">{t("undo")}</span>
          </button>
          <button className="btn btn-secondary" onClick={redo} disabled={!redoStack.current.length} title={t("redo")}>
            <Icon name="rotate-right" /><span className="hidden sm:inline">{t("redo")}</span>
          </button>
          <button className="btn btn-secondary hidden sm:inline-flex" onClick={handleClear} disabled={!objectCount}>
            <Icon name="trash" />{t("clearSheet")}
          </button>
          <button className="btn btn-primary" onClick={() => setPrintDialogOpen(true)} disabled={!objectCount}>
            <Icon name="print" />{t("printSheet")}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
        <section className="card p-3 md:p-4 min-w-0">
          {/* Toolbar ---------------------------------------------------- */}
          <div className="flex flex-wrap items-center gap-2 mb-3 no-print">
            <button className="btn btn-primary" onClick={() => { setFileTargetId(undefined); fileInputRef.current?.click(); }}>
              <Icon name="plus" /> {t("addImages")}
            </button>
            <button className="btn btn-secondary" onClick={() => addFrame()}>
              <Icon name="frame" /> {t("addFrame")}
            </button>
            <button ref={photoSheetButtonRef} className="btn btn-secondary" onClick={() => setPhotoSheetOpen(true)}>
              <Icon name="image" /> {t("photoSheet")}
            </button>
            <div className="flex items-center gap-1.5 ml-auto">
              <button
                onClick={() => setSnapEnabled((value) => !value)}
                aria-pressed={snapEnabled}
                className={
                  "btn btn-sm " +
                  (snapEnabled ? "btn-secondary !border-[color:var(--brand-line)] !text-[color:var(--brand-text)]" : "btn-ghost text-muted")
                }
                title={t("snappingHint")}
              >
                <Icon name="object-group" />
                <span className="hidden lg:inline">{snapEnabled ? t("snapOn") : t("snapOff")}</span>
              </button>
              <button
                onClick={() => setPrecise((value) => !value)}
                aria-pressed={precise}
                className={
                  "btn btn-sm " +
                  (precise ? "btn-secondary !border-[color:var(--brand-line)] !text-[color:var(--brand-text)]" : "btn-ghost text-muted")
                }
                title={t("preciseHint")}
              >
                <Icon name="crop" />
                <span className="hidden lg:inline">{t("precise")}</span>
              </button>
            </div>
          </div>

          {/* Selection actions ------------------------------------------ */}
          {selectedCount > 0 && (
            <div className="rounded-xl border p-2 mb-3 no-print" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
              <div className="flex items-center justify-between gap-2 min-w-0 mb-2">
                <div className="min-w-0">
                  <div className="font-semibold text-xs truncate">
                    {selectedCount > 1 ? `${selectedCount} ${t("selectedCount")}` : selected?.name ?? t("noSelection")}
                  </div>
                  <div className="text-[10.5px] text-muted mt-0.5">
                    {selectedCount > 1 ? t("multipleSelectionHint") : t("moveHint")}
                  </div>
                </div>
                <button
                  className="btn btn-ghost !px-2 !py-1.5 text-xs"
                  onClick={() => { setSelectedId(null); setSelectedIds([]); setCropMode(false); }}
                >
                  {t("close")}
                </button>
              </div>
              <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-0.5">
                {selectedCount === 1 && selected?.src && (
                  <>
                    <button
                      className={
                        "btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0 " +
                        (cropMode ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")
                      }
                      onClick={() => { setCropMode((value) => !value); updateSelected({ fit: "cover" }); }}
                    >
                      <Icon name="crop" /> {cropMode ? t("finishCrop") : t("cropMode")}
                    </button>
                    <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0" onClick={() => { setFileTargetId(selected.id); fileInputRef.current?.click(); }}>
                      <Icon name="image" /> {t("replaceImage")}
                    </button>
                    <button
                      className={
                        "btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0 " +
                        (selected.fit === "cover" ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")
                      }
                      onClick={() => updateSelected({ fit: "cover" })}
                    >
                      {t("cover")}
                    </button>
                    <button
                      className={
                        "btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0 " +
                        (selected.fit === "contain" ? "!border-[color:var(--brand)] !text-[color:var(--brand-text)]" : "")
                      }
                      onClick={() => updateSelected({ fit: "contain" })}
                    >
                      {t("contain")}
                    </button>
                  </>
                )}
                <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0" onClick={duplicateSelected}><Icon name="copy" /> {t("duplicate")}</button>
                <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0" onClick={rotateSelected}><Icon name="rotate" /> 90°</button>
                <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0" onClick={bringToFront}><Icon name="chevron-up" /> {t("bringToFront")}</button>
                <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs shrink-0" onClick={sendToBack}><Icon name="chevron-down" /> {t("sendToBack")}</button>
                <button className="btn btn-danger !px-2.5 !py-1.5 text-xs shrink-0" onClick={deleteSelected}><Icon name="trash" /> {t("delete")}</button>
              </div>
            </div>
          )}

          {/* Canvas ------------------------------------------------------ */}
          <div
            ref={previewRef}
            className={
              "relative min-h-[380px] md:min-h-[560px] rounded-xl flex items-center justify-center overflow-auto p-3 md:p-6 transition-colors " +
              (dragOver ? "ring-2 ring-[color:var(--brand)]" : "")
            }
            style={{ background: "color-mix(in srgb, var(--canvas) 90%, var(--ink))" }}
            onDragOver={(event) => {
              event.preventDefault();
              setDragOver(true);
              const frame = getFrameAtClientPoint(event.clientX, event.clientY);
              setDropTargetId(frame?.id ?? null);
            }}
            onDragLeave={(event) => {
              if (!event.currentTarget.contains(event.relatedTarget as Node | null)) { setDragOver(false); setDropTargetId(null); }
            }}
            onDrop={handleDrop}
            onContextMenu={(event) => {
              event.preventDefault();
              const element = (event.target as HTMLElement).closest("[data-object-id]") as HTMLElement | null;
              const objectId = element?.dataset.objectId ?? null;
              if (objectId) { setSelectedId(objectId); setSelectedIds([objectId]); setInspectorTab("object"); }
              const targetRect = element?.getBoundingClientRect();
              const keyboardContextMenu = event.clientX === 0 && event.clientY === 0;
              const anchorX = keyboardContextMenu && targetRect ? targetRect.left + targetRect.width / 2 : event.clientX;
              const anchorY = keyboardContextMenu && targetRect ? targetRect.top + targetRect.height / 2 : event.clientY;
              setContextMenuPosition(null);
              setContextMenu({ x: anchorX, y: anchorY, objectId });
            }}
          >
            <div
              ref={artboardRef}
              className="canvas-artboard relative shrink-0"
              style={{
                width: paperWidth * previewScale,
                height: paperHeight * previewScale,
                touchAction: "none",
              }}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              onPointerCancel={handlePointerUp}
              onPointerDown={(event) => {
                if ((event.target as HTMLElement).id === "print-area") {
                  event.preventDefault();
                  event.currentTarget.setPointerCapture(event.pointerId);
                  const rect = artboardRef.current?.getBoundingClientRect();
                  if (!rect) return;
                  const x = (event.clientX - rect.left) / previewScale;
                  const y = (event.clientY - rect.top) / previewScale;
                  marqueeRef.current = {
                    pointerId: event.pointerId,
                    startX: x,
                    startY: y,
                    additive: event.shiftKey,
                  };
                  setSelectionRect({ x, y, width: 0, height: 0 });
                  setContextMenu(null);
                  setCropMode(false);
                  if (!event.shiftKey) {
                    setSelectedId(null);
                    setSelectedIds([]);
                    setInspectorTab("sheet");
                  }
                }
              }}
            >
              <div
                id="print-area"
                className="relative bg-white"
                style={{
                  width: `${paperWidth}mm`,
                  height: `${paperHeight}mm`,
                  transform: `scale(${previewScale / (96 / 25.4)})`,
                  transformOrigin: "top left",
                  boxShadow: "0 8px 28px rgba(0,0,0,.16)",
                  overflow: "hidden",
                  backgroundColor: paperBackground,
                }}
              >
                <div
                  className="absolute pointer-events-none no-print"
                  style={{
                    left: `${margin}mm`, top: `${margin}mm`,
                    width: `${innerWidth}mm`, height: `${innerHeight}mm`,
                    border: "1px dashed #b9bec4", opacity: 0.75,
                  }}
                  aria-label={t("marginGuide")}
                />
                {guides.x !== null && (
                  <div className="absolute top-0 bottom-0 pointer-events-none no-print" style={{ left: `${guides.x}mm`, borderLeft: "1px solid #1677d2", zIndex: 1000 }} />
                )}
                {guides.y !== null && (
                  <div className="absolute left-0 right-0 pointer-events-none no-print" style={{ top: `${guides.y}mm`, borderTop: "1px solid #1677d2", zIndex: 1000 }} />
                )}

                {objects.length === 0 && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-6 pointer-events-none" style={{ color: "#5c6166" }}>
                    <div className="w-12 h-12 rounded-full flex items-center justify-center mb-3" style={{ background: "#f3e3e4", color: "#9C1C26" }}><Icon name="image" size="lg" /></div>
                    <div className="font-semibold text-sm" style={{ color: "#3c4045" }}>{t("emptyTitle")}</div>
                    <p className="text-xs mt-1 max-w-[230px]">{t("emptyHint")}</p>
                  </div>
                )}

                {objects.map((item) => {
                  const shape = SHAPE_STYLE[item.shape];
                  const active = selectedIds.includes(item.id) || item.id === selectedId;
                  const isDropTarget = item.id === dropTargetId;
                  return (
                    <div
                      key={item.id}
                      data-object-id={item.id}
                      className="canvas-object absolute select-none"
                      onPointerDown={(event) => startDrag(event, item, "move")}
                      style={{
                        left: `${item.x}mm`, top: `${item.y}mm`,
                        width: `${item.width}mm`, height: `${item.height}mm`,
                        transform: "rotate(" + item.rotation + "deg)",
                        transformOrigin: "center center", zIndex: item.zIndex,
                        cursor: "move", touchAction: "none",
                        outline: isDropTarget ? "2px solid #1677d2" : active ? "2px solid #9C1C26" : "none",
                        outlineOffset: isDropTarget || active ? "2px" : "0",
                      }}
                      title={item.name}
                    >
                      <div className="absolute inset-0 overflow-hidden" style={{ borderRadius: shape.borderRadius, clipPath: shape.clipPath }}>
                        {item.src ? (
                          <img src={item.src} alt={item.name} draggable={false} className="w-full h-full pointer-events-none" style={{ objectFit: item.fit, objectPosition: item.cropX + "% " + item.cropY + "%", transform: "scale(" + item.cropScale + ")", transformOrigin: "center center", display: "block" }} />
                        ) : (
                          <div className="canvas-frame-placeholder w-full h-full flex flex-col items-center justify-center text-center p-2" style={{ background: "transparent", border: "1.5px dashed #aeb4bb", color: "#5c6166" }}>
                            <Icon name="image" size="lg" />
                            <span className="canvas-frame-hint text-[10px] font-medium mt-1">{t("dropToFill")}</span>
                          </div>
                        )}
                      </div>
                      {active && (
                        <>
                          <div className="absolute inset-0 pointer-events-none no-print" style={{ border: "1px solid var(--brand)", borderRadius: shape.borderRadius }} />
                          {selectedCount <= 1 && (
                            <>
                              <div className="absolute left-1/2 -top-5 -translate-x-1/2 w-px h-4 no-print" style={{ background: "var(--brand)" }} />
                              <button
                                type="button"
                                className="absolute left-1/2 -top-10 -translate-x-1/2 w-7 h-7 rounded-full border-2 border-white bg-[color:var(--brand)] text-white shadow-sm flex items-center justify-center no-print"
                                style={{ cursor: "grab", touchAction: "none" }}
                                onPointerDown={(event) => startDrag(event, item, "rotate")}
                                aria-label={t("rotateObject")}
                                title={t("rotateObject")}
                              >
                                <Icon name="rotate" size="xs" />
                              </button>
                            </>
                          )}
                          {selectedCount <= 1 && ([
                            { id: "nw", style: { left: "-6px", top: "-6px", cursor: "nwse-resize" } },
                            { id: "n", style: { left: "calc(50% - 6px)", top: "-6px", cursor: "ns-resize" } },
                            { id: "ne", style: { right: "-6px", top: "-6px", cursor: "nesw-resize" } },
                            { id: "e", style: { right: "-6px", top: "calc(50% - 6px)", cursor: "ew-resize" } },
                            { id: "se", style: { right: "-6px", bottom: "-6px", cursor: "nwse-resize" } },
                            { id: "s", style: { left: "calc(50% - 6px)", bottom: "-6px", cursor: "ns-resize" } },
                            { id: "sw", style: { left: "-6px", bottom: "-6px", cursor: "nesw-resize" } },
                            { id: "w", style: { left: "-6px", top: "calc(50% - 6px)", cursor: "ew-resize" } },
                          ] as const).map((handle) => (
                            <button
                              key={handle.id}
                              type="button"
                              className="absolute w-[13px] h-[13px] rounded-[3px] border-2 border-white bg-[color:var(--brand)] shadow-sm no-print"
                              style={{ ...handle.style, touchAction: "none" }}
                              onPointerDown={(event) => startDrag(event, item, "resize", handle.id)}
                              aria-label={t("resize")}
                              title={t("resize")}
                            />
                          ))}
                        </>
                      )}
                    </div>
                  );
                })}
                {selectionRect && (
                  <div
                    className="absolute pointer-events-none no-print"
                    style={{
                      left: selectionRect.x + "mm",
                      top: selectionRect.y + "mm",
                      width: selectionRect.width + "mm",
                      height: selectionRect.height + "mm",
                      border: "1px solid #1677d2",
                      background: "rgba(22,119,210,.12)",
                      zIndex: 9999,
                    }}
                  />
                )}
              </div>
            </div>
          </div>

          {/* Canvas footer ---------------------------------------------- */}
          <div className="flex flex-wrap items-center justify-between gap-3 mt-3 text-xs text-muted no-print">
            <div className="flex items-center gap-2 min-w-0">
              <span className="font-medium">{t("sheetPreview")}</span>
              <span className="chip">{paperLabel} · {t(prefs.orientation)}</span>
              <span className="hidden sm:inline">{paperSize.w}×{paperSize.h} mm</span>
              <span className="hidden sm:inline">· {objectCount} {t("objectCount")}</span>
            </div>
            <div className="flex items-center gap-1.5 ml-auto">
              <button className="icon-btn !w-10 !h-10 shrink-0" aria-label={t("zoomOut")} title={t("zoomOut")} onClick={() => setZoom((value) => clamp(value - 0.1, 0.5, 2))}>
                <Icon name="minus" size="sm" />
              </button>
              <input
                aria-label={t("zoom")}
                type="range"
                min="0.5"
                max="2"
                step="0.05"
                value={zoom}
                onChange={(event) => setZoom(Number(event.target.value))}
                className="w-20 sm:w-28"
              />
              <span className="num w-11 text-right">{Math.round(zoom * 100)}%</span>
              <button className="icon-btn !w-10 !h-10 shrink-0" aria-label={t("zoomIn")} title={t("zoomIn")} onClick={() => setZoom((value) => clamp(value + 0.1, 0.5, 2))}>
                <Icon name="plus" size="sm" />
              </button>
              <button className="btn btn-secondary !px-2.5 !py-1.5 text-xs" onClick={() => setZoom(1)}>{t("zoomFit")}</button>
            </div>
          </div>
        </section>

        {isWide ? (
          <aside className="no-print">{inspector}</aside>
        ) : (
          <div className="no-print lg:hidden">{inspector}</div>
        )}
      </div>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={(event) => {
          const files = Array.from(event.target.files ?? []);
          if (files.length) loadFiles(files, fileTargetId);
          setFileTargetId(undefined);
          event.target.value = "";
        }}
      />

      <Modal
        open={printDialogOpen}
        onClose={() => setPrintDialogOpen(false)}
        title={t("printDialogTitle")}
        size="sm"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => setPrintDialogOpen(false)}>{t("cancel")}</button>
            <button
              className="btn btn-primary"
              onClick={() => {
                setPrintDialogOpen(false);
                void printSheet();
              }}
            >
              <Icon name="print" /> {t("printNow")}
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <p className="text-sm text-[color:var(--ink)]">
            {t("printDialogSummary")
              .replace("{count}", String(objectCount))
              .replace("{paper}", paperLabel)
              .replace("{orientation}", t(prefs.orientation))}
          </p>
          <ul className="space-y-2 text-[12.5px] text-muted leading-relaxed">
            <li className="flex gap-2"><Icon name="circle-check" size="sm" className="mt-0.5 shrink-0 text-[color:var(--brand-text)]" /><span>{t("printDialogScale")}</span></li>
            <li className="flex gap-2"><Icon name="circle-check" size="sm" className="mt-0.5 shrink-0 text-[color:var(--brand-text)]" /><span>{t("printDialogBackground")}</span></li>
          </ul>
        </div>
      </Modal>

      <PhotoSheetBuilder open={photoSheetOpen} onClose={() => setPhotoSheetOpen(false)} />

      {contextMenu && createPortal((
        <div
          ref={contextMenuRef}
          data-context-menu
          role="menu"
          aria-label={contextObject ? contextObject.name : t("quickActions")}
          className="fixed z-[10000] w-[228px] max-w-[calc(100vw-20px)] max-h-[calc(100dvh-20px)] overflow-y-auto overscroll-contain rounded-xl border p-1.5 shadow-xl no-print"
          style={{
            left: contextMenuPosition?.left ?? clamp(contextMenu.x + 8, 10, window.innerWidth - 238),
            top: contextMenuPosition?.top ?? clamp(contextMenu.y + 8, 10, window.innerHeight - 260),
            background: "var(--surface)",
            borderColor: "var(--line)",
          }}
          onContextMenu={(event) => event.preventDefault()}
          onPointerDown={(event) => event.stopPropagation()}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setContextMenu(null);
              return;
            }
            const items = Array.from(contextMenuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]') ?? []);
            if (!items.length) return;
            const currentIndex = items.indexOf(document.activeElement as HTMLButtonElement);
            let nextIndex = currentIndex;
            if (event.key === "ArrowDown") nextIndex = currentIndex < 0 ? 0 : (currentIndex + 1) % items.length;
            else if (event.key === "ArrowUp") nextIndex = currentIndex < 0 ? items.length - 1 : (currentIndex - 1 + items.length) % items.length;
            else if (event.key === "Home") nextIndex = 0;
            else if (event.key === "End") nextIndex = items.length - 1;
            else return;
            event.preventDefault();
            items[nextIndex]?.focus();
          }}
        >
          {contextObject ? (
            <>
              <div className="px-2.5 pt-1.5 pb-2">
                <div className="text-xs font-semibold truncate">{contextObject.name}</div>
                <div className="text-[10px] text-muted mt-0.5">
                  {contextObject.src ? t("image") : t("frame")} · {Math.round(contextObject.width)} × {Math.round(contextObject.height)} mm
                </div>
              </div>
              <div className="my-1 border-t" style={{ borderColor: "var(--line)" }} />
              <ContextAction label={t("copy")} icon="copy" onClick={() => runContextAction("copy")} />
              <ContextAction label={t("cut")} icon="scissors" onClick={() => runContextAction("cut")} />
              <ContextAction label={t("duplicate")} icon="copy" onClick={() => runContextAction("duplicate")} />
              {objects.length > 1 && <ContextAction label={t("selectAll")} icon="object-group" onClick={() => runContextAction("select-all")} />}
              {contextObject.src && (
                <>
                  <div className="px-2.5 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-wide text-muted">{t("imageFit")}</div>
                  <ContextAction label={t("cropMode")} icon="crop" onClick={() => runContextAction("crop")} />
                  <ContextAction label={t("cover")} icon="expand" onClick={() => runContextAction("cover")} />
                  <ContextAction label={t("contain")} icon="compress" onClick={() => runContextAction("contain")} />
                  <ContextAction label={t("resetCrop")} icon="rotate" onClick={() => runContextAction("reset-crop")} />
                  <ContextAction label={t("replaceImage")} icon="image" onClick={() => runContextAction("replace")} />
                </>
              )}
              {!contextObject.src && contextObject.kind === "frame" && (
                <ContextAction label={t("addImage")} icon="image" onClick={() => runContextAction("replace")} />
              )}
              <div className="my-1 border-t" style={{ borderColor: "var(--line)" }} />
              <ContextAction label={t("rotateLeft")} icon="rotate" onClick={() => runContextAction("rotate")} />
              {objects.length > 1 && (
                <>
                  <ContextAction label={t("bringToFront")} icon="chevron-up" onClick={() => runContextAction("front")} />
                  <ContextAction label={t("sendToBack")} icon="chevron-down" onClick={() => runContextAction("back")} />
                </>
              )}
              <div className="my-1 border-t" style={{ borderColor: "var(--line)" }} />
              <ContextAction label={t("delete")} icon="trash" danger onClick={() => runContextAction("delete")} />
            </>
          ) : (
            <>
              {objects.length > 0 && <ContextAction label={t("selectAll")} icon="object-group" onClick={() => runContextAction("select-all")} />}
              {clipboardRef.current.length > 0 && <ContextAction label={t("paste")} icon="paste" onClick={() => runContextAction("paste")} />}
              {objects.length > 0 && <div className="my-1 border-t" style={{ borderColor: "var(--line)" }} />}
              <ContextAction label={t("addFrame")} icon="frame" onClick={() => runContextAction("add-selected-frame")} />
            </>
          )}
        </div>
      ), document.body)}
    </div>
  );
}

function AlignTools({
  onAlign,
  onDistribute,
  canDistribute,
}: {
  onAlign: (axis: "x" | "y", mode: "start" | "center" | "end", toSelection: boolean) => void;
  onDistribute: (axis: "x" | "y") => void;
  canDistribute: boolean;
}) {
  const { t } = useI18n();
  const buttons: { icon: string; label: string; run: () => void }[] = [
    { icon: "chevron-left", label: t("alignLeft"), run: () => onAlign("x", "start", false) },
    { icon: "object-group", label: t("alignCenterH"), run: () => onAlign("x", "center", false) },
    { icon: "chevron-right", label: t("alignRight"), run: () => onAlign("x", "end", false) },
    { icon: "chevron-up", label: t("alignTop"), run: () => onAlign("y", "start", false) },
    { icon: "object-group", label: t("alignCenterV"), run: () => onAlign("y", "center", false) },
    { icon: "chevron-down", label: t("alignBottom"), run: () => onAlign("y", "end", false) },
  ];
  return (
    <div>
      <div className="label mb-1.5">{t("alignTools")}</div>
      <div className="grid grid-cols-3 gap-1.5">
        {buttons.map((button, index) => (
          <button
            key={`${button.label}-${index}`}
            className="btn btn-secondary !px-1.5 !py-2 text-[11px] flex-col !h-auto gap-1"
            onClick={button.run}
            title={button.label}
          >
            <Icon name={button.icon} size="sm" />
            <span className="truncate w-full">{button.label}</span>
          </button>
        ))}
      </div>
      {canDistribute && (
        <div className="grid grid-cols-2 gap-1.5 mt-2">
          <button className="btn btn-secondary !py-1.5 text-[11px]" onClick={() => onDistribute("x")}>{t("spreadEvenly")}</button>
          <button className="btn btn-secondary !py-1.5 text-[11px]" onClick={() => onDistribute("y")}>{t("spreadEvenly")}</button>
        </div>
      )}
    </div>
  );
}

function ContextAction({ label, icon, onClick, danger = false }: {
  label: string;
  icon: string;
  onClick: () => void;
  danger?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={
        "w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-left text-xs transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--brand)] " +
        (danger ? "text-red-600 hover:bg-red-50" : "hover:bg-[color:var(--surface-3)]")
      }
      onClick={onClick}
    >
      <Icon name={icon} /><span>{label}</span>
    </button>
  );
}

function NumberField({ label, value, step, suffix, onChange }: {
  label: string;
  value: number;
  step: number;
  suffix?: string;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block min-w-0">
      <span className="label block mb-1">{label}</span>
      <div className="relative">
        <input
          type="number"
          min="0"
          step={step}
          value={Number(value.toFixed(2))}
          onChange={(event) => { const raw = event.target.value; if (raw !== "" && Number.isFinite(Number(raw))) onChange(Number(raw)); }}
          className="input num !pr-7"
        />
        {suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-muted">{suffix}</span>}
        {!suffix && <span className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] text-muted">mm</span>}
      </div>
    </label>
  );
}
