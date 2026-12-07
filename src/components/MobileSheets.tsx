import { useEffect, useMemo, useRef, useState } from "react";
import { BottomSheet } from "./Modal";
import { Icon } from "../lib/icons";
import { registry } from "../lib/commands";
import { useNavigate } from "react-router-dom";
import { storage } from "../lib/storage";
import { useI18n } from "../lib/i18n";

export function MobileSearch({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [q, setQ] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const nav = useNavigate();
  const { t } = useI18n();

  useEffect(() => {
    if (!open) return;
    const frame = window.requestAnimationFrame(() => inputRef.current?.focus());
    return () => window.cancelAnimationFrame(frame);
  }, [open]);

  const commands = useMemo(() => registry.search(q), [q]);

  return (
    <BottomSheet open={open} onClose={onClose} title={t("searchTools")}>
      <div className="flex items-center gap-2 border rounded-lg px-3 py-2 mb-3" style={{ borderColor: "var(--line)" }}>
        <Icon name="search" className="text-muted" />
        <input
          ref={inputRef}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder={t("searchTools")}
          aria-label={t("searchTools")}
          className="flex-1 bg-transparent outline-none text-sm min-w-0"
        />
        {q && (
          <button className="icon-btn !w-8 !h-8" onClick={() => setQ("")} aria-label={t("close")}>
            <Icon name="xmark" size="sm" />
          </button>
        )}
      </div>
      <div className="pb-6 space-y-1">
        {commands.length === 0 && (
          <div className="text-center text-sm text-muted py-6">{t("noMatches")}</div>
        )}
        {commands.map((c) => (
          <button
            key={c.id}
            onClick={() => {
              c.run({
                navigate: (p) => {
                  nav(p);
                  onClose();
                },
                openModal: () => {},
                openUrl: (u) => {
                  window.open(u, "_blank", "noopener,noreferrer");
                  storage.addRecent({ kind: "resource", label: c.label });
                },
              });
              onClose();
            }}
            className="w-full flex items-center gap-3 p-3 rounded-lg hover:bg-[color:var(--surface-3)] text-left"
          >
            <span
              className="w-9 h-9 rounded-lg flex items-center justify-center shrink-0"
              style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
            >
              <Icon name={c.icon} />
            </span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-medium truncate">{c.label}</span>
              {c.hint && <span className="block text-[11px] text-muted truncate">{c.hint} · {c.group}</span>}
            </span>
            <Icon name="chevron-right" className="text-muted shrink-0" />
          </button>
        ))}
      </div>
    </BottomSheet>
  );
}

export function MoreSheet({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
  onOpenModal?: (id: string) => void;
}) {
  const nav = useNavigate();
  const { t } = useI18n();
  const go = (p: string) => {
    nav(p);
    onClose();
  };
  return (
    <BottomSheet open={open} onClose={onClose} title={t("more")}>
      <div className="pb-6">
        <div className="grid grid-cols-4 gap-2 mb-4">
          <ActionTile icon="gear" label={t("settings")} onClick={() => go("/settings")} />
          <ActionTile icon="keyboard" label={t("shortcuts")} onClick={() => go("/settings#shortcuts")} />
          <ActionTile icon="heart" label={t("support")} onClick={() => go("/support")} />
          <ActionTile icon="circle-info" label={t("about")} onClick={() => go("/about")} />
        </div>
        <div className="label mb-2 px-1">{t("navigate")}</div>
        <div className="card overflow-hidden">
          <RowItem icon="house" label={t("workspace")} onClick={() => go("/")} />
          <RowItem icon="print" label={t("quickPrint")} onClick={() => go("/print")} />
          <RowItem icon="calculator" label={t("priceDesk")} onClick={() => go("/price")} />
          <RowItem icon="folder" label={t("resourceCenter")} onClick={() => go("/resources")} />
          <RowItem icon="gear" label={t("settings")} onClick={() => go("/settings")} last />
        </div>
      </div>
    </BottomSheet>
  );
}

function ActionTile({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex flex-col items-center gap-1.5 p-3 rounded-lg hover:bg-[color:var(--surface-3)]">
      <span
        className="w-11 h-11 rounded-lg flex items-center justify-center"
        style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}
      >
        <Icon name={icon} />
      </span>
      <span className="text-[11px] text-center leading-tight">{label}</span>
    </button>
  );
}

function RowItem({ icon, label, onClick, last }: { icon: string; label: string; onClick: () => void; last?: boolean }) {
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 px-4 py-3.5 text-sm text-left hover:bg-[color:var(--surface-3)] ${last ? "" : "border-b"}`}
      style={{ borderColor: "var(--line)" }}
    >
      <Icon name={icon} className="text-muted" />
      <span className="flex-1 font-medium">{label}</span>
      <Icon name="chevron-right" className="text-muted" />
    </button>
  );
}
