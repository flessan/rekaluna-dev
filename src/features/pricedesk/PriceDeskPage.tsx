import { useEffect, useMemo, useRef, useState } from "react";
import { Icon } from "../../lib/icons";
import { format, storage, uid, type TransactionItem, type Service } from "../../lib/storage";
import { useStorage } from "../../lib/storage-hooks";
import { useToast } from "../../lib/toast";
import { useI18n } from "../../lib/i18n";
import { animateControlPress, useOverlayMotion, usePageMotion, useValueFeedback } from "../../lib/motion";
import { useDialogAccessibility } from "../../lib/dialog-accessibility";
import { Modal, BottomSheet } from "../../components/Modal";
import { useMediaQuery } from "../../lib/useMediaQuery";

export default function PriceDeskPage() {
  const { data, update } = useStorage();
  const toast = useToast();
  const { t } = useI18n();
  const [items, setItems] = useState<TransactionItem[]>([]);
  const [cashGiven, setCashGiven] = useState<number>(0);
  const [fastMoneyMode, setFastMoneyMode] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const [customPrice, setCustomPrice] = useState<string>("");
  const [customName, setCustomName] = useState<string>("");
  const [editServices, setEditServices] = useState(false);
  const [editingService, setEditingService] = useState<Service | null>(null);
  const [calculatorExpression, setCalculatorExpression] = useState("");
  const [calculatorEvaluated, setCalculatorEvaluated] = useState(false);
  const [cashSheetOpen, setCashSheetOpen] = useState(false);
  const [calcSheetOpen, setCalcSheetOpen] = useState(false);
  const lastRemoved = useRef<{ items: TransactionItem[]; index: number } | null>(null);
  const totalRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const isWide = useMediaQuery("(min-width: 1024px)");
  usePageMotion(pageRef, "price-desk");

  const total = useMemo(() => items.reduce((s, it) => s + it.price * it.qty, 0), [items]);
  const change = cashGiven - total;
  useValueFeedback(totalRef, total);
  const calculatorResult = useMemo(() => {
    if (!calculatorExpression.trim()) return { value: null as number | null, error: false };
    try {
      return { value: evaluateCalculatorExpression(calculatorExpression), error: false };
    } catch {
      return { value: null as number | null, error: true };
    }
  }, [calculatorExpression]);

  const inputCalculator = (key: string) => {
    if (key === "C") {
      setCalculatorExpression("");
      setCalculatorEvaluated(false);
      return;
    }
    if (key === "⌫") {
      setCalculatorExpression((value) => value.slice(0, -1));
      setCalculatorEvaluated(false);
      return;
    }
    if (key === "=") {
      if (calculatorResult.value !== null) {
        setCalculatorExpression(String(calculatorResult.value));
        setCalculatorEvaluated(true);
      }
      return;
    }

    const operator = key === "×" ? "*" : key === "÷" ? "/" : key;
    setCalculatorExpression((current) => {
      let next = calculatorEvaluated && /^[0-9.]$/.test(operator)
        ? ""
        : calculatorEvaluated && !/^[0-9.]$/.test(operator) && calculatorResult.value !== null
          ? String(calculatorResult.value)
          : current;
      if (operator === ".") {
        const currentNumber = next.split(/[+\-*/]/).pop() ?? "";
        if (currentNumber.includes(".")) return next;
        if (!currentNumber) next += "0";
      }
      return next + operator;
    });
    setCalculatorEvaluated(false);
  };

  const addCalculatorResult = () => {
    if (calculatorResult.value === null || calculatorResult.value <= 0) return;
    addItem(t("calculatorResult"), Math.round(calculatorResult.value));
    setCalculatorExpression("");
    setCalculatorEvaluated(false);
  };

  useEffect(() => {
    storage.addRecent({ kind: "price", label: "Price Desk opened" });
  }, []);

  const addItem = (name: string, price: number, serviceId?: string) => {
    // merge same name+price that was just added
    setItems((list) => {
      const last = list[list.length - 1];
      if (last && last.name === name && last.price === price && !last.note) {
        return [...list.slice(0, -1), { ...last, qty: last.qty + 1 }];
      }
      return [
        ...list,
        { id: uid(), name, price, qty: 1, serviceId, createdAt: Date.now() },
      ];
    });
  };

  const quickAdd = (amount: number) => {
    if (fastMoneyMode) {
      setCashGiven((c) => c + amount);
    } else {
      addItem(t("cashItem"), amount);
    }
  };

  const updateQty = (id: string, delta: number) => {
    setItems((list) =>
      list
        .map((it) => (it.id === id ? { ...it, qty: Math.max(1, it.qty + delta) } : it))
        .filter((it) => it.qty > 0)
    );
  };

  const setItemQty = (id: string, qty: number) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, qty: Math.max(1, Math.floor(qty) || 1) } : it)));
  };

  const setItemPrice = (id: string, price: number) => {
    setItems((list) => list.map((it) => (it.id === id ? { ...it, price: Math.max(0, Math.round(price)) } : it)));
  };

  const removeItem = (id: string) => {
    const idx = items.findIndex((i) => i.id === id);
    if (idx < 0) return;
    lastRemoved.current = { items: [...items], index: idx };
    setItems((list) => list.filter((it) => it.id !== id));
    toast.push(t("itemRemoved"));
  };

  const duplicateItem = (id: string) => {
    setItems((list) => {
      const it = list.find((i) => i.id === id);
      if (!it) return list;
      return [...list, { ...it, id: uid(), createdAt: Date.now() }];
    });
  };

  const undo = () => {
    if (lastRemoved.current) {
      setItems(lastRemoved.current.items);
      lastRemoved.current = null;
      toast.push(t("undone"));
    } else if (items.length) {
      lastRemoved.current = { items: [...items], index: items.length - 1 };
      setItems((list) => list.slice(0, -1));
    }
  };

  const clear = () => {
    if (items.length === 0) return;
    lastRemoved.current = { items: [...items], index: 0 };
    setItems([]);
    setCashGiven(0);
    toast.push(t("transactionCleared"));
  };

  const addCustom = () => {
    const price = format.parse(customPrice);
    if (!customName.trim() || price <= 0) {
      toast.push(t("enterNamePrice"), "error");
      return;
    }
    addItem(customName.trim(), price);
    setCustomName("");
    setCustomPrice("");
    setCustomOpen(false);
  };

  const saveService = (svc: Service) => {
    update((d) => {
      const exists = d.services.find((s) => s.id === svc.id);
      return {
        ...d,
        services: exists ? d.services.map((s) => (s.id === svc.id ? svc : s)) : [...d.services, svc],
      };
    });
    setEditingService(null);
  };

  const deleteService = (id: string) => {
    update((d) => ({ ...d, services: d.services.filter((s) => s.id !== id) }));
    setEditingService(null);
  };

  const copyTotal = () => {
    navigator.clipboard?.writeText(`${format.rupiah(total)}`).then(() => toast.push(t("totalCopied")));
  };

  const cashPanel = (
    <div className="space-y-3">
      <div>
        <div className="label mb-1.5">{t("amountReceived")}</div>
        <div className="flex items-center gap-2">
          <span className="text-sm text-muted">Rp</span>
          <input
            type="text"
            inputMode="numeric"
            className="input num font-bold text-lg"
            aria-label={t("amountReceived")}
            placeholder="0"
            value={cashGiven ? format.number(cashGiven) : ""}
            onChange={(e) => setCashGiven(format.parse(e.target.value))}
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-2">
        <button onClick={() => setCashGiven(total)} className="btn btn-secondary">{t("exact")}</button>
        <button onClick={() => setCashGiven(0)} className="btn btn-secondary text-muted">{t("reset")}</button>
      </div>
      <hr className="perf" />
      <div className="grid grid-cols-2 gap-3 text-sm">
        <div>
          <div className="text-[11px] uppercase text-muted">{t("expected")}</div>
          <div className="num font-semibold">{format.rupiah(total)}</div>
        </div>
        <div>
          <div className="text-[11px] uppercase text-muted">{t("received")}</div>
          <div className="num font-semibold">{format.rupiah(cashGiven)}</div>
        </div>
      </div>
      <div
        className="rounded-xl p-3 text-center"
        style={{
          background: cashGiven === 0
            ? "color-mix(in srgb, var(--ink) 4%, transparent)"
            : change >= 0
              ? "var(--ok-soft)"
              : "var(--danger-soft)",
          color: cashGiven === 0 ? "var(--muted)" : change >= 0 ? "var(--ok)" : "var(--danger)",
        }}
      >
        <div className="text-[11px] uppercase tracking-wide">
          {cashGiven === 0 || change >= 0 ? t("change") : t("short")}
        </div>
        <div className="num text-2xl font-bold">
          {cashGiven === 0 ? "-" : format.rupiah(Math.abs(change))}
        </div>
      </div>
      <p className="text-[11.5px] text-muted leading-relaxed">{t("cashModeTip")}</p>
    </div>
  );

  const calculator = (
    <section className="space-y-3" aria-label={t("calculator")}>
      <div className="flex items-center justify-between">
        <div className="font-semibold text-sm flex items-center gap-2">
          <Icon name="calculator" /> {t("calculator")}
        </div>
        <span className="chip">+ − × ÷</span>
      </div>
      <div className="rounded-xl p-3 space-y-1" style={{ background: "var(--surface-2)" }}>
        <input
          type="text"
          inputMode="decimal"
          aria-label={t("calculatorExpression")}
          autoComplete="off"
          spellCheck={false}
          value={calculatorExpression}
          onChange={(event) => {
            setCalculatorExpression(event.target.value.replace(/[^0-9()+\-*/.,×÷\s]/g, "").replace(/,/g, "."));
            setCalculatorEvaluated(false);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              inputCalculator("=");
            } else if (event.key === "Escape") {
              setCalculatorExpression("");
              setCalculatorEvaluated(false);
            }
          }}
          placeholder="0"
          className="w-full bg-transparent text-right text-sm num outline-none min-h-7"
        />
        <div className="text-right min-h-9 flex items-end justify-end">
          {calculatorResult.value !== null ? (
            <output className="num text-2xl font-bold tracking-tight" aria-live="polite">
              {formatCalculatorNumber(calculatorResult.value)}
            </output>
          ) : calculatorResult.error ? (
            <span className="text-xs" style={{ color: "var(--danger)" }}>{t("calculatorInvalid")}</span>
          ) : (
            <span className="text-xs text-muted">{t("calculatorHint")}</span>
          )}
        </div>
      </div>
      <div className="grid grid-cols-4 gap-1.5">
        {[
          "C", "⌫", "(", ")",
          "7", "8", "9", "÷",
          "4", "5", "6", "×",
          "1", "2", "3", "-",
          "0", ".", "+", "=",
        ].map((key) => (
          <button
            key={key}
            type="button"
            onPointerDown={(event) => animateControlPress(event.currentTarget)}
            onClick={() => inputCalculator(key)}
            className={
              "min-h-[44px] rounded-lg border py-2.5 text-sm font-semibold transition-colors active:scale-[.97] " +
              (key === "="
                ? "bg-[color:var(--brand)] text-white border-[color:var(--brand)]"
                : ["÷", "×", "-", "+", "(", ")"].includes(key)
                  ? "text-[color:var(--brand-text)] border-[color:var(--line)] hover:bg-[color:var(--surface-3)]"
                  : key === "C"
                    ? "text-[color:var(--danger)] border-[color:var(--line)] hover:bg-[color:var(--surface-3)]"
                    : "border-[color:var(--line)] hover:bg-[color:var(--surface-3)]")
            }
          >
            {key}
          </button>
        ))}
      </div>
      <button
        type="button"
        className="btn btn-secondary w-full"
        onClick={addCalculatorResult}
        disabled={calculatorResult.value === null || calculatorResult.value <= 0}
      >
        <Icon name="plus" /> {t("calculatorUseResult")}
      </button>
      <p className="text-[11.5px] text-muted leading-relaxed">{t("calculatorRoundingHint")}</p>
    </section>
  );

  return (
    <div ref={pageRef} className="max-w-6xl mx-auto pb-24 lg:pb-0">
      <div className="flex items-end justify-between mb-5 gap-3 flex-wrap">
        <div className="min-w-0">
          <h1 className="text-[24px] md:text-3xl font-bold tracking-tight">{t("priceDesk")}</h1>
          <p className="text-sm text-muted mt-1.5">{t("priceDeskHint")}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setFastMoneyMode((v) => !v)}
            aria-pressed={fastMoneyMode}
            className={
              "btn " +
              (fastMoneyMode ? "btn-primary" : "btn-secondary")
            }
            title={t("cashModeTip")}
          >
            <Icon name="cash" /> {fastMoneyMode ? t("cashModeOn") : t("cashMode")}
          </button>
          <button onClick={() => setEditServices((v) => !v)} className="btn btn-secondary">
            <Icon name={editServices ? "check" : "edit"} /> {editServices ? t("done") : t("editServices")}
          </button>
        </div>
      </div>

      <div className="grid lg:grid-cols-[340px_minmax(0,1fr)_330px] gap-4 items-start">
        {/* Money + services --------------------------------------------- */}
        <section className="card p-4 space-y-5 lg:sticky lg:top-20 order-1 motion-enter">
          <div>
            <div className="flex items-center justify-between mb-2.5">
              <div className="label">{t("quickMoney")}</div>
              {fastMoneyMode && <span className="chip chip-strong">{t("cashModeOn")}</span>}
            </div>
            <div className="grid grid-cols-3 gap-2">
              {data.settings.quickMoney.map((amt) => (
                <button
                  key={amt}
                  onPointerDown={(event) => animateControlPress(event.currentTarget)}
                  onClick={() => quickAdd(amt)}
                  className="money-btn num"
                >
                  {format.number(amt)}
                </button>
              ))}
            </div>
          </div>

          <div>
            <div className="label mb-2.5">{t("services")}</div>
            <div className="grid grid-cols-2 gap-2">
              {data.services.map((s) => (
                <div key={s.id} className="relative">
                  <button
                    onPointerDown={(event) => animateControlPress(event.currentTarget)}
                    onClick={() => {
                      if (editServices) {
                        setEditingService(s);
                        return;
                      }
                      addItem(s.name, s.price, s.id);
                    }}
                    className={
                      "w-full rounded-lg border text-left px-3 py-3 transition-colors " +
                      (editServices
                        ? "border-dashed cursor-pointer hover:bg-[color:var(--surface-3)]"
                        : "hover:border-[color:var(--brand-line)] hover:text-[color:var(--brand-text)]")
                    }
                    style={{ borderColor: "var(--line)", background: "var(--surface)" }}
                  >
                    <div className="font-semibold text-[13.5px] leading-snug line-clamp-2">{s.name}</div>
                    <div className="num text-sm mt-0.5" style={{ color: "var(--brand-text)" }}>{format.rupiah(s.price)}</div>
                  </button>
                </div>
              ))}
              {editServices ? (
                <button
                  onClick={() => setEditingService({ id: "svc-" + uid(), name: t("newService"), price: 1000 })}
                  className="w-full rounded-lg border border-dashed px-3 py-3 text-sm text-muted hover:text-[color:var(--brand-text)] hover:border-[color:var(--brand)] transition-colors"
                  style={{ borderColor: "var(--line)" }}
                >
                  <Icon name="plus" /> {t("addService")}
                </button>
              ) : (
                <button
                  onClick={() => setCustomOpen(true)}
                  className="w-full rounded-lg border border-dashed px-3 py-3 text-sm text-muted hover:text-[color:var(--brand-text)] hover:border-[color:var(--brand)] transition-colors"
                  style={{ borderColor: "var(--line)" }}
                >
                  <Icon name="plus" /> {t("custom")}
                </button>
              )}
            </div>
            {editServices && (
              <p className="text-[11.5px] text-muted mt-2.5 leading-relaxed">{t("editServicesHint")}</p>
            )}
          </div>
        </section>

        {/* Transaction ---------------------------------------------------- */}
        <section className="card order-2 motion-enter">
          <div className="px-4 py-3 flex items-center justify-between border-b" style={{ borderColor: "var(--line)" }}>
            <div className="font-semibold flex items-center gap-2">
              <Icon name="cash" /> {t("transaction")}
            </div>
            <div className="flex items-center gap-1">
              <button onClick={undo} className="icon-btn !w-9 !h-9" title={t("undoLast")} aria-label={t("undoLast")}>
                <Icon name="undo" />
              </button>
              <button onClick={clear} className="icon-btn !w-9 !h-9" title={t("clearAll")} aria-label={t("clearAll")}>
                <Icon name="trash" />
              </button>
            </div>
          </div>

          {items.length === 0 ? (
            <div className="py-14 px-6 text-center">
              <div className="w-14 h-14 mx-auto rounded-full flex items-center justify-center mb-3" style={{ background: "var(--brand-soft)", color: "var(--brand-text)" }}>
                <Icon name="calculator" size="lg" />
              </div>
              <div className="font-semibold">{t("readyToCalculate")}</div>
              <p className="text-sm text-muted mt-1 max-w-sm mx-auto leading-relaxed">
                {t("calculateHint")}
              </p>
            </div>
          ) : (
            <ul className="divide-y" style={{ borderColor: "var(--line)" }}>
              {items.map((it) => (
                <li key={it.id} className="px-4 py-3 flex items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-sm truncate">{it.name}</span>
                      <button
                        className="text-muted hover:text-[color:var(--brand-text)] text-xs transition-colors"
                        onClick={() => duplicateItem(it.id)}
                        title={t("duplicate")}
                        aria-label={t("duplicate")}
                      >
                        <Icon name="copy" size="sm" />
                      </button>
                    </div>
                    <div className="flex items-center gap-2 mt-1.5">
                      <div className="flex items-center border rounded-md text-xs" style={{ borderColor: "var(--line)" }}>
                        <button
                          className="w-8 h-8 flex items-center justify-center hover:bg-[color:var(--surface-3)]"
                          onClick={() => updateQty(it.id, -1)}
                          aria-label={`${t("itemQty")} -`}
                        >
                          <Icon name="minus" size="2xs" />
                        </button>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={t("itemQty")}
                          className="w-10 text-center bg-transparent outline-none num font-semibold text-xs"
                          value={it.qty}
                          onChange={(e) => setItemQty(it.id, Number(e.target.value.replace(/[^0-9]/g, "")))}
                        />
                        <button
                          className="w-8 h-8 flex items-center justify-center hover:bg-[color:var(--surface-3)]"
                          onClick={() => updateQty(it.id, 1)}
                          aria-label={`${t("itemQty")} +`}
                        >
                          <Icon name="plus" size="2xs" />
                        </button>
                      </div>
                      <span className="text-muted text-xs">×</span>
                      <div className="flex items-center gap-1">
                        <span className="text-muted text-xs">Rp</span>
                        <input
                          type="text"
                          inputMode="numeric"
                          aria-label={t("servicePrice")}
                          className="w-20 bg-transparent outline-none num text-xs font-medium"
                          value={format.number(it.price)}
                          onChange={(e) => setItemPrice(it.id, format.parse(e.target.value))}
                        />
                      </div>
                      <button
                        onClick={() => removeItem(it.id)}
                        className="ml-auto text-muted hover:text-[color:var(--danger)] text-xs"
                        title={t("remove")}
                        aria-label={t("remove")}
                      >
                        <Icon name="trash" />
                      </button>
                    </div>
                  </div>
                  <div className="text-right num font-bold text-base">{format.rupiah(it.price * it.qty)}</div>
                </li>
              ))}
            </ul>
          )}

          {/* Total bar */}
          <div
            className="px-4 py-4 border-t flex items-center justify-between gap-3"
            style={{ borderColor: "var(--line)", background: "var(--brand-soft)" }}
          >
            <div>
              <div className="text-[11px] uppercase tracking-wide text-muted">{t("total")}</div>
              <div ref={totalRef} className="num text-3xl md:text-4xl font-extrabold tracking-tight">
                {format.rupiah(total)}
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button onClick={copyTotal} className="icon-btn" title={t("copyTotal")} aria-label={t("copyTotal")}>
                <Icon name="copy" />
              </button>
            </div>
          </div>
        </section>

        {/* Cash + calculator ---------------------------------------------- */}
        <aside className="order-3 space-y-4 lg:sticky lg:top-20 motion-enter hidden lg:block">
          <div className="card p-4">
            <div className="label mb-3">{t("cashCheck")}</div>
            {cashPanel}
          </div>
          <div className="card p-4">{calculator}</div>
        </aside>
      </div>

      {/* Mobile summary bar --------------------------------------------- */}
      <div
        className="lg:hidden fixed inset-x-0 z-20 border-t px-4 py-2.5 flex items-center gap-3"
        style={{
          borderColor: "var(--line)",
          background: "color-mix(in srgb, var(--surface) 96%, transparent)",
          backdropFilter: "blur(10px)",
          bottom: "calc(4.25rem + env(safe-area-inset-bottom))",
        }}
      >
        <div className="min-w-0">
          <div className="text-[10.5px] uppercase tracking-wide text-muted">{t("total")}</div>
          <div className="num text-xl font-extrabold leading-tight">{format.rupiah(total)}</div>
        </div>
        <div className="ml-auto flex items-center gap-2 shrink-0">
          <button
            className="btn btn-secondary !px-3"
            onClick={() => setCalcSheetOpen(true)}
            aria-label={t("calculator")}
          >
            <Icon name="calculator" />
          </button>
          <button
            className="btn btn-secondary !px-3"
            onClick={() => setCashSheetOpen(true)}
          >
            <Icon name="cash" />
            <span className="hidden sm:inline">
              {cashGiven > 0 ? `${t("change")} ${format.rupiah(Math.abs(change))}` : t("openCashPanel")}
            </span>
            <span className="sm:hidden">{t("cash")}</span>
          </button>
        </div>
      </div>

      {customOpen && (
        <CustomEntry
          name={customName}
          price={customPrice}
          onName={setCustomName}
          onPrice={setCustomPrice}
          onCancel={() => setCustomOpen(false)}
          onAdd={addCustom}
        />
      )}

      {editingService && (
        <ServiceModal
          service={editingService}
          isNew={!data.services.some((s) => s.id === editingService.id)}
          onCancel={() => setEditingService(null)}
          onSave={saveService}
          onDelete={() => deleteService(editingService.id)}
        />
      )}

      {!isWide && (
        <BottomSheet open={cashSheetOpen} onClose={() => setCashSheetOpen(false)} title={t("cashPanelTitle")}>
          <div className="pb-2">{cashPanel}</div>
        </BottomSheet>
      )}

      {!isWide && (
        <BottomSheet open={calcSheetOpen} onClose={() => setCalcSheetOpen(false)} title={t("calculator")}>
          <div className="pb-2">{calculator}</div>
        </BottomSheet>
      )}
    </div>
  );
}

function formatCalculatorNumber(value: number): string {
  return new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 8,
    maximumSignificantDigits: 14,
  }).format(value);
}

function evaluateCalculatorExpression(expression: string): number {
  const source = expression.trim().replace(/[×]/g, "*").replace(/[÷]/g, "/").replace(/,/g, ".");
  if (!source.trim() || source.length > 120) throw new Error("Invalid expression");

  type Token =
    | { type: "number"; value: number }
    | { type: "operator"; value: "+" | "-" | "*" | "/" }
    | { type: "paren"; value: "(" | ")" };

  const tokens: Token[] = [];
  const pattern = /\s*(?:(\d+(?:\.\d*)?|\.\d+)|([()+\-*/]))/y;
  let offset = 0;

  while (offset < source.length) {
    pattern.lastIndex = offset;
    const match = pattern.exec(source);
    if (!match) throw new Error("Invalid token");
    offset = pattern.lastIndex;

    if (match[1] !== undefined) {
      const value = Number(match[1]);
      if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
        throw new Error("Number out of range");
      }
      tokens.push({ type: "number", value });
    } else {
      const symbol = match[2];
      if (symbol === "(" || symbol === ")") {
        tokens.push({ type: "paren", value: symbol });
      } else if (symbol === "+" || symbol === "-" || symbol === "*" || symbol === "/") {
        tokens.push({ type: "operator", value: symbol });
      } else {
        throw new Error("Invalid operator");
      }
    }
  }

  let cursor = 0;
  const clean = (value: number) => {
    if (!Number.isFinite(value) || Math.abs(value) > Number.MAX_SAFE_INTEGER) {
      throw new Error("Result out of range");
    }
    return Number(value.toPrecision(14));
  };

  const parsePrimary = (): number => {
    const token = tokens[cursor];
    if (!token) throw new Error("Expected a number");

    if (token.type === "operator" && (token.value === "+" || token.value === "-")) {
      cursor += 1;
      const value = parsePrimary();
      return token.value === "-" ? -value : value;
    }

    if (token.type === "paren" && token.value === "(") {
      cursor += 1;
      const value = parseExpression();
      const closing = tokens[cursor];
      if (!closing || closing.type !== "paren" || closing.value !== ")") {
        throw new Error("Missing closing parenthesis");
      }
      cursor += 1;
      return value;
    }

    if (token.type !== "number") throw new Error("Expected a number");
    cursor += 1;
    return token.value;
  };

  const parseTerm = (): number => {
    let value = parsePrimary();
    while (true) {
      const token = tokens[cursor];
      if (!token || token.type !== "operator" || (token.value !== "*" && token.value !== "/")) break;
      cursor += 1;
      const right = parsePrimary();
      if (token.value === "/" && right === 0) throw new Error("Division by zero");
      value = clean(token.value === "*" ? value * right : value / right);
    }
    return value;
  };

  const parseExpression = (): number => {
    let value = parseTerm();
    while (true) {
      const token = tokens[cursor];
      if (!token || token.type !== "operator" || (token.value !== "+" && token.value !== "-")) break;
      cursor += 1;
      const right = parseTerm();
      value = clean(token.value === "+" ? value + right : value - right);
    }
    return value;
  };

  const result = parseExpression();
  if (cursor !== tokens.length) throw new Error("Unexpected token");
  return clean(result);
}

function ServiceModal({
  service,
  isNew,
  onSave,
  onDelete,
  onCancel,
}: {
  service: Service;
  isNew: boolean;
  onSave: (s: Service) => void;
  onDelete: () => void;
  onCancel: () => void;
}) {
  const { t } = useI18n();
  const [name, setName] = useState(service.name);
  const [price, setPrice] = useState(String(service.price));
  return (
    <Modal
      open
      onClose={onCancel}
      title={isNew ? t("addService") : t("editService")}
      size="sm"
      footer={
        <>
          {!isNew && (
            <button className="btn btn-danger mr-auto" onClick={onDelete}>
              <Icon name="trash" /> {t("delete")}
            </button>
          )}
          <button className="btn btn-secondary" onClick={onCancel}>{t("cancel")}</button>
          <button
            className="btn btn-primary"
            onClick={() => onSave({ ...service, name: name.trim() || service.name, price: Number(price) || service.price })}
          >
            <Icon name="save" /> {t("save")}
          </button>
        </>
      }
    >
      <div className="space-y-3">
        <div>
          <div className="label mb-1">{t("serviceName")}</div>
          <input className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder={t("serviceName")} autoFocus />
        </div>
        <div>
          <div className="label mb-1">{t("servicePrice")} (Rp)</div>
          <input
            className="input num"
            value={price}
            inputMode="numeric"
            onChange={(e) => setPrice(e.target.value.replace(/[^0-9]/g, ""))}
            placeholder="0"
          />
        </div>
      </div>
    </Modal>
  );
}

function CustomEntry({
  name,
  price,
  onName,
  onPrice,
  onCancel,
  onAdd,
}: {
  name: string;
  price: string;
  onName: (s: string) => void;
  onPrice: (s: string) => void;
  onCancel: () => void;
  onAdd: () => void;
}) {
  const { t } = useI18n();
  const overlayRef = useRef<HTMLDivElement>(null);
  useOverlayMotion(overlayRef, true);
  useDialogAccessibility(overlayRef, true, onCancel);
  return (
    <div ref={overlayRef} className="fixed inset-0 z-50 backdrop flex items-end md:items-center justify-center no-print p-0 md:p-4" onClick={onCancel}>
      <div
        className="card motion-panel w-full max-w-sm sheet md:!rounded-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={t("addCustomItem")}
        tabIndex={-1}
      >
        <div className="px-5 py-3.5 flex items-center justify-between border-b" style={{ borderColor: "var(--line)" }}>
          <h3 className="font-semibold">{t("addCustomItem")}</h3>
          <button className="icon-btn" onClick={onCancel} aria-label={t("close")}><Icon name="xmark" /></button>
        </div>
        <div className="p-5 space-y-3">
          <div>
            <div className="label mb-1">{t("name")}</div>
            <input autoFocus className="input" value={name} onChange={(e) => onName(e.target.value)} placeholder="e.g. Jilid, Design" />
          </div>
          <div>
            <div className="label mb-1">{t("priceRp")}</div>
            <input
              className="input num font-semibold"
              inputMode="numeric"
              value={price}
              onChange={(e) => onPrice(e.target.value.replace(/[^0-9]/g, ""))}
              placeholder="0"
              onKeyDown={(e) => e.key === "Enter" && onAdd()}
            />
          </div>
        </div>
        <div className="px-5 py-3 border-t flex items-center justify-end gap-2" style={{ borderColor: "var(--line)" }}>
          <button className="btn btn-secondary" onClick={onCancel}>{t("cancel")}</button>
          <button className="btn btn-primary" onClick={onAdd}><Icon name="plus" /> {t("addItem")}</button>
        </div>
      </div>
    </div>
  );
}
