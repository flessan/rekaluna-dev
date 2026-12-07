// Centralized local storage layer for Rekaluna.
// All persistence goes through here so nothing is scattered across the app.

import { normalizePaperSize } from "../features/quickprint/paper";

export type ThemeMode = "light" | "dark" | "system";

export interface PrintPrefs {
  /** Paper id from src/features/quickprint/paper.ts (A4, 4R, Letter, …). */
  paper: string;
  orientation: "portrait" | "landscape";
  scaling: "fit" | "fill" | "original";
  margin: "none" | "small" | "normal" | "large";
  background: string;
}

export interface Service {
  id: string;
  name: string;
  price: number;
  color?: string;
}

export type TransactionItem = {
  id: string;
  serviceId?: string;
  name: string;
  price: number;
  qty: number;
  note?: string;
  createdAt: number;
};

export type FavoriteKind = "tool" | "resource" | "action";
export interface Favorite {
  id: string;
  kind: FavoriteKind;
  label: string;
  icon: string;
  target: string; // route or action key
}

export interface RecentItem {
  id: string;
  kind: "print" | "price" | "resource" | "calc";
  label: string;
  meta?: string;
  createdAt: number;
}

export interface PhotoSheetPrefs {
  /** Paper id from src/features/quickprint/paper.ts (A4, 4R, Letter, …). */
  paper: string;
  orientation: "portrait" | "landscape";
  perPage: 2 | 4 | 6 | 9 | 16;
  gap: number;
  fit: "fit" | "crop";
  cutLines: boolean;
  autoRotate: boolean;
  advancedMode: boolean;
}

export interface AppSettings {
  theme: ThemeMode;
  print: PrintPrefs;
  quickMoney: number[];
  photoSheet: PhotoSheetPrefs;
}

export interface AppData {
  settings: AppSettings;
  services: Service[];
  favorites: Favorite[];
  recents: RecentItem[];
  resources: ResourceLink[];
}

export interface ResourceLink {
  id: string;
  name: string;
  url: string;
  category: ResourceCategory;
  note?: string;
  /** Printer or tool brand, used to group driver downloads. */
  brand?: string;
}

export type ResourceCategory = "Driver" | "Printing" | "PDF" | "Image" | "Utility";

const KEY = "rekaluna:v1";
const RESOURCE_CATALOG_VERSION_KEY = "rekaluna:resource-catalog:v2";
const RESOURCE_CATALOG_VERSION = "4";

const DEFAULT_QUICK_MONEY = [250, 500, 1000, 2000, 5000, 10000, 20000, 50000, 100000];

const DEFAULT_SERVICES: Service[] = [
  { id: "svc-bw", name: "Print Black & White", price: 500 },
  { id: "svc-color", name: "Print Color", price: 1000 },
  { id: "svc-copy-bw", name: "Photocopy Black & White", price: 250 },
  { id: "svc-copy-color", name: "Photocopy Color", price: 500 },
  { id: "svc-scan", name: "Scan", price: 500 },
  { id: "svc-laminate", name: "Lamination", price: 3000 },
];

const DEFAULT_RESOURCES: ResourceLink[] = [
  // --- Printing setup -------------------------------------------------------
  { id: "res-cups-local", name: "CUPS Web Interface", url: "http://localhost:631", category: "Printing", brand: "Linux", note: "Manage printer queues and jobs on this computer from the browser." },
  { id: "res-openprinting-cups", name: "CUPS Documentation", url: "https://openprinting.github.io/cups/", category: "Printing", brand: "Linux", note: "Reference for the Common UNIX Printing System: queues, options, and troubleshooting." },
  { id: "res-paper-sizes", name: "Paper Sizes Reference", url: "https://papersizes.io/", category: "Printing", note: "Look up ISO, US, and photo paper dimensions before you set up a layout." },

  // --- Drivers --------------------------------------------------------------
  { id: "res-epson-download-printer-driver", name: "Epson Driver Download", url: "https://www.epson.co.id/Support/Printers/sh/s1", category: "Driver", brand: "Epson", note: "Official Epson drivers and utilities for Windows and Linux, by model." },
  { id: "res-epson-l3210-linux", name: "Epson EcoTank L3210 Support", url: "https://www.epson.co.id/Printer-InkTank/L-Series/Epson-EcoTank-L3210/s/SPT_C11CJ68501", category: "Driver", brand: "Epson", note: "Official downloads for the L3210 printer and scanner." },
  { id: "res-epson-linux-download-center", name: "Epson Linux Download Center", url: "https://download.ebz.epson.net/dsc/search/01/search/?OSC=LX", category: "Driver", brand: "Epson", note: "ESC/P-R and ESC/P-R 2 packages plus the Epson Linux utilities." },
  { id: "res-canon-download-printer-driver", name: "Canon Driver Download", url: "https://id.canon/en/support/download", category: "Driver", brand: "Canon", note: "Official Canon drivers, software, and manuals for every product line." },
  { id: "res-hp-download-printer-driver", name: "HP Driver Download", url: "https://support.hp.com/drivers/printers", category: "Driver", brand: "HP", note: "Official HP printer drivers and software by model." },
  { id: "res-brother-linux-drivers", name: "Brother Driver Download", url: "https://support.brother.com/g/b/downloadtop.aspx", category: "Driver", brand: "Brother", note: "Pick your model and Linux distribution to get the right package." },
  { id: "res-openprinting-printer-db", name: "OpenPrinting Printer Database", url: "https://openprinting.org/printers", category: "Driver", brand: "OpenPrinting", note: "Check which driver a printer model uses and which packages support it." },
  { id: "res-gutenprint", name: "Gutenprint", url: "https://gimp-print.sourceforge.io/", category: "Driver", brand: "OpenPrinting", note: "Open-source drivers that cover a lot of inkjet and photo printers." },

  // --- PDF ------------------------------------------------------------------
  { id: "res-pdfgear-add-pages", name: "PDFgear · Add Pages to PDF", url: "https://www.pdfgear.com/add-pages-to-pdf/", category: "PDF", note: "Insert PDF pages, photos, or blank pages, then rearrange the sequence in the browser." },
  { id: "res-pdfarranger", name: "PDF Arranger", url: "https://github.com/pdfarranger/pdfarranger", category: "PDF", note: "Desktop tool to merge, split, rotate, crop, and rearrange PDF pages." },
  { id: "res-pdfsam-basic", name: "PDFsam Basic", url: "https://pdfsam.org/pdfsam-basic/", category: "PDF", note: "Merge, split, extract, rotate, and reorder PDF pages." },
  { id: "res-qpdf", name: "qpdf", url: "https://qpdf.sourceforge.io/", category: "PDF", note: "Command-line PDF inspection and transformation utility." },
  { id: "res-ghostscript", name: "Ghostscript", url: "https://ghostscript.readthedocs.io/", category: "PDF", note: "PDF and PostScript processing for advanced print workflows." },
  { id: "res-ilovepdf", name: "iLovePDF", url: "https://www.ilovepdf.com/", category: "PDF", note: "Quick browser tools for merging, compressing, and converting PDFs." },
  { id: "res-smallpdf", name: "Smallpdf", url: "https://smallpdf.com/", category: "PDF", note: "Browser PDF editor for the everyday fixes a customer asks for." },

  // --- Image ----------------------------------------------------------------
  { id: "res-deshkit-photo-sheet", name: "DeshKit · Photos to A4 Sheet", url: "https://deshkit.com/photos-to-a4-sheet/", category: "Image", note: "Arrange several photos on printable paper sizes and export through the print dialog." },
  { id: "res-squoosh", name: "Squoosh · Image Compressor", url: "https://squoosh.app/", category: "Image", note: "Shrink a photo before printing so the page does not stall on ink." },

  // --- Utilities ------------------------------------------------------------
  { id: "res-lightshot", name: "Lightshot Screenshot", url: "https://app.prntscr.com/", category: "Utility", note: "Fast screen capture for sending proofs to a customer." },
  { id: "res-qrconvert", name: "QR Code Generator", url: "https://www.qr-code-generator.com/", category: "Utility", note: "Make a QR code for a shop poster or a packaging label." },
];

/**
 * The catalog as it shipped in v3. Used to tell an untouched built-in entry
 * apart from one the operator edited, so upgrades never overwrite their work.
 */
const PREVIOUS_RESOURCES: ResourceLink[] = [
  { id: "res-epson-download-printer-driver", name: "Epson Download Printer Driver", url: "https://www.epson.co.id/Support/Printers/sh/s1", category: "Driver" },
  { id: "res-epson-l3210-linux", name: "Epson EcoTank L3210 Support", url: "https://www.epson.co.id/Printer-InkTank/L-Series/Epson-EcoTank-L3210/s/SPT_C11CJ68501", category: "Driver", note: "Official Linux printer and scanner downloads." },
  { id: "res-epson-linux-download-center", name: "Epson Linux Driver Download Center", url: "https://download.ebz.epson.net/dsc/search/01/search/?OSC=LX", category: "Driver", note: "Official ESC/P-R, ESC/P-R 2, and Linux utilities." },
  { id: "res-canon-download-printer-driver", name: "Canon Download Printer Driver", url: "https://id.canon/en/support/download", category: "Driver" },
  { id: "res-hp-download-printer-driver", name: "HP Download Printer Driver", url: "https://support.hp.com/drivers/printers", category: "Driver" },
  { id: "res-brother-linux-drivers", name: "Brother Linux Driver Downloads", url: "https://support.brother.com/g/b/downloadtop.aspx", category: "Driver", note: "Select your printer model and Linux distribution." },
  { id: "res-openprinting-printer-db", name: "OpenPrinting Printer Database", url: "https://openprinting.org/printers", category: "Driver", note: "Check Linux printer compatibility and available drivers." },
  { id: "res-gutenprint", name: "Gutenprint", url: "https://gimp-print.sourceforge.io/", category: "Driver", note: "Open-source printer drivers for many inkjet and photo printers." },
  { id: "res-cups-local", name: "CUPS Web Interface", url: "http://localhost:631", category: "Printing", note: "Manage printer queues, jobs, and printer administration on this device." },
  { id: "res-openprinting-cups", name: "CUPS Documentation", url: "https://openprinting.github.io/cups/", category: "Printing", note: "Documentation for the Common UNIX Printing System." },
  { id: "res-paper-sizes", name: "Paper Sizes Reference", url: "https://papersizes.io/", category: "Printing", note: "Check ISO, US, and other paper dimensions before printing." },
  { id: "res-ilovepdf", name: "iLovePDF", url: "https://www.ilovepdf.com/", category: "PDF" },
  { id: "res-smallpdf", name: "Smallpdf", url: "https://smallpdf.com/", category: "PDF" },
  { id: "res-pdfarranger", name: "PDF Arranger", url: "https://github.com/pdfarranger/pdfarranger", category: "PDF", note: "Desktop tool to merge, split, rotate, crop, and rearrange PDF pages." },
  { id: "res-pdfsam-basic", name: "PDFsam Basic", url: "https://pdfsam.org/pdfsam-basic/", category: "PDF", note: "Merge, split, extract, rotate, and reorder PDF pages." },
  { id: "res-qpdf", name: "qpdf", url: "https://qpdf.sourceforge.io/", category: "PDF", note: "Command-line PDF inspection and transformation utility." },
  { id: "res-ghostscript", name: "Ghostscript", url: "https://ghostscript.readthedocs.io/", category: "PDF", note: "PDF and PostScript processing tools for advanced print workflows." },
  { id: "res-pdfgear-add-pages", name: "PDFgear · Add Pages to PDF", url: "https://www.pdfgear.com/add-pages-to-pdf/", category: "PDF", note: "Insert and reorder PDF pages, images, or blank pages in one workflow." },
  { id: "res-deshkit-photo-sheet", name: "DeshKit · Photos to A4 Sheet", url: "https://deshkit.com/photos-to-a4-sheet/", category: "Image", note: "Arrange multiple photos on printable paper sizes and export through the browser print dialog." },
  { id: "res-lightshot", name: "Lightshot Screenshot", url: "https://app.prntscr.com/", category: "Utility" },
  { id: "res-qrconvert", name: "QR Code Generator", url: "https://www.qr-code-generator.com/", category: "Utility" },
];

const DEFAULT_FAVORITES: Favorite[] = [
  { id: "/print", kind: "tool", label: "Quick Print", icon: "print", target: "/print" },
  { id: "/price", kind: "tool", label: "Price Desk", icon: "calculator", target: "/price" },
];

const DEFAULT_SETTINGS: AppSettings = {
  theme: "light",
  print: {
    paper: "A4",
    orientation: "portrait",
    scaling: "fit",
    margin: "normal",
    background: "#FFFFFF",
  },
  quickMoney: DEFAULT_QUICK_MONEY,
  photoSheet: {
    paper: "A4",
    orientation: "portrait",
    perPage: 4,
    gap: 3,
    fit: "fit",
    cutLines: true,
    autoRotate: false,
    advancedMode: false,
  },
};

const DEFAULT_DATA: AppData = {
  settings: DEFAULT_SETTINGS,
  services: DEFAULT_SERVICES,
  favorites: DEFAULT_FAVORITES,
  recents: [],
  resources: DEFAULT_RESOURCES,
};

function read(): AppData {
  if (typeof window === "undefined") return structuredClone(DEFAULT_DATA);
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) {
      localStorage.setItem(RESOURCE_CATALOG_VERSION_KEY, RESOURCE_CATALOG_VERSION);
      return structuredClone(DEFAULT_DATA);
    }
    const parsed = JSON.parse(raw) as Partial<AppData>;
    const resources = mergeResources(parsed.resources);
    // Merge defaults to be forwards-compatible
    return {
      settings: {
        ...DEFAULT_SETTINGS, ...(parsed.settings ?? {}),
        print: {
          ...DEFAULT_SETTINGS.print,
          ...(parsed.settings?.print ?? {}),
          paper: normalizePaperSize(parsed.settings?.print?.paper),
        },
        quickMoney: parsed.settings?.quickMoney ?? DEFAULT_SETTINGS.quickMoney,
        photoSheet: {
          ...DEFAULT_SETTINGS.photoSheet,
          ...(parsed.settings?.photoSheet ?? {}),
          paper: normalizePaperSize(parsed.settings?.photoSheet?.paper),
        },
      },
      services: parsed.services && parsed.services.length ? parsed.services : DEFAULT_SERVICES,
      favorites: parsed.favorites ?? DEFAULT_FAVORITES,
      recents: parsed.recents ?? [],
      resources,
    };
  } catch {
    return structuredClone(DEFAULT_DATA);
  }
}

/**
 * Keep the operator's own resources, refresh the built-in ones so their
 * descriptions stay accurate, and never overwrite an entry they edited.
 */
function mergeResources(saved: ResourceLink[] | undefined): ResourceLink[] {
  const catalogVersion = typeof window !== "undefined"
    ? window.localStorage.getItem(RESOURCE_CATALOG_VERSION_KEY)
    : RESOURCE_CATALOG_VERSION;

  if (!saved) {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(RESOURCE_CATALOG_VERSION_KEY, RESOURCE_CATALOG_VERSION);
    }
    return DEFAULT_RESOURCES;
  }

  if (catalogVersion === RESOURCE_CATALOG_VERSION) return saved;

  const merged: ResourceLink[] = DEFAULT_RESOURCES.map((item) => {
    const previous = saved.find((entry) => entry.id === item.id);
    if (!previous) return item;
    const old = PREVIOUS_RESOURCES.find((entry) => entry.id === item.id);
    const untouched = !old
      || (previous.name === old.name
        && previous.url === old.url
        && previous.category === old.category
        && (previous.note ?? "") === (old.note ?? ""));
    return untouched ? item : previous;
  });

  const custom = saved.filter((entry) => !DEFAULT_RESOURCES.some((item) => item.id === entry.id));
  if (typeof window !== "undefined") {
    window.localStorage.setItem(RESOURCE_CATALOG_VERSION_KEY, RESOURCE_CATALOG_VERSION);
  }
  return [...merged, ...custom];
}

function write(data: AppData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(data));
    window.dispatchEvent(new CustomEvent("rekaluna:storage", { detail: data }));
  } catch (e) {
    console.warn("Rekaluna storage unavailable", e);
  }
}

let memoryCache: AppData | null = null;

export const storage = {
  getAll(): AppData {
    if (!memoryCache) memoryCache = read();
    return memoryCache;
  },
  setAll(next: AppData) {
    memoryCache = next;
    write(next);
  },
  update(fn: (data: AppData) => AppData) {
    const next = fn(this.getAll());
    this.setAll(next);
    return next;
  },
  reset() {
    memoryCache = structuredClone(DEFAULT_DATA);
    write(memoryCache);
    return memoryCache;
  },
  export(): string {
    return JSON.stringify(this.getAll(), null, 2);
  },
  import(text: string): boolean {
    try {
      const parsed = JSON.parse(text) as AppData;
      if (typeof parsed !== "object") return false;
      this.setAll({
        settings: {
          ...DEFAULT_SETTINGS, ...parsed.settings,
          print: {
            ...DEFAULT_SETTINGS.print,
            ...(parsed.settings?.print ?? {}),
            paper: normalizePaperSize(parsed.settings?.print?.paper),
          },
          photoSheet: {
            ...DEFAULT_SETTINGS.photoSheet,
            ...(parsed.settings?.photoSheet ?? {}),
            paper: normalizePaperSize(parsed.settings?.photoSheet?.paper),
          },
        },
        services: Array.isArray(parsed.services) ? parsed.services : DEFAULT_SERVICES,
        favorites: Array.isArray(parsed.favorites) ? parsed.favorites : DEFAULT_FAVORITES,
        recents: Array.isArray(parsed.recents) ? parsed.recents : [],
        resources: Array.isArray(parsed.resources) ? parsed.resources : DEFAULT_RESOURCES,
      });
      return true;
    } catch {
      return false;
    }
  },
  addRecent(item: Omit<RecentItem, "id" | "createdAt">) {
    const all = this.getAll();
    const entry: RecentItem = {
      ...item,
      id: uid(),
      createdAt: Date.now(),
    };
    // de-dupe same label within last 20
    const next = [entry, ...all.recents.filter((r) => r.label !== item.label)].slice(0, 20);
    this.setAll({ ...all, recents: next });
  },
};

// Utility: ID
export function uid(): string {
  if (typeof crypto !== "undefined" && "randomUUID" in crypto) return crypto.randomUUID();
  return Math.random().toString(36).slice(2, 10);
}

// Currency formatter (Indonesian Rupiah)
const rupiah = new Intl.NumberFormat("id-ID", {
  style: "currency",
  currency: "IDR",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

const numericID = new Intl.NumberFormat("id-ID", {
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});

export const format = {
  rupiah(n: number): string {
    if (!Number.isFinite(n)) return rupiah.format(0);
    return rupiah.format(Math.round(n));
  },
  number(n: number): string {
    if (!Number.isFinite(n)) return "0";
    return numericID.format(Math.round(n));
  },
  // Parse formatted string to number (accepts '10.000' or 'Rp10.000')
  parse(input: string): number {
    if (input == null) return 0;
    const cleaned = String(input).replace(/[^0-9,-]/g, "").replace(/,/g, ".");
    const n = Number(cleaned);
    return Number.isFinite(n) ? n : 0;
  },
};
