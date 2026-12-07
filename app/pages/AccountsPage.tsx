"use client";
import { t as tr } from "../lib/i18n";
import { Fragment, useState } from "react";
import { useApp } from "../context/AppContext";
import { useSettings } from "../hooks/useSettings";
import { Account } from "../lib/types";
import {
  accountPctSum, accountReturns, dailyAccountReturns, leadingBlanks,
  returnsByPeriod, weekdayHeaders,
} from "../lib/analytics";
import { Wallet, Plus, Check, Trash2, ChevronDown, ChevronLeft, ChevronRight, Pencil } from "lucide-react";

// Supported trading platforms. Add more here as needed —
// the list drives the create-account dropdown and nothing else.
const PLATFORMS = ["MetaTrader"];

const inputStyle: React.CSSProperties = {
  width: "100%", padding: "10px 12px", borderRadius: "8px",
  border: "1px solid var(--border)", background: "var(--bg-secondary)",
  color: "var(--text-primary)", fontSize: "13px", fontFamily: "'DM Sans', sans-serif",
  boxSizing: "border-box", outline: "none",
};

const selectStyle: React.CSSProperties = {
  ...inputStyle,
  appearance: "none", WebkitAppearance: "none",
  cursor: "pointer", paddingRight: "36px",
};

const stepButton: React.CSSProperties = {
  display: "flex", alignItems: "center", justifyContent: "center",
  padding: "5px", borderRadius: "6px", border: "1px solid var(--border)",
  background: "transparent", color: "var(--text-secondary)", cursor: "pointer",
};

function SelectWrapper({ children }: { children: React.ReactNode }) {
  return (
    <div style={{ position: "relative" }}>
      {children}
      <ChevronDown
        size={14} color="var(--text-secondary)"
        style={{ position: "absolute", right: "12px", top: "50%", transform: "translateY(-50%)", pointerEvents: "none" }}
      />
    </div>
  );
}

export default function AccountsPage() {
  const { accounts, activeAccount, setActiveAccount, addAccount, updateAccount, allTrades } = useApp();
  const { settings } = useSettings();
  const [showForm, setShowForm]           = useState(accounts.length === 0);
  const [name, setName]                   = useState("");
  const [platform, setPlatform]           = useState(PLATFORMS[0]);
  const [initialBalance, setInitialBalance] = useState("");
  const [currency, setCurrency]           = useState("USD");
  const [saving, setSaving]               = useState(false);
  const [error, setError]                 = useState("");
  const [editingBalance, setEditingBalance] = useState<string | null>(null);
  const [balanceDraft, setBalanceDraft]   = useState("");
  const [editingName, setEditingName]     = useState<string | null>(null);
  const [nameDraft, setNameDraft]         = useState("");
  const [returnView, setReturnView]       = useState<"month" | "year">("month");
  const [returnYear, setReturnYear]       = useState(new Date().getFullYear());
  const [returnMonth, setReturnMonth]     = useState(new Date().getMonth());

  // Live equity is the starting balance plus every closed trade on this
  // account. It is the figure a trader actually checks, so it leads the card
  // instead of sitting behind a page switch.
  const statsFor = (id: string) => {
    const own = allTrades.filter((t) => t.accountId === id);
    const pnl = own.reduce((sum, t) => sum + (Number.isFinite(t.pnl) ? t.pnl : 0), 0);
    const account = accounts.find((a) => a.id === id);
    const start = account?.initialBalance ?? 0;
    return { count: own.length, pnl, equity: start + pnl, pct: start > 0 ? (pnl / start) * 100 : null };
  };

  const fmtAmount = (currency: string, value: number, signed = false) =>
    `${signed && value > 0 ? "+" : value < 0 ? "-" : ""}${currency} ${Math.abs(value).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

  // Returns read as percentages of each account's starting balance, like the
  // Calendar tab. The calendar shows one combined figure: every account's
  // percentage is added (a $2k and a $20k account then weigh the same), and
  // those accounts are never merged into one balance.
  const accountIds      = accounts.map((a) => a.id);
  const returnTotals    = accountReturns(allTrades, accountIds);
  const returnPeriods   = returnsByPeriod(allTrades, accountIds, "month", returnYear);
  const returnDays      = dailyAccountReturns(allTrades, accounts, returnYear, returnMonth);
  const returnDayByDate = new Map(returnDays.map((d) => [d.date, d]));
  const totalPct        = accountPctSum(returnTotals, accounts);
  const totalTrades     = returnTotals.reduce((sum, row) => sum + row.trades, 0);
  const monthPeriod     = returnPeriods[returnMonth];
  const monthPct        = monthPeriod ? accountPctSum(monthPeriod.accounts, accounts) : null;
  const yearPeriods     = returnsByPeriod(allTrades, accountIds, "year", returnYear);
  const yearPeriod      = yearPeriods.find((p) => p.year === returnYear) ?? null;
  const yearPct         = yearPeriod ? accountPctSum(yearPeriod.accounts, accounts) : null;
  const returnLocale    = settings.language === "hu" ? "hu-HU" : "en-US";
  const monthName       = (month: number) =>
    new Date(returnYear, month, 1).toLocaleDateString(returnLocale, { month: "long" });
  const weekdays        = weekdayHeaders(settings.weekStart);
  const firstBlank      = leadingBlanks(new Date(returnYear, returnMonth, 1), settings.weekStart);
  const daysInMonth     = new Date(returnYear, returnMonth + 1, 0).getDate();
  const weekRows        = Math.ceil((firstBlank + daysInMonth) / 7);
  const today           = new Date();
  const fmtPct = (pct: number | null) =>
    pct === null ? "—" : `${pct >= 0 ? "+" : ""}${pct.toFixed(2)}%`;
  const pctColor = (pct: number | null) =>
    pct === null || pct === 0
      ? "var(--text-muted)"
      : pct > 0 ? "var(--profit)" : "var(--loss)";
  const stepReturnMonth = (dir: -1 | 1) => {
    const next = new Date(returnYear, returnMonth + dir, 1);
    setReturnYear(next.getFullYear());
    setReturnMonth(next.getMonth());
  };
  const returnDateKey = (day: number) =>
    `${returnYear}-${String(returnMonth + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;

  const handleSaveBalance = async (account: Account) => {
    const value = parseFloat(balanceDraft);
    if (isNaN(value) || value < 0) return;
    const updated: Account = { ...account, initialBalance: value };
    setEditingBalance(null);
    await fetch("/api/accounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: account.id, initialBalance: value }),
    });
    updateAccount(updated);
  };

  const handleSaveName = async (account: Account) => {
    const value = nameDraft.trim();
    setEditingName(null);
    if (!value || value === account.name) return;
    await fetch("/api/accounts", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: account.id, name: value }),
    });
    updateAccount({ ...account, name: value });
  };

  const handleCreate = async () => {
    if (!name.trim()) return setError("Account name is required");
    if (!initialBalance || isNaN(Number(initialBalance))) return setError("Valid initial balance is required");

    setSaving(true);
    setError("");

    const account: Account = {
      id: `acc-${Date.now()}`,
      name: name.trim(),
      platform,
      initialBalance: parseFloat(initialBalance),
      currency,
      createdAt: new Date().toISOString(),
    };

    try {
      const res = await fetch("/api/accounts", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(account),
      });
      if (!res.ok) throw new Error("Failed to create account");
      addAccount(account);
      setShowForm(false);
      setName("");
      setInitialBalance("");
    } catch {
      setError("Failed to save account. Please try again.");
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm(tr("Delete this account? This won't delete your trades."))) return;
    await fetch("/api/accounts", {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id }),
    });
    window.location.reload();
  };

  return (
    <div>
      {/* Header */}
      <div style={{ marginBottom: "32px", display: "flex", justifyContent: "space-between", alignItems: "flex-start" }}>
        <div>
          <h2 style={{ fontSize: "26px", fontWeight: "700", color: "var(--text-primary)", letterSpacing: "-0.5px" }}>
            {tr("Accounts")}</h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "14px", marginTop: "4px" }}>
            {tr("Manage your trading accounts and track equity per account")}</p>
        </div>
        {accounts.length > 0 && (
          <button
            onClick={() => setShowForm(!showForm)}
            style={{
              display: "flex", alignItems: "center", gap: "8px",
              padding: "10px 16px", borderRadius: "8px", border: "none",
              background: "var(--accent-green)", color: "#000", fontSize: "13px",
              fontWeight: "600", cursor: "pointer",
            }}
          >
            <Plus size={15} />
            {tr("New Account")}</button>
        )}
      </div>

      {/* Create Form */}
      {showForm && (
        <div style={{
          background: "var(--bg-card)", border: "1px solid var(--border)",
          borderRadius: "16px", padding: "24px", marginBottom: "24px",
        }}>
          <h3 style={{ fontSize: "15px", fontWeight: "700", color: "var(--text-primary)", marginBottom: "20px" }}>
            {tr(accounts.length === 0 ? "Create your first account" : "New Account")}
          </h3>

          {error && (
            <div style={{
              background: "rgba(255,77,106,0.1)", border: "1px solid var(--loss)",
              borderRadius: "8px", padding: "10px 14px", marginBottom: "16px",
              color: "var(--loss)", fontSize: "13px",
            }}>
              {error}
            </div>
          )}

          <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(300px, 1fr))", gap: "16px" }}>
            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: "600", display: "block", marginBottom: "6px" }}>
                {tr("Account Name")}</label>
              <input
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={tr("e.g. Main Trading Account")}
                style={inputStyle}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: "600", display: "block", marginBottom: "6px" }}>
                {tr("Platform")}</label>
              <SelectWrapper>
                <select value={platform} onChange={(e) => setPlatform(e.target.value)} style={selectStyle}>
                  {PLATFORMS.map((p) => <option key={p} value={p}>{p}</option>)}
                </select>
              </SelectWrapper>
            </div>

            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: "600", display: "block", marginBottom: "6px" }}>
                {tr("Initial Balance")}</label>
              <input
                value={initialBalance}
                onChange={(e) => setInitialBalance(e.target.value)}
                placeholder="e.g. 10000" type="number"
                style={inputStyle}
              />
            </div>

            <div>
              <label style={{ fontSize: "12px", color: "var(--text-secondary)", fontWeight: "600", display: "block", marginBottom: "6px" }}>
                {tr("Currency")}</label>
              <SelectWrapper>
                <select value={currency} onChange={(e) => setCurrency(e.target.value)} style={selectStyle}>
                  {["USD", "EUR", "GBP", "CAD", "AUD", "JPY"].map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </SelectWrapper>
            </div>
          </div>

          <div style={{ display: "flex", gap: "12px", marginTop: "20px" }}>
            <button
              onClick={handleCreate}
              disabled={saving}
              style={{
                padding: "10px 20px", borderRadius: "8px", border: "none",
                background: "var(--accent-green)", color: "#000", fontSize: "13px",
                fontWeight: "600", cursor: saving ? "not-allowed" : "pointer",
                opacity: saving ? 0.7 : 1,
              }}
            >
              {tr(saving ? "Creating..." : "Create Account")}
            </button>
            {accounts.length > 0 && (
              <button
                onClick={() => setShowForm(false)}
                style={{
                  padding: "10px 20px", borderRadius: "8px",
                  border: "1px solid var(--border)", background: "transparent",
                  color: "var(--text-primary)", fontSize: "13px", cursor: "pointer",
                }}
              >
                {tr("Cancel")}</button>
            )}
          </div>
        </div>
      )}

      {/* Account Cards */}
      {accounts.length > 0 && (
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "16px" }}>
          {accounts.map((account: Account) => {
            const isActive = activeAccount?.id === account.id;
            const stats = statsFor(account.id);
            return (
              <div
                key={account.id}
                style={{
                  background: "var(--bg-card)",
                  border: `1px solid ${isActive ? "var(--accent-green)" : "var(--border)"}`,
                  borderRadius: "16px", padding: "20px",
                  transition: "all 0.15s ease", position: "relative",
                  display: "flex", flexDirection: "column",
                }}
              >
                {isActive && (
                  <div style={{
                    position: "absolute", top: "12px", right: "12px",
                    background: "var(--accent-green-dim)", borderRadius: "20px",
                    padding: "2px 8px", display: "flex", alignItems: "center", gap: "4px",
                  }}>
                    <Check size={10} color="var(--accent-green)" />
                    <span style={{ fontSize: "10px", color: "var(--accent-green)", fontWeight: "600" }}>{tr("ACTIVE")}</span>
                  </div>
                )}

                <div style={{
                  width: "40px", height: "40px", borderRadius: "10px",
                  background: isActive ? "var(--accent-green-dim)" : "rgba(255,255,255,0.05)",
                  display: "flex", alignItems: "center", justifyContent: "center",
                  marginBottom: "12px",
                }}>
                  <Wallet size={18} color={isActive ? "var(--accent-green)" : "var(--text-secondary)"} />
                </div>

                {editingName === account.id ? (
                  <div style={{ display: "flex", gap: "6px", alignItems: "center", marginBottom: "4px" }}>
                    <input
                      value={nameDraft}
                      onChange={(e) => setNameDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter") handleSaveName(account);
                        if (e.key === "Escape") setEditingName(null);
                      }}
                      autoFocus
                      maxLength={60}
                      style={{
                        width: "100%", padding: "5px 8px", borderRadius: "6px",
                        border: "1px solid var(--accent-green)", background: "var(--bg-secondary)",
                        color: "var(--text-primary)", fontSize: "15px", fontWeight: "700",
                        fontFamily: "'DM Sans', sans-serif", boxSizing: "border-box", outline: "none",
                      }}
                    />
                    <button
                      onClick={() => handleSaveName(account)}
                      aria-label={tr("Save name")}
                      style={{
                        background: "var(--accent-green-dim)", border: "none", borderRadius: "6px",
                        padding: "6px 8px", cursor: "pointer", display: "flex", alignItems: "center",
                        flexShrink: 0,
                      }}
                    >
                      <Check size={13} color="var(--accent-green)" />
                    </button>
                  </div>
                ) : (
                  <button
                    onClick={() => {
                      setEditingName(account.id);
                      setNameDraft(account.name);
                    }}
                    title={tr("Edit name")}
                    style={{
                      background: "none", border: "none", cursor: "pointer", padding: 0,
                      display: "flex", alignItems: "center", gap: "6px",
                      marginBottom: "4px", textAlign: "left",
                    }}
                  >
                    <span style={{ fontSize: "16px", fontWeight: "700", color: "var(--text-primary)" }}>
                      {account.name}
                    </span>
                    <Pencil size={11} color="var(--text-muted)" />
                  </button>
                )}
                <div style={{ fontSize: "12px", color: "var(--text-secondary)", marginBottom: "14px" }}>
                  {account.platform} · {stats.count}  {tr("trade")}{tr(stats.count === 1 ? "" : "s")}
                </div>

                <div style={{ display: "flex", alignItems: "baseline", gap: "8px" }}>
                  <span style={{ fontSize: "20px", fontWeight: "800", color: "var(--text-primary)", letterSpacing: "-0.4px" }}>
                    {fmtAmount(account.currency, stats.equity)}
                  </span>
                  <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>{tr("equity")}</span>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "6px", marginTop: "4px", marginBottom: "14px" }}>
                  <span style={{ fontSize: "12px", fontWeight: "700", color: stats.pnl >= 0 ? "var(--profit)" : "var(--loss)" }}>
                    {fmtAmount(account.currency, stats.pnl, true)}
                  </span>
                  <span style={{ fontSize: "11px", color: stats.pnl >= 0 ? "var(--profit)" : "var(--loss)", opacity: 0.85 }}>
                    {tr(stats.pct === null ? "P&L" : `${stats.pct >= 0 ? "+" : ""}${stats.pct.toFixed(2)}%`)}
                  </span>
                </div>

                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-end", marginTop: "auto" }}>
                  <div>
                    <div style={{ fontSize: "10px", color: "var(--text-muted)", marginBottom: "2px" }}>
                      {tr("Starting balance")}</div>
                    {editingBalance === account.id ? (
                      <div style={{ display: "flex", gap: "6px", alignItems: "center" }}>
                        <input
                          value={balanceDraft}
                          onChange={(e) => setBalanceDraft(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") handleSaveBalance(account);
                            if (e.key === "Escape") setEditingBalance(null);
                          }}
                          type="number"
                          autoFocus
                          style={{
                            width: "110px", padding: "5px 8px", borderRadius: "6px",
                            border: "1px solid var(--accent-green)", background: "var(--bg-secondary)",
                            color: "var(--text-primary)", fontSize: "15px", fontWeight: "700",
                            fontFamily: "'DM Sans', sans-serif", boxSizing: "border-box", outline: "none",
                          }}
                        />
                        <button
                          onClick={() => handleSaveBalance(account)}
                          style={{
                            background: "var(--accent-green-dim)", border: "none", borderRadius: "6px",
                            padding: "6px 8px", cursor: "pointer", display: "flex", alignItems: "center",
                          }}
                        >
                          <Check size={13} color="var(--accent-green)" />
                        </button>
                      </div>
                    ) : (
                      <button
                        onClick={() => {
                          setEditingBalance(account.id);
                          setBalanceDraft(String(account.initialBalance));
                        }}
                        title={tr("Edit balance")}
                        style={{
                          background: "none", border: "none", cursor: "pointer", padding: 0,
                          display: "flex", alignItems: "center", gap: "6px",
                        }}
                      >
                        <span style={{ fontSize: "12px", color: "var(--text-secondary)" }}>
                          {fmtAmount(account.currency, account.initialBalance)}
                        </span>
                        <span style={{ fontSize: "10px", color: "var(--text-muted)", textDecoration: "underline" }}>{tr("edit")}</span>
                      </button>
                    )}
                  </div>
                  <div style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                    {!isActive && (
                      <button
                        onClick={() => setActiveAccount(account)}
                        style={{
                          padding: "6px 10px", borderRadius: "6px", cursor: "pointer",
                          border: "1px solid var(--border)", background: "transparent",
                          color: "var(--text-secondary)", fontSize: "11px", fontWeight: "600",
                          fontFamily: "'DM Sans', sans-serif",
                        }}
                      >
                        {tr("Set active")}</button>
                    )}
                    <button
                      onClick={() => handleDelete(account.id)}
                      aria-label={tr(`Delete ${account.name}`)}
                      title={tr("Delete account")}
                      style={{
                        background: "rgba(255,77,106,0.1)", border: "none",
                        borderRadius: "6px", padding: "6px", cursor: "pointer",
                        display: "flex", alignItems: "center", justifyContent: "center",
                      }}
                    >
                      <Trash2 size={13} color="var(--loss)" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Returns per account — never summed into one balance. A payout resets
          the account to zero, not the record of what it made. */}
      {accounts.length > 0 && (
        <>
          {/* The three windows a trader steers by, kept on their own so they
              read at a glance. All are the same summed per-account %. */}
          <div style={{
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: "16px", padding: "24px", marginTop: "24px",
          }}>
            <h3 style={{ fontSize: "15px", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
              {tr("Returns")}
            </h3>
            <p style={{ fontSize: "12px", color: "var(--text-secondary)", maxWidth: "560px", lineHeight: 1.5 }}>
              {tr("Combined percentage return for the selected month, year and all time.")}
            </p>
            {/* Monthly, yearly and overall, in that order: the two shorter
                windows are the ones being steered, the all-time figure is the one
                a payout cannot reset. All three are the same summed per-account
                percentage, so they can never disagree with the calendar below. */}
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "12px", marginTop: "20px" }}>
              {[
                { key: "month", label: tr("Monthly return"), pct: monthPct, trades: monthPeriod?.trades ?? 0 },
                { key: "year", label: tr("Yearly return"), pct: yearPct, trades: yearPeriod?.trades ?? 0 },
                { key: "total", label: tr("Overall return"), pct: totalPct, trades: totalTrades },
              ].map((cell) => (
                <div key={cell.key} style={{
                  background: "var(--bg-secondary)", border: "1px solid var(--border)",
                  borderRadius: "12px", padding: "12px 16px",
                }}>
                  <div style={{
                    fontSize: "11px", fontWeight: "700", color: "var(--text-muted)",
                    letterSpacing: "0.5px", textTransform: "uppercase", marginBottom: "6px",
                  }}>
                    {cell.label}
                  </div>
                  <div style={{ display: "flex", alignItems: "baseline", gap: "10px", flexWrap: "wrap" }}>
                    <span style={{ fontSize: "24px", fontWeight: "800", color: pctColor(cell.pct), letterSpacing: "-0.4px" }}>
                      {fmtPct(cell.pct)}
                    </span>
                    <span style={{ fontSize: "11px", color: "var(--text-muted)" }}>
                      {cell.trades} {tr("trades")}
                    </span>
                  </div>
                </div>
              ))}
            </div>
            <p style={{ fontSize: "11px", color: "var(--text-muted)", marginTop: "8px", lineHeight: 1.5 }}>
              {tr("Each account adds its own % of its starting balance, so a payout reset cannot erase it.")}
          </p>

          </div>

          {/* The calendar is its own section below the three figures. */}
          <div style={{
            background: "var(--bg-card)", border: "1px solid var(--border)",
            borderRadius: "16px", padding: "24px", marginTop: "16px",
          }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "16px", flexWrap: "wrap" }}>
              <div>
                <h3 style={{ fontSize: "15px", fontWeight: "700", color: "var(--text-primary)", marginBottom: "4px" }}>
                  {tr("Returns by period")}
                </h3>
                <p style={{ fontSize: "12px", color: "var(--text-secondary)", maxWidth: "560px", lineHeight: 1.5 }}>
                  {tr("Combined percentage return by day, month or year.")}
                </p>
              </div>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <div style={{ display: "flex", background: "var(--bg-secondary)", border: "1px solid var(--border)", borderRadius: "8px", padding: "2px" }}>
                  {(["month", "year"] as const).map((view) => (
                    <button
                      key={view}
                      onClick={() => setReturnView(view)}
                      style={{
                        padding: "5px 12px", borderRadius: "6px", border: "none",
                        background: returnView === view ? "var(--accent-green-dim)" : "transparent",
                        color: returnView === view ? "var(--accent-green)" : "var(--text-secondary)",
                        fontSize: "12px", fontWeight: "600", cursor: "pointer",
                        fontFamily: "'DM Sans', sans-serif",
                      }}
                    >
                      {tr(view === "month" ? "Month" : "Year")}
                    </button>
                  ))}
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: "4px" }}>
                  <button
                    onClick={() => (returnView === "month" ? stepReturnMonth(-1) : setReturnYear(returnYear - 1))}
                    aria-label={tr(returnView === "month" ? "Previous month" : "Previous year")}
                    style={stepButton}
                  >
                    <ChevronLeft size={13} />
                  </button>
                  <span style={{
                    fontSize: "12px", fontWeight: "700", color: "var(--text-primary)",
                    minWidth: returnView === "month" ? "116px" : "44px", textAlign: "center",
                  }}>
                    {returnView === "month" ? `${monthName(returnMonth)} ${returnYear}` : returnYear}
                  </span>
                  <button
                    onClick={() => (returnView === "month" ? stepReturnMonth(1) : setReturnYear(returnYear + 1))}
                    aria-label={tr(returnView === "month" ? "Next month" : "Next year")}
                    style={stepButton}
                  >
                    <ChevronRight size={13} />
                  </button>
                </div>
              </div>
            </div>

            {/* Month view: the Calendar tab's day grid, with each account's own
                return in the cell. Year view: the same figures per month. */}
            {returnView === "month" ? (
              <div style={{
                border: "1px solid var(--border)", borderRadius: "12px",
                overflow: "hidden", marginTop: "20px",
              }}>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))", borderBottom: "1px solid var(--border)" }}>
                  {weekdays.map((day) => (
                    <div key={day} style={{
                      padding: "10px 8px", textAlign: "center",
                      fontSize: "11px", fontWeight: "600", color: "var(--text-muted)",
                      letterSpacing: "0.5px",
                    }}>
                      {tr(day)}
                    </div>
                  ))}
                </div>
                <div style={{ display: "grid", gridTemplateColumns: "repeat(7, minmax(0, 1fr))" }}>
                  {Array.from({ length: weekRows }).map((_, row) => (
                    <Fragment key={row}>
                      {Array.from({ length: 7 }).map((_, col) => {
                        const day = row * 7 + col - firstBlank + 1;
                        if (day < 1 || day > daysInMonth) {
                          return (
                            <div key={col} style={{
                              minHeight: "90px", borderRight: "1px solid var(--border)",
                              borderBottom: "1px solid var(--border)",
                              background: "var(--calendar-empty)",
                            }} />
                          );
                        }
                        const entry = returnDayByDate.get(returnDateKey(day));
                        const isToday =
                          day === today.getDate() &&
                          returnMonth === today.getMonth() &&
                          returnYear === today.getFullYear();
                        return (
                          <div key={col} style={{
                            minHeight: "90px", padding: "8px",
                            borderRight: "1px solid var(--border)",
                            borderBottom: "1px solid var(--border)",
                            display: "flex", flexDirection: "column", gap: "3px",
                          }}>
                            <div style={{
                              fontSize: "12px", fontWeight: isToday ? "800" : "500",
                              color: isToday ? "var(--accent-green)" : "var(--text-secondary)",
                              marginBottom: "2px",
                            }}>
                              {day}
                            </div>
                            {entry && (
                              <div>
                                <div style={{ fontSize: "13px", fontWeight: "700", color: pctColor(entry.pct) }}>
                                  {fmtPct(entry.pct)}
                                </div>
                                <div style={{ fontSize: "10px", color: "var(--text-muted)", marginTop: "2px" }}>
                                  {entry.trades} {tr("trades")}
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </Fragment>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px", marginTop: "20px" }}>
                {returnPeriods.map((period) => (
                  <div
                    key={period.key}
                    role="button"
                    tabIndex={0}
                    onClick={() => { setReturnMonth(period.month ?? 0); setReturnView("month"); }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        setReturnMonth(period.month ?? 0);
                        setReturnView("month");
                      }
                    }}
                    style={{
                      textAlign: "left", background: "var(--bg-secondary)",
                      border: "1px solid var(--border)", borderRadius: "12px",
                      padding: "12px 14px", minHeight: "86px", cursor: "pointer",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px", marginBottom: "8px" }}>
                      <span style={{ fontSize: "12px", fontWeight: "700", color: "var(--text-primary)" }}>
                        {monthName(period.month ?? 0)}
                      </span>
                      {period.trades > 0 && (
                        <span style={{ fontSize: "10px", color: "var(--text-muted)" }}>
                          {period.trades} {tr("trades")}
                        </span>
                      )}
                    </div>
                    <span style={{
                      fontSize: "18px", fontWeight: "700",
                      color: pctColor(accountPctSum(period.accounts, accounts)),
                    }}>
                      {fmtPct(accountPctSum(period.accounts, accounts))}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
