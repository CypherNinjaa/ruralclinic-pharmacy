import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  BellRing,
  ClipboardEdit,
  Cross,
  Database,
  FilePlus2,
  History,
  LayoutDashboard,
  LogOut,
  Package,
  Pill,
  Settings2,
  ShieldCheck,
  User,
  UserCog,
  Users,
} from "lucide-react";
import { cn } from "../../lib/utils.js";
import { Badge } from "../ui/badge.jsx";
import { Button } from "../ui/button.jsx";
import { AccessibilityDialog } from "./AccessibilityDialog.jsx";

const LANGUAGES = [
  { code: "en", short: "EN", label: "English" },
  { code: "hi", short: "हिं", label: "हिन्दी" },
  { code: "te", short: "తె", label: "తెలుగు" },
];

export function LanguageSwitcher({ compact = false }) {
  const { i18n } = useTranslation();
  const active = i18n.language || "en";

  return (
    <div
      role="radiogroup"
      aria-label="Language selector"
      className={cn(
        "inline-flex items-center rounded-lg border border-border bg-muted p-0.5",
        !compact && "w-full",
      )}
    >
      {LANGUAGES.map((lang) => {
        const selected = active === lang.code || active.startsWith(lang.code);
        return (
          <button
            key={lang.code}
            type="button"
            role="radio"
            aria-checked={selected}
            title={lang.label}
            onClick={() => i18n.changeLanguage(lang.code)}
            className={cn(
              "flex-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium transition-colors cursor-pointer",
              selected
                ? "bg-card text-foreground shadow-2xs"
                : "text-muted-foreground hover:text-foreground",
            )}
          >
            {compact ? lang.short : lang.label}
          </button>
        );
      })}
    </div>
  );
}

export function AppShell({
  user,
  onLogout,
  activeTab,
  onSelectTab,
  alertCount = 0,
  dbInfo = null,
  children,
}) {
  const { t } = useTranslation();
  const [a11yOpen, setA11yOpen] = useState(false);
  const isAdmin = user?.role === "admin";

  const navItems = isAdmin
    ? [
        { id: "overview", label: t("app.tabs.overview"), shortLabel: "Home", icon: LayoutDashboard },
        { id: "new", label: t("app.tabs.new"), shortLabel: "New", icon: FilePlus2 },
        { id: "edit", label: t("app.tabs.edit"), shortLabel: "Edit", icon: ClipboardEdit },
        { id: "dispense", label: t("app.tabs.dispense"), shortLabel: "Disp", icon: Pill },
        { id: "inventory", label: t("app.tabs.inventory"), shortLabel: "Stock", icon: Package },
        { id: "history", label: t("app.tabs.history"), shortLabel: "Logs", icon: History },
        { id: "patients", label: "Patient List", shortLabel: "Patients", icon: Users },
        {
          id: "alerts",
          label: t("app.tabs.alerts"),
          shortLabel: "Alerts",
          icon: BellRing,
          badge: alertCount > 0 ? alertCount : null,
        },
        { id: "users", label: "Users & Access", shortLabel: "Users", icon: UserCog },
      ]
    : [
        { id: "patient-dashboard", label: "My Dashboard", shortLabel: "Dashboard", icon: LayoutDashboard },
        { id: "patient-history", label: "My History", shortLabel: "History", icon: History },
      ];

  const dbLabel =
    dbInfo?.db === "mongodb"
      ? "MongoDB Connected"
      : dbInfo?.db === "sqlite"
        ? "SQLite Local"
        : "Connecting…";

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col lg:flex-row">
      {/* Desktop Sidebar */}
      <aside
        aria-label="Primary clinic navigation"
        className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-border lg:bg-card lg:sticky lg:top-0 lg:h-screen"
      >
        <div className="flex items-center gap-3 border-b border-border px-4 py-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Cross className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[15px] font-medium text-foreground">
              {t("app.title")}
            </h1>
            <p className="truncate text-xs text-muted-foreground">
              {t("app.subtitle")}
            </p>
          </div>
        </div>

        <nav
          role="tablist"
          aria-orientation="vertical"
          className="flex-1 space-y-1 overflow-y-auto px-3 py-4"
        >
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                id={`side-nav-${item.id}`}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  "flex h-9 w-full items-center justify-between gap-2.5 rounded-lg px-3 text-left text-sm transition-[color,background-color,border-color] duration-150 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer",
                  active
                    ? "border border-primary/15 bg-accent/80 font-medium text-accent-foreground"
                    : "border border-transparent font-normal text-muted-foreground hover:bg-secondary/70 hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon
                    className={cn(
                      "h-4 w-4 shrink-0",
                      active ? "text-primary" : "text-muted-foreground",
                    )}
                    aria-hidden="true"
                  />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge != null && (
                  <span
                    className={cn(
                      "font-mono text-xs tabular-nums",
                      active ? "font-medium text-primary" : "font-medium text-destructive",
                    )}
                  >
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-3 border-t border-border p-4">
          {user && (
            <div className="space-y-0.5 px-1">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="inline-flex items-center gap-1.5 font-medium text-foreground truncate">
                  {isAdmin ? (
                    <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" />
                  ) : (
                    <User className="h-4 w-4 shrink-0 text-muted-foreground" />
                  )}
                  <span className="truncate">{user.name}</span>
                </span>
                <span className="shrink-0 text-[11px] text-muted-foreground">
                  {isAdmin ? "Admin" : "Patient"}
                </span>
              </div>
              <p className="pl-5.5 font-mono text-[11px] text-muted-foreground truncate">
                {isAdmin ? user.staffId || user.username : user.patientId}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 rounded-lg bg-muted/60 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-2 text-muted-foreground">
              <Database className="h-4 w-4 shrink-0 text-muted-foreground" aria-hidden="true" />
              <span className="text-foreground">{dbLabel}</span>
            </span>
            <span
              className={cn(
                "h-1.5 w-1.5 rounded-full",
                dbInfo?.db === "mongodb"
                  ? "bg-emerald-600"
                  : dbInfo?.db === "sqlite"
                    ? "bg-amber-500"
                    : "bg-muted-foreground",
              )}
              aria-hidden="true"
            />
          </div>

          <LanguageSwitcher />

          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              className="flex-1 justify-start"
              onClick={() => setA11yOpen(true)}
            >
              <Settings2 className="h-4 w-4" />
              {t("app.accessibility")}
            </Button>
            {onLogout && (
              <Button
                id="logout-btn"
                variant="outline"
                size="icon-sm"
                title="Sign out"
                aria-label="Sign out"
                onClick={onLogout}
              >
                <LogOut className="h-4 w-4" />
              </Button>
            )}
          </div>
        </div>
      </aside>

      {/* Mobile Top Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-2 border-b border-border bg-card px-3 py-2.5 lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Cross className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[13px] leading-tight font-medium text-foreground">
              {t("app.title")}
            </h1>
            <p className="truncate text-[11px] leading-tight text-muted-foreground">
              {user ? `${user.name} · ${user.role === "admin" ? "Admin" : "Patient"}` : dbLabel}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <LanguageSwitcher compact />
          <Button
            variant="outline"
            size="icon-sm"
            onClick={() => setA11yOpen(true)}
            aria-label={t("app.accessibility")}
          >
            <Settings2 className="h-4 w-4" />
          </Button>
          {onLogout && (
            <Button
              variant="outline"
              size="icon-sm"
              onClick={onLogout}
              aria-label="Sign out"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          )}
        </div>
      </header>

      {/* Main Content */}
      <main
        id="main-content-panel"
        className="flex-1 min-w-0 px-4 py-6 pb-24 sm:px-6 lg:px-8 lg:py-8 lg:pb-10"
      >
        <div className="mx-auto w-full max-w-6xl">{children}</div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile clinic navigation"
        style={{
          gridTemplateColumns: `repeat(${navItems.length}, minmax(0, 1fr))`,
        }}
        className="fixed inset-x-0 bottom-0 z-30 grid items-center border-t border-border bg-card px-1 py-1.5 lg:hidden"
      >
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className={cn(
                "relative flex min-w-0 flex-col items-center justify-center gap-0.5 rounded-md px-0.5 py-1 text-[10px] transition-colors cursor-pointer",
                active ? "font-medium text-primary" : "font-normal text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="w-full truncate text-center">
                {item.shortLabel || item.label}
              </span>
              {item.badge != null && (
                <span className="absolute right-2 top-0.5 h-1.5 w-1.5 rounded-full bg-red-600" />
              )}
            </button>
          );
        })}
      </nav>

      <AccessibilityDialog open={a11yOpen} onOpenChange={setA11yOpen} />
    </div>
  );
}
