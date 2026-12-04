import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  History,
  KeyRound,
  Pencil,
  Pill,
  RefreshCw,
  Search,
  User,
} from "lucide-react";
import {
  changeMyPassword,
  getPatientDashboard,
  updateMyProfile,
} from "../lib/api.js";
import { formatDateTime, formatShortDate } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { PushNotificationCard } from "../components/shared/PushNotificationCard.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { WindowStatusBadge } from "../components/shared/WindowStatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";
import { Dialog } from "../components/ui/dialog.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Select } from "../components/ui/select.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

const STOCK_LABEL = {
  in_stock: "In Stock",
  low_stock: "Low Stock",
  out_of_stock: "Out of Stock",
  unmatched: "Not in Stock",
};

const STOCK_BADGE = {
  in_stock: "healthy",
  low_stock: "low_stock",
  out_of_stock: "out_of_stock",
  unmatched: "unmatched",
};

export function PatientDashboardPage({ user, onUserUpdated }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  // History filters (always shown inline on My Dashboard)
  const [historyFilter, setHistoryFilter] = useState("all");
  const [historySearch, setHistorySearch] = useState("");

  // Edit Profile dialog
  const [profileOpen, setProfileOpen] = useState(false);
  const [profileForm, setProfileForm] = useState({
    name: user?.name || "",
    phone: user?.phone || "",
    age: user?.age == null ? "" : String(user.age),
    gender: user?.gender || "",
    address: user?.address || "",
  });
  const [profileError, setProfileError] = useState(null);
  const [savingProfile, setSavingProfile] = useState(false);

  // Change PIN / Password dialog
  const [pinOpen, setPinOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [pinError, setPinError] = useState(null);
  const [savingPin, setSavingPin] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await getPatientDashboard();
      setData(res.data);
    } catch (err) {
      setError(err.message || "Failed to load patient dashboard");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const patientProfile = data?.patient || user || {};
  const stats = data?.stats || {};
  const activeRx = data?.activePrescriptions || [];
  const allHistory = data?.recentHistory || [];

  const filteredHistory = allHistory.filter((rx) => {
    if (
      historyFilter === "open" &&
      rx.windowStatus !== "open" &&
      rx.windowStatus !== "expiring_soon"
    ) {
      return false;
    }
    if (historyFilter === "dispensed" && rx.status !== "dispensed") {
      return false;
    }
    if (historyFilter === "expired" && rx.windowStatus !== "expired") {
      return false;
    }
    const q = historySearch.trim().toLowerCase();
    if (!q) return true;
    return (
      String(rx.prescriptionId || "").toLowerCase().includes(q) ||
      String(rx.doctorName || "").toLowerCase().includes(q) ||
      String(rx.diagnosis || "").toLowerCase().includes(q) ||
      (rx.items || []).some((it) =>
        String(it.medicineName || "").toLowerCase().includes(q),
      )
    );
  });

  const openProfileDialog = () => {
    setProfileForm({
      name: patientProfile.name || "",
      phone: patientProfile.phone || "",
      age: patientProfile.age == null ? "" : String(patientProfile.age),
      gender: patientProfile.gender || "",
      address: patientProfile.address || "",
    });
    setProfileError(null);
    setProfileOpen(true);
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setProfileError(null);
    setSavingProfile(true);
    try {
      const res = await updateMyProfile({
        name: profileForm.name,
        phone: profileForm.phone,
        age: profileForm.age === "" ? null : Number(profileForm.age),
        gender: profileForm.gender,
        address: profileForm.address,
      });
      onUserUpdated?.(res.data);
      setProfileOpen(false);
      setNotice("Profile details saved");
      await load();
    } catch (err) {
      setProfileError(err.message || "Failed to update profile");
    } finally {
      setSavingProfile(false);
    }
  };

  const openPinDialog = () => {
    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setPinError(null);
    setPinOpen(true);
  };

  const handleSavePin = async (e) => {
    e.preventDefault();
    setPinError(null);
    if (newPassword.length < 4) {
      setPinError("New password / PIN must be at least 4 characters");
      return;
    }
    if (newPassword !== confirmPassword) {
      setPinError("New passwords do not match");
      return;
    }
    setSavingPin(true);
    try {
      await changeMyPassword({ currentPassword, newPassword });
      setPinOpen(false);
      setNotice("Account password / PIN updated");
    } catch (err) {
      setPinError(err.message || "Failed to update password");
    } finally {
      setSavingPin(false);
    }
  };

  const metrics = [
    {
      key: "total",
      label: "Total Prescriptions",
      value: stats.totalPrescriptions ?? 0,
      tone: "neutral",
    },
    {
      key: "open",
      label: "3-Day Window Open",
      value: stats.openWindowCount ?? 0,
      tone: (stats.openWindowCount ?? 0) > 0 ? "info" : "neutral",
      hint:
        (stats.expiringSoonCount ?? 0) > 0
          ? `${stats.expiringSoonCount} expiring soon`
          : undefined,
    },
    {
      key: "dispensed",
      label: "Dispensed",
      value: stats.dispensedCount ?? 0,
      tone: "success",
      onClick: () =>
        document
          .getElementById("patient-history-section")
          ?.scrollIntoView({ behavior: "smooth" }),
    },
    {
      key: "expired",
      label: "Window Expired",
      value: stats.expiredCount ?? 0,
      tone: (stats.expiredCount ?? 0) > 0 ? "destructive" : "neutral",
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={patientProfile.name || "Patient Portal"}
        subtitle={`Patient ID ${patientProfile.patientId || "—"} · Prescriptions, medicine stock, and profile`}
        actions={
          <>
            <Button variant="outline" size="sm" onClick={load} disabled={loading}>
              <RefreshCw
                className={`h-4 w-4 ${loading ? "animate-spin" : ""}`}
              />
              Refresh
            </Button>
            <Button
              id="open-profile-modal-btn"
              variant="outline"
              size="sm"
              onClick={openProfileDialog}
            >
              <Pencil className="h-4 w-4" />
              Edit Profile
            </Button>
          </>
        }
      />

      {error && <Alert variant="destructive" title="Error" message={error} />}
      {notice && <Alert variant="success" title="Saved" message={notice} />}

      <MetricStrip items={metrics} loading={loading && !data} />

      {/* Manage Patient Profile Card */}
      <Card id="patient-profile-card">
        <CardHeader className="border-b border-border flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-muted/60 text-muted-foreground">
              <User className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <CardTitle>My Profile</CardTitle>
              <CardDescription>
                Manage your contact details and clinic account PIN
              </CardDescription>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <Button
              id="edit-profile-card-btn"
              size="sm"
              variant="outline"
              onClick={openProfileDialog}
            >
              <Pencil className="h-4 w-4" />
              Edit Profile
            </Button>
            <Button
              id="open-pin-modal-btn"
              size="sm"
              variant="outline"
              onClick={openPinDialog}
            >
              <KeyRound className="h-4 w-4" />
              Change PIN
            </Button>
          </div>
        </CardHeader>
        <CardContent className="pt-4">
          <dl className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-3 lg:grid-cols-5">
            <div>
              <dt className="text-xs text-muted-foreground">Patient ID</dt>
              <dd className="mt-0.5 font-mono font-medium text-primary">
                {patientProfile.patientId || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Full Name</dt>
              <dd className="mt-0.5 font-medium text-foreground">
                {patientProfile.name || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Phone Number</dt>
              <dd className="mt-0.5 font-mono text-foreground tabular-nums">
                {patientProfile.phone || "—"}
              </dd>
            </div>
            <div>
              <dt className="text-xs text-muted-foreground">Age / Gender</dt>
              <dd className="mt-0.5 text-foreground capitalize">
                {patientProfile.age != null ? `${patientProfile.age} yrs` : "—"}
                {patientProfile.gender ? ` · ${patientProfile.gender}` : ""}
              </dd>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <dt className="text-xs text-muted-foreground">Village / Address</dt>
              <dd className="mt-0.5 truncate text-foreground">
                {patientProfile.address || "—"}
              </dd>
            </div>
          </dl>
        </CardContent>
      </Card>

      <PushNotificationCard
        title="Mobile Push Alerts for Your Prescriptions"
        description="Receive updates when medicines are appended, a 3-day window reopens, or your prescription is dispensed"
      />

      {/* Active Prescriptions & 3-Day Window */}
      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-[17px] font-medium text-foreground">
            Active Prescriptions & 3-Day Window
          </h3>
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {activeRx.length} active
          </span>
        </div>

        {loading && !data ? (
          <LoadingSkeleton rows={4} />
        ) : activeRx.length === 0 ? (
          <EmptyState
            icon={CheckCircle2}
            title="No active pending prescriptions"
            description="Your full prescription and dispensing records are shown automatically below"
          />
        ) : (
          <div className="space-y-4">
            {activeRx.map((rx) => (
              <Card key={rx.prescriptionId}>
                <CardHeader className="border-b border-border flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-mono text-sm font-medium text-primary">
                        {rx.prescriptionId}
                      </span>
                      <StatusBadge status={rx.status} />
                      <WindowStatusBadge
                        windowStatus={rx.windowStatus}
                        windowRemainingMs={rx.windowRemainingMs}
                        windowExpiresAt={rx.windowExpiresAt}
                      />
                    </div>
                    <CardDescription className="mt-1">
                      {rx.doctorName}
                      {rx.clinicName ? ` · ${rx.clinicName}` : ""}
                      {rx.diagnosis ? ` — ${rx.diagnosis}` : ""}
                    </CardDescription>
                  </div>
                  <p className="font-mono text-xs text-muted-foreground tabular-nums">
                    Prescribed {formatShortDate(rx.prescribedAt)}
                  </p>
                </CardHeader>

                <CardContent className="pt-4 space-y-3">
                  {rx.windowStatus === "expired" && (
                    <Alert
                      variant="warning"
                      title="3-Day Window Expired"
                      message="Ask the clinic pharmacist to reopen the 3-day window before collecting these medicines"
                    />
                  )}

                  <div className="divide-y divide-border rounded-lg border border-border">
                    {(rx.items || []).map((item, idx) => (
                      <div
                        key={idx}
                        className="flex flex-col justify-between gap-2 px-4 py-3 sm:flex-row sm:items-center text-sm"
                      >
                        <div className="flex items-start gap-2.5">
                          <Pill
                            className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground"
                            aria-hidden="true"
                          />
                          <div>
                            <p className="font-medium text-foreground">
                              {item.medicineName}
                              <span className="ml-2 font-mono text-xs font-normal text-muted-foreground tabular-nums">
                                {item.dosage} {item.dosageUnit} · Qty{" "}
                                {item.quantity}
                              </span>
                            </p>
                            <p className="text-xs text-muted-foreground">
                              {[item.frequency, item.duration, item.instructions]
                                .filter(Boolean)
                                .join(" · ") || "As directed"}
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 shrink-0">
                          {item.shelfLocation && (
                            <span className="font-mono text-xs text-muted-foreground">
                              {item.shelfLocation}
                            </span>
                          )}
                          <StatusBadge
                            status={STOCK_BADGE[item.stockState] || "info"}
                            label={
                              STOCK_LABEL[item.stockState] || item.stockState
                            }
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </div>

      {/* Always-visible Complete Patient History right on Dashboard */}
      <Card id="patient-history-section">
        <CardHeader className="border-b border-border flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <CardTitle className="flex items-center gap-2">
              <History className="h-4 w-4 text-muted-foreground" aria-hidden="true" />
              Prescription & Dispensing History
            </CardTitle>
            <CardDescription>
              Complete record for {patientProfile.patientId || "—"} ({allHistory.length} total)
            </CardDescription>
          </div>
        </CardHeader>

        <CardContent className="pt-5 space-y-4">
          <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
            <TabsList>
              <TabsTrigger
                active={historyFilter === "all"}
                onClick={() => setHistoryFilter("all")}
              >
                All ({allHistory.length})
              </TabsTrigger>
              <TabsTrigger
                active={historyFilter === "open"}
                onClick={() => setHistoryFilter("open")}
              >
                3-Day Window Open
              </TabsTrigger>
              <TabsTrigger
                active={historyFilter === "dispensed"}
                onClick={() => setHistoryFilter("dispensed")}
              >
                Dispensed
              </TabsTrigger>
              <TabsTrigger
                active={historyFilter === "expired"}
                onClick={() => setHistoryFilter("expired")}
              >
                Expired
              </TabsTrigger>
            </TabsList>

            <div className="relative flex-1 max-w-xs">
              <Search className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Search"
                className="pl-9"
              />
            </div>
          </div>

          {loading && !data ? (
            <LoadingSkeleton rows={4} />
          ) : filteredHistory.length === 0 ? (
            <EmptyState
              icon={History}
              title="No matching prescriptions"
              description="No records matched this filter"
            />
          ) : (
            <div className="space-y-4">
              {filteredHistory.map((rx) => (
                <div
                  key={rx.prescriptionId}
                  className="rounded-xl border border-border bg-card overflow-hidden"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="font-mono text-xs font-medium text-primary">
                          {rx.prescriptionId}
                        </span>
                        <StatusBadge status={rx.status} />
                        <WindowStatusBadge
                          windowStatus={rx.windowStatus}
                          windowRemainingMs={rx.windowRemainingMs}
                          windowExpiresAt={rx.windowExpiresAt}
                        />
                        <span className="font-mono text-xs text-muted-foreground tabular-nums">
                          {rx.items?.length || 0} medicine(s)
                        </span>
                      </div>
                      <p className="text-sm font-medium text-foreground">
                        {rx.diagnosis || "Consultation"} — {rx.doctorName}
                      </p>
                    </div>
                    <p className="font-mono text-xs text-muted-foreground tabular-nums">
                      Prescribed {formatShortDate(rx.prescribedAt)}
                      {rx.dispensingRecord?.dispensedAt
                        ? ` · Dispensed ${formatDateTime(rx.dispensingRecord.dispensedAt)}`
                        : ""}
                    </p>
                  </div>

                  <div className="grid grid-cols-1 gap-4 bg-muted/20 p-4 md:grid-cols-2 text-xs">
                    <div className="space-y-2">
                      <p className="font-medium text-foreground">
                        Prescribed Medicines & Stock
                      </p>
                      <ul className="space-y-1.5">
                        {(rx.items || []).map((it, idx) => (
                          <li
                            key={idx}
                            className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card px-3 py-2"
                          >
                            <div>
                              <p className="font-medium text-foreground">
                                {it.medicineName} ({it.dosage} {it.dosageUnit})
                              </p>
                              <p className="text-muted-foreground">
                                Qty {it.quantity}
                                {it.frequency ? ` · ${it.frequency}` : ""}
                                {it.duration ? ` · ${it.duration}` : ""}
                              </p>
                            </div>
                            <StatusBadge
                              status={
                                it.stockState === "in_stock"
                                  ? "healthy"
                                  : it.stockState
                              }
                            />
                          </li>
                        ))}
                      </ul>
                    </div>

                    <div className="space-y-2">
                      <p className="font-medium text-foreground">
                        Dispensing Summary
                      </p>
                      {rx.dispensingRecord ? (
                        <div className="rounded-lg border border-border bg-card p-3 space-y-2">
                          <p>
                            <span className="text-muted-foreground">Status:</span>{" "}
                            <span className="font-medium text-foreground">
                              {rx.dispensingRecord.fulfilmentLabel}
                            </span>
                          </p>
                          {rx.dispensingRecord.dispensedBy && (
                            <p>
                              <span className="text-muted-foreground">Pharmacist:</span>{" "}
                              <span className="font-mono text-foreground">
                                {rx.dispensingRecord.dispensedBy}
                              </span>
                            </p>
                          )}
                          {(rx.dispensingRecord.itemDecisions || []).map(
                            (d, idx) => (
                              <div
                                key={idx}
                                className="flex items-center justify-between border-t border-border pt-1.5"
                              >
                                <span>{d.prescriptionItemName}</span>
                                <StatusBadge status={d.decision} />
                              </div>
                            ),
                          )}
                        </div>
                      ) : (
                        <div className="rounded-lg border border-border bg-card p-3 text-muted-foreground">
                          Pending collection · 3-day window expires{" "}
                          {formatDateTime(rx.windowExpiresAt)}
                        </div>
                      )}
                      {rx.notes && (
                        <p className="whitespace-pre-line text-muted-foreground">
                          <span className="font-medium text-foreground">Notes:</span>{" "}
                          {rx.notes}
                        </p>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Edit Profile Dialog */}
      <Dialog
        open={profileOpen}
        onOpenChange={(open) => !open && setProfileOpen(false)}
        title="Edit Patient Profile"
        description={`Patient ID ${patientProfile.patientId || "—"} cannot be changed`}
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setProfileOpen(false)}
              disabled={savingProfile}
            >
              Cancel
            </Button>
            <Button
              id="save-profile-btn"
              type="submit"
              form="patient-profile-form"
              disabled={savingProfile}
            >
              {savingProfile ? "Saving" : "Save Profile"}
            </Button>
          </>
        }
      >
        <form
          id="patient-profile-form"
          onSubmit={handleSaveProfile}
          className="space-y-4"
        >
          {profileError && <Alert variant="destructive" message={profileError} />}

          <div className="space-y-1.5">
            <Label htmlFor="profile-name" required>
              Full Name
            </Label>
            <Input
              id="profile-name"
              value={profileForm.name}
              onChange={(e) =>
                setProfileForm((p) => ({ ...p, name: e.target.value }))
              }
              required
            />
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-phone">Phone Number</Label>
              <Input
                id="profile-phone"
                value={profileForm.phone}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="9800001001"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-age">Age (optional)</Label>
              <Input
                id="profile-age"
                type="number"
                min={0}
                max={130}
                value={profileForm.age}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, age: e.target.value }))
                }
                placeholder="Age in years"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="profile-gender">Gender (optional)</Label>
              <Select
                id="profile-gender"
                value={profileForm.gender}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, gender: e.target.value }))
                }
              >
                <option value="">Prefer not to say</option>
                <option value="male">Male</option>
                <option value="female">Female</option>
                <option value="other">Other</option>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-address">Village / Address (optional)</Label>
              <Input
                id="profile-address"
                value={profileForm.address}
                onChange={(e) =>
                  setProfileForm((p) => ({ ...p, address: e.target.value }))
                }
                placeholder="Village or locality"
              />
            </div>
          </div>
        </form>
      </Dialog>

      {/* Change PIN / Password Dialog */}
      <Dialog
        open={pinOpen}
        onOpenChange={(open) => !open && setPinOpen(false)}
        title="Change Password / PIN"
        description="Enter your current PIN and choose a new password (min 4 characters)"
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setPinOpen(false)}
              disabled={savingPin}
            >
              Cancel
            </Button>
            <Button
              id="save-pin-btn"
              type="submit"
              form="patient-pin-form"
              disabled={savingPin}
            >
              {savingPin ? "Updating" : "Save New PIN"}
            </Button>
          </>
        }
      >
        <form
          id="patient-pin-form"
          onSubmit={handleSavePin}
          className="space-y-4"
        >
          {pinError && <Alert variant="destructive" message={pinError} />}

          <div className="space-y-1.5">
            <Label htmlFor="pin-current" required>
              Current Password / PIN
            </Label>
            <Input
              id="pin-current"
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              placeholder="Current PIN"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pin-new" required>
              New Password / PIN (min 4 chars)
            </Label>
            <Input
              id="pin-new"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="4+ characters"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="pin-confirm" required>
              Confirm New Password / PIN
            </Label>
            <Input
              id="pin-confirm"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter new PIN"
              required
            />
          </div>
        </form>
      </Dialog>
    </div>
  );
}
