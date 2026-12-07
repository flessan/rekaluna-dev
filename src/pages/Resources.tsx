import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Icon } from "../lib/icons";
import { useStorage } from "../lib/storage-hooks";
import { storage, uid, type ResourceCategory, type ResourceLink } from "../lib/storage";
import { useToast } from "../lib/toast";
import { Modal } from "../components/Modal";
import { useI18n, type MessageKey } from "../lib/i18n";
import { usePageMotion } from "../lib/motion";

const LINUX_SCRIPT_URL = "/install/linux/epson-l3210.sh";
const LINUX_SCRIPT_PUBLIC_URL = "https://rekaluna.pages.dev/install/linux/epson-l3210.sh";
const LINUX_PIPE_COMMAND = `curl -fsSL ${LINUX_SCRIPT_PUBLIC_URL} | bash`;
const LINUX_LOCAL_COMMAND = `curl -fL ${LINUX_SCRIPT_PUBLIC_URL} -o install-epson-l3210.sh
chmod +x install-epson-l3210.sh
./install-epson-l3210.sh`;

const CATEGORIES: ResourceCategory[] = ["Driver", "Printing", "PDF", "Image", "Utility"];

const BUILT_IN = [
  { to: "/print?tool=photo-sheet", title: "builtinPhotoSheetTitle", desc: "builtinPhotoSheetDescription", icon: "image" },
  { to: "/print", title: "builtinQuickPrintTitle", desc: "builtinQuickPrintDescription", icon: "print" },
  { to: "/price", title: "builtinPriceTitle", desc: "builtinPriceDescription", icon: "calculator" },
] as const;

export default function ResourcesPage() {
  const { data, update } = useStorage();
  const navigate = useNavigate();
  const toast = useToast();
  const { t } = useI18n();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<"All" | ResourceCategory>("All");
  const [brand, setBrand] = useState<string>("All");
  const [editing, setEditing] = useState<ResourceLink | null>(null);
  const [addOpen, setAddOpen] = useState(false);
  const contentRef = useRef<HTMLDivElement>(null);
  usePageMotion(contentRef, "resources");

  const brands = useMemo(() => {
    const set = new Set(data.resources.filter((r) => r.category === "Driver" && r.brand).map((r) => r.brand as string));
    return Array.from(set);
  }, [data.resources]);

  const filtered = useMemo(() => {
    const query = q.trim().toLowerCase();
    return data.resources.filter((r) => {
      if (cat === "Driver" && brand !== "All" && r.brand !== brand) return false;
      if (cat !== "All" && r.category !== cat) return false;
      if (!query) return true;
      return r.name.toLowerCase().includes(query)
        || r.url.toLowerCase().includes(query)
        || (r.note ?? "").toLowerCase().includes(query)
        || (r.brand ?? "").toLowerCase().includes(query);
    });
  }, [data.resources, q, cat, brand]);
  const browsing = !q.trim() && cat === "All";

  const isFav = (id: string) => data.favorites.some((f) => f.id === `res-${id}`);
  const toggleFav = (r: ResourceLink) => {
    const fid = `res-${r.id}`;
    update((d) => {
      const exists = d.favorites.find((f) => f.id === fid);
      return {
        ...d,
        favorites: exists
          ? d.favorites.filter((f) => f.id !== fid)
          : [
              ...d.favorites,
              { id: fid, kind: "resource", label: r.name, icon: iconFor(r.category), target: r.url },
            ],
      };
    });
    toast.push(isFav(r.id) ? t("removedFavorite") : t("addedFavorite"));
  };

  const openResource = (r: ResourceLink) => {
    window.open(r.url, "_blank", "noopener,noreferrer");
    storage.addRecent({ kind: "resource", label: r.name, meta: r.category });
  };

  // Allow the app shell to open the add-resource dialog
  useEffect(() => {
    const open = () => setAddOpen(true);
    window.addEventListener("rekaluna:add-resource", open);
    return () => window.removeEventListener("rekaluna:add-resource", open);
  }, []);

  const groups = CATEGORIES
    .map((category) => ({ category, items: filtered.filter((item) => item.category === category) }))
    .filter((group) => group.items.length > 0);

  return (
    <div ref={contentRef} className="max-w-6xl mx-auto space-y-6">
      <div className="flex items-end justify-between gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-[24px] md:text-3xl font-bold tracking-tight">{t("resourceCenter")}</h1>
          <p className="text-sm text-muted mt-1.5">{t("resourceDescription")}</p>
        </div>
        <button className="btn btn-primary" onClick={() => setAddOpen(true)}>
          <Icon name="plus" /> {t("addResource")}
        </button>
      </div>

      {/* Search + filters ------------------------------------------------ */}
      <section className="card p-3 flex flex-wrap items-center gap-3">
        <div className="flex-1 min-w-[220px] flex items-center gap-2 border rounded-lg px-3" style={{ borderColor: "var(--line)" }}>
          <Icon name="search" className="text-muted" />
          <input
            className="flex-1 bg-transparent outline-none text-sm py-2.5 min-w-0"
            placeholder={t("searchResources")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            aria-label={t("searchResources")}
          />
          {q && (
            <button className="icon-btn !w-8 !h-8" onClick={() => setQ("")} aria-label={t("close")}>
              <Icon name="xmark" size="sm" />
            </button>
          )}
        </div>
        <div className="flex items-center gap-2 overflow-x-auto no-scrollbar">
          {(["All", ...CATEGORIES] as const).map((category) => (
            <button
              key={category}
              onClick={() => { setCat(category); if (category !== "Driver") setBrand("All"); }}
              aria-pressed={cat === category}
              className={
                "px-3 py-2 rounded-full text-[12.5px] whitespace-nowrap border transition-colors " +
                (cat === category
                  ? "bg-[color:var(--brand)] text-white border-[color:var(--brand)]"
                  : "text-muted hover:bg-[color:var(--surface-3)]")
              }
              style={{ borderColor: cat === category ? "var(--brand)" : "var(--line)" }}
            >
              {category === "All" ? t("all") : t(categoryLabelKey(category))}
            </button>
          ))}
        </div>
      </section>

      {/* Built-in tools --------------------------------------------------- */}
      {browsing && (
        <section className="motion-enter">
          <div className="flex items-end justify-between gap-3 mb-3">
            <div>
              <h2 className="label">{t("builtInTools")}</h2>
              <p className="text-[12.5px] text-muted mt-1">{t("builtInToolsHint")}</p>
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            {BUILT_IN.map((tool) => (
              <button
                key={tool.to}
                onClick={() => navigate(tool.to)}
                className="card p-4 text-left flex items-start gap-3 hover:border-[color:var(--brand-line)] transition-colors"
              >
                <span
                  className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0 text-white"
                  style={{ background: "var(--brand)" }}
                >
                  <Icon name={tool.icon} />
                </span>
                <span className="min-w-0">
                  <span className="flex items-center gap-1.5">
                    <span className="font-semibold text-sm">{t(tool.title)}</span>
                    <span className="chip chip-strong">{t("builtInBadge")}</span>
                  </span>
                  <span className="block text-[12px] text-muted mt-1 leading-relaxed">{t(tool.desc)}</span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Driver finder ---------------------------------------------------- */}
      {browsing && (
        <section className="motion-enter">
          <div className="mb-3">
            <h2 className="label">{t("findDriver")}</h2>
            <p className="text-[12.5px] text-muted mt-1">{t("findDriverHint")}</p>
          </div>
          <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-1">
            {["All", ...brands].map((option) => (
              <button
                key={option}
                onClick={() => { setBrand(option); setCat("Driver"); }}
                className={
                  "px-3.5 py-2 rounded-lg text-[12.5px] whitespace-nowrap border transition-colors " +
                  (String(cat) === "Driver" && brand === option
                    ? "bg-[color:var(--brand-soft)] text-[color:var(--brand-text)] border-[color:var(--brand-line)]"
                    : "text-muted hover:bg-[color:var(--surface-3)]")
                }
                style={{ borderColor: "var(--line)" }}
              >
                {option === "All" ? t("brandAll") : option}
              </button>
            ))}
          </div>
        </section>
      )}

      {/* Printing setup (Linux) ------------------------------------------- */}
      {browsing && cat === "All" && (
        <LinuxPrintBanner
          onCopy={async (command) => {
            try {
              await navigator.clipboard.writeText(command);
              toast.push(t("linuxCommandCopied"));
            } catch {
              toast.push(t("linuxCopyFailed"));
            }
          }}
        />
      )}

      {/* Results ---------------------------------------------------------- */}
      {filtered.length === 0 ? (
        <div className="card p-10 text-center">
          <div
            className="w-12 h-12 mx-auto rounded-full flex items-center justify-center mb-2"
            style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
          >
            <Icon name="folder" />
          </div>
          <p className="text-sm text-muted">{t("noResources")}</p>
        </div>
      ) : browsing ? (
        <div className="space-y-7">
          {groups.map((group) => (
            <section key={group.category}>
              <div className="flex items-end justify-between gap-3 mb-3">
                <h2 className="label">{t(categoryLabelKey(group.category))}</h2>
                {group.category === "Printing" && (
                  <span className="text-[11.5px] text-muted">{t("printingSetupHint")}</span>
                )}
              </div>
              <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
                {group.items.map((resource) => (
                  <ResourceCard
                    key={resource.id}
                    resource={resource}
                    favourite={isFav(resource.id)}
                    onToggleFavourite={() => toggleFav(resource)}
                    onOpen={() => openResource(resource)}
                    onEdit={() => setEditing(resource)}
                  />
                ))}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-3">
          {filtered.map((resource) => (
            <ResourceCard
              key={resource.id}
              resource={resource}
              favourite={isFav(resource.id)}
              onToggleFavourite={() => toggleFav(resource)}
              onOpen={() => openResource(resource)}
              onEdit={() => setEditing(resource)}
            />
          ))}
        </div>
      )}

      <ResourceModal
        open={addOpen || !!editing}
        onClose={() => {
          setAddOpen(false);
          setEditing(null);
        }}
        initial={editing}
        onSave={(r) => {
          if (editing) {
            update((d) => ({ ...d, resources: d.resources.map((x) => (x.id === r.id ? r : x)) }));
            toast.push(t("resourceUpdated"));
          } else {
            update((d) => ({ ...d, resources: [r, ...d.resources] }));
            toast.push(t("resourceAdded"));
          }
          setAddOpen(false);
          setEditing(null);
        }}
        onDelete={
          editing
            ? (id) => {
                update((d) => ({ ...d, resources: d.resources.filter((x) => x.id !== id) }));
                toast.push(t("resourceDeleted"));
                setEditing(null);
              }
            : undefined
        }
      />
    </div>
  );
}

function ResourceCard({
  resource,
  favourite,
  onToggleFavourite,
  onOpen,
  onEdit,
}: {
  resource: ResourceLink;
  favourite: boolean;
  onToggleFavourite: () => void;
  onOpen: () => void;
  onEdit: () => void;
}) {
  const { t } = useI18n();
  return (
    <article className="card p-4 flex flex-col gap-3 hover:shadow-soft transition-shadow">
      <div className="flex items-start gap-3">
        <span
          className="w-10 h-10 rounded-lg flex items-center justify-center shrink-0"
          style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
        >
          <Icon name={iconFor(resource.category)} />
        </span>
        <div className="flex-1 min-w-0">
          <h3 className="font-semibold leading-snug text-[14px]">{resource.name}</h3>
          <div className="text-[11px] text-muted mt-1 truncate">{resourceDomain(resource.url)}</div>
        </div>
        <button
          onClick={onToggleFavourite}
          className={"icon-btn !w-9 !h-9 shrink-0 " + (favourite ? "text-[color:var(--brand-text)]" : "text-muted")}
          aria-label={favourite ? t("unfavorite") : t("favorite")}
          title={favourite ? t("unfavorite") : t("favorite")}
        >
          <Icon name="star" />
        </button>
      </div>
      <p className="text-[12.5px] text-muted leading-relaxed flex-1">
        {resource.note || t("resourceNoDescription")}
      </p>
      <div className="flex items-center gap-2 pt-3 border-t" style={{ borderColor: "var(--line)" }}>
        <span className="chip">{t(categoryLabelKey(resource.category))}</span>
        {resource.brand && <span className="chip">{resource.brand}</span>}
        <div className="flex-1" />
        <button onClick={onEdit} className="btn btn-ghost !py-1.5 !px-2 text-xs text-muted">
          <Icon name="edit" /> <span className="hidden sm:inline">{t("edit")}</span>
        </button>
        <button onClick={onOpen} className="btn btn-secondary !py-1.5 text-xs">
          <Icon name="up-right-from-square" /> {t("open")}
        </button>
      </div>
    </article>
  );
}

function LinuxPrintBanner({ onCopy }: { onCopy: (command: string) => void }) {
  const { t } = useI18n();
  const [open, setOpen] = useState(false);

  return (
    <section className="card overflow-hidden" aria-labelledby="linux-printing-title">
      <div className="p-4 flex flex-wrap items-center gap-3">
        <span
          className="w-10 h-10 rounded-lg flex items-center justify-center text-white shrink-0"
          style={{ background: "#252a30" }}
        >
          <Icon name="terminal" />
        </span>
        <div className="flex-1 min-w-[200px]">
          <div className="label mb-0.5">{t("linuxSupportEyebrow")}</div>
          <h2 id="linux-printing-title" className="font-semibold text-[15px]">{t("linuxSupportTitle")}</h2>
          <p className="text-[12.5px] text-muted mt-1 leading-relaxed">{t("linuxSupportBody")}</p>
        </div>
        <button className="btn btn-secondary" onClick={() => setOpen((value) => !value)} aria-expanded={open}>
          <Icon name="code" /> {t("viewScript")}
        </button>
      </div>
      {open && (
        <div className="border-t p-4 space-y-3" style={{ borderColor: "var(--line)" }}>
          <div className="grid lg:grid-cols-2 gap-3">
            <div className="rounded-lg border p-3 min-w-0" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="font-semibold text-sm">{t("linuxOneLineTitle")}</div>
                <button className="btn btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => onCopy(LINUX_PIPE_COMMAND)}>
                  <Icon name="copy" /> {t("copyCommand")}
                </button>
              </div>
              <pre className="text-[11.5px] leading-relaxed whitespace-pre-wrap break-all rounded-lg p-3 overflow-x-auto mono" style={{ background: "var(--surface)", color: "var(--ink)" }}>
                <code>{LINUX_PIPE_COMMAND}</code>
              </pre>
            </div>
            <div className="rounded-lg border p-3 min-w-0" style={{ borderColor: "var(--line)", background: "var(--surface-2)" }}>
              <div className="flex flex-wrap items-center justify-between gap-2 mb-2">
                <div className="font-semibold text-sm">{t("linuxLocalTitle")}</div>
                <button className="btn btn-secondary !py-1.5 !px-2.5 text-xs" onClick={() => onCopy(LINUX_LOCAL_COMMAND)}>
                  <Icon name="copy" /> {t("copyCommand")}
                </button>
              </div>
              <pre className="text-[11.5px] leading-relaxed whitespace-pre-wrap break-all rounded-lg p-3 overflow-x-auto mono" style={{ background: "var(--surface)", color: "var(--ink)" }}>
                <code>{LINUX_LOCAL_COMMAND}</code>
              </pre>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <a className="btn btn-primary" href={LINUX_SCRIPT_URL} target="_blank" rel="noreferrer">
              <Icon name="code" /> {t("viewScript")}
            </a>
            <p className="text-xs text-muted flex-1 min-w-[220px]">{t("linuxSafetyNote")}</p>
          </div>
          <p className="text-xs text-muted border-t pt-3" style={{ borderColor: "var(--line)" }}>
            {t("linuxModelFallback")}
          </p>
        </div>
      )}
    </section>
  );
}

function resourceDomain(url: string) {
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return url;
  }
}

function iconFor(category: string) {
  switch (category) {
    case "PDF":
      return "file-pdf";
    case "Image":
      return "image";
    case "Driver":
      return "download";
    case "Printing":
      return "print";
    default:
      return "link";
  }
}

function categoryLabelKey(category: ResourceCategory): MessageKey {
  switch (category) {
    case "PDF":
      return "pdfCategory";
    case "Image":
      return "imageCategory";
    case "Driver":
      return "driver";
    case "Printing":
      return "printing";
    default:
      return "utility";
  }
}

function ResourceModal({
  open,
  onClose,
  initial,
  onSave,
  onDelete,
}: {
  open: boolean;
  onClose: () => void;
  initial: ResourceLink | null;
  onSave: (r: ResourceLink) => void;
  onDelete?: (id: string) => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(initial?.name ?? "");
  const [url, setUrl] = useState(initial?.url ?? "");
  const [category, setCategory] = useState<ResourceCategory>(initial?.category ?? "Utility");
  const [note, setNote] = useState(initial?.note ?? "");

  // reset when initial/modal open changes
  useEffect(() => {
    setName(initial?.name ?? "");
    setUrl(initial?.url ?? "");
    setCategory(initial?.category ?? "Utility");
    setNote(initial?.note ?? "");
  }, [initial, open]);

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? t("editResource") : t("addResource")}
      footer={
        <>
          {initial && onDelete && (
            <button
              className="btn btn-danger mr-auto"
              onClick={() => onDelete(initial.id)}
            >
              <Icon name="trash" /> {t("delete")}
            </button>
          )}
          <button className="btn btn-secondary" onClick={onClose}>{t("cancelAction")}</button>
          <button
            className="btn btn-primary"
            onClick={() => {
              if (!name.trim() || !url.trim()) return;
              const normalized = /^https?:\/\//.test(url) ? url : "https://" + url;
              onSave({
                id: initial?.id ?? uid(),
                name: name.trim(),
                url: normalized,
                category,
                note: note.trim() || undefined,
                brand: initial?.brand,
              });
            }}
          >
            <Icon name="save" /> {t("save")}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <div className="label mb-1">{t("name")}</div>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("resourceNameExample")} autoFocus />
        </div>
        <div>
          <div className="label mb-1">{t("url")}</div>
          <input className="input" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://..." />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <div className="label mb-1">{t("categoryLabel")}</div>
            <select className="input" value={category} onChange={(e) => setCategory(e.target.value as ResourceCategory)}>
              {CATEGORIES.map((option) => (
                <option key={option} value={option}>{t(categoryLabelKey(option))}</option>
              ))}
            </select>
          </div>
          <div>
            <div className="label mb-1">{t("optionalNoteLabel")}</div>
            <input className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder={t("noteExample")} />
          </div>
        </div>
      </div>
    </Modal>
  );
}
