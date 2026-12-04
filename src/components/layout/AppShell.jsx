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
        { id: "overview", label: t("app.tabs.overview"), icon: LayoutDashboard },
        { id: "new", label: t("app.tabs.new"), icon: FilePlus2 },
        { id: "edit", label: t("app.tabs.edit"), icon: ClipboardEdit },
        { id: "dispense", label: t("app.tabs.dispense"), icon: Pill },
        { id: "inventory", label: t("app.tabs.inventory"), icon: Package },
        { id: "history", label: t("app.tabs.history"), icon: History },
        {
          id: "alerts",
          label: t("app.tabs.alerts"),
          icon: BellRing,
          badge: alertCount > 0 ? alertCount : null,
        },
        { id: "users", label: "Users & Access", icon: UserCog },
      ]
    : [
        { id: "patient-dashboard", label: "My Dashboard", icon: LayoutDashboard },
        { id: "patient-history", label: "My History", icon: History },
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
        <div className="flex items-center gap-3 border-b border-border px-5 py-4">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Cross className="h-5 w-5" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-base font-bold text-foreground">
              {t("app.title")}
            </h1>
            <p className="text-xs leading-snug text-muted-foreground">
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
                  "flex w-full items-center justify-between gap-2.5 rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors cursor-pointer",
                  active
                    ? "bg-primary text-primary-foreground shadow-2xs"
                    : "text-muted-foreground hover:bg-secondary hover:text-foreground",
                )}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge != null && (
                  <Badge
                    variant={active ? "secondary" : "destructive"}
                    className="font-mono text-[11px] tabular-nums"
                  >
                    {item.badge}
                  </Badge>
                )}
              </button>
            );
          })}
        </nav>

        <div className="space-y-2.5 border-t border-border p-4">
          {user && (
            <div className="rounded-lg border border-border bg-muted/45 px-3 py-2 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-semibold text-foreground truncate">
                  {isAdmin ? (
                    <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-primary" />
                  ) : (
                    <User className="h-3.5 w-3.5 shrink-0 text-primary" />
                  )}
                  <span className="truncate">{user.name}</span>
                </span>
                <Badge variant="secondary" className="uppercase text-[10px]">
                  {user.role}
                </Badge>
              </div>
              <p className="mt-0.5 font-mono text-[11px] text-muted-foreground truncate">
                {isAdmin ? user.staffId || user.username : user.patientId}
              </p>
            </div>
          )}

          <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs">
            <span className="inline-flex items-center gap-1.5 font-medium text-foreground">
              <Database className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
              {dbLabel}
            </span>
            <span
              className={cn(
                "h-2 w-2 rounded-full",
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
      <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-border bg-card px-4 py-3 lg:hidden">
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Cross className="h-4 w-4" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-sm font-bold text-foreground">
              {t("app.title")}
            </h1>
            <p className="truncate text-[11px] text-muted-foreground">
              {user ? `${user.name} (${user.role})` : dbLabel}
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5">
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
        className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-around border-t border-border bg-card px-1 py-1.5 lg:hidden overflow-x-auto"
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
                "relative flex min-w-[54px] flex-col items-center gap-0.5 rounded-lg px-2 py-1 text-[11px] font-medium cursor-pointer",
                active ? "text-primary font-semibold" : "text-muted-foreground",
              )}
            >
              <Icon className="h-4 w-4" aria-hidden="true" />
              <span className="max-w-[64px] truncate">{item.label}</span>
              {item.badge != null && (
                <span className="absolute right-1 top-0.5 h-2 w-2 rounded-full bg-red-600" />
              )}
            </button>
          );
        })}
      </nav>

      <AccessibilityDialog open={a11yOpen} onOpenChange={setA11yOpen} />
    </div>
  );
}
