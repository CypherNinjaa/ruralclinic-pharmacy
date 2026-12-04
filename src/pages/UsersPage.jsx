import { useCallback, useEffect, useState } from "react";
import {
  Ban,
  CheckCircle2,
  Eye,
  KeyRound,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  Trash2,
  Unlock,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  adminDeleteUser,
  adminResetUserPassword,
  adminToggleBlockUser,
  adminUpdateUserProfile,
  createAdminUser,
  dismissPasswordResetRequest,
  getAdminUserDetails,
  listAdminUsers,
  listPasswordResetRequests,
} from "../lib/api.js";
import { formatDateTime, formatShortDate } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
import { StatusBadge } from "../components/shared/StatusBadge.jsx";
import { WindowStatusBadge } from "../components/shared/WindowStatusBadge.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Badge } from "../components/ui/badge.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";
import { Dialog } from "../components/ui/dialog.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { Select } from "../components/ui/select.jsx";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "../components/ui/table.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

const blankNewUser = () => ({
  role: "patient",
  patientId: "",
  username: "",
  staffId: "",
  name: "",
  phone: "",
  password: "",
});

export function UsersPage({ currentUser }) {
  const [users, setUsers] = useState([]);
  const [resetRequests, setResetRequests] = useState([]);
  const [roleFilter, setRoleFilter] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);

  const [createOpen, setCreateOpen] = useState(false);
  const [newUser, setNewUser] = useState(blankNewUser);
  const [createError, setCreateError] = useState(null);
  const [creating, setCreating] = useState(false);

  const [resetTarget, setResetTarget] = useState(null);
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetError, setResetError] = useState(null);
  const [resetting, setResetting] = useState(false);

  const [detailTarget, setDetailTarget] = useState(null);
  const [detailData, setDetailData] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(null);
  const [editingDetail, setEditingDetail] = useState(false);
  const [detailForm, setDetailForm] = useState({
    name: "",
    phone: "",
    age: "",
    gender: "",
    address: "",
  });
  const [savingDetail, setSavingDetail] = useState(false);

  const [blockingId, setBlockingId] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deletingUser, setDeletingUser] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [usersRes, reqRes] = await Promise.all([
        listAdminUsers(),
        listPasswordResetRequests(),
      ]);
      setUsers(usersRes.data || []);
      setResetRequests(reqRes.data || []);
    } catch (err) {
      setError(err.message || "Failed to load users.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const pendingResets = resetRequests.filter((r) => r.status === "pending");
  const adminCount = users.filter((u) => u.role === "admin").length;
  const patientCount = users.filter((u) => u.role === "patient").length;

  const filteredUsers = users.filter((u) => {
    if (roleFilter !== "all" && u.role !== roleFilter) return false;
    if (!search.trim()) return true;
    const q = search.trim().toLowerCase();
    return (
      (u.name || "").toLowerCase().includes(q) ||
      (u.patientId || "").toLowerCase().includes(q) ||
      (u.username || "").toLowerCase().includes(q) ||
      (u.staffId || "").toLowerCase().includes(q) ||
      (u.phone || "").toLowerCase().includes(q)
    );
  });

  const handleCreateUser = async (e) => {
    e.preventDefault();
    setCreateError(null);
    setCreating(true);
    try {
      const res = await createAdminUser(newUser);
      setCreateOpen(false);
      setNewUser(blankNewUser());
      setNotice(
        `Created ${res.data.role} account for ${res.data.name} (${res.data.patientId || res.data.username}).`,
      );
      await load();
    } catch (err) {
      setCreateError(err.message || "Failed to create user.");
    } finally {
      setCreating(false);
    }
  };

  const openResetModal = (targetUser) => {
    setResetTarget(targetUser);
    setNewPassword("");
    setConfirmPassword("");
    setResetError(null);
  };

  const openDetailsModal = async (targetUser) => {
    setDetailTarget(targetUser);
    setDetailData(null);
    setDetailError(null);
    setEditingDetail(false);
    setDetailLoading(true);
    try {
      const res = await getAdminUserDetails(targetUser._id);
      setDetailData(res.data);
      const u = res.data?.user || targetUser;
      setDetailForm({
        name: u.name || "",
        phone: u.phone || "",
        age: u.age == null ? "" : String(u.age),
        gender: u.gender || "",
        address: u.address || "",
      });
    } catch (err) {
      setDetailError(err.message || "Failed to load patient details");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSaveDetailProfile = async (e) => {
    e.preventDefault();
    if (!detailTarget) return;
    setDetailError(null);
    setSavingDetail(true);
    try {
      const res = await adminUpdateUserProfile(detailTarget._id, {
        name: detailForm.name,
        phone: detailForm.phone,
        age: detailForm.age === "" ? null : Number(detailForm.age),
        gender: detailForm.gender,
        address: detailForm.address,
      });
      setDetailData((prev) => (prev ? { ...prev, user: res.data } : prev));
      setEditingDetail(false);
      setNotice(`Updated profile for ${res.data.name}`);
      await load();
    } catch (err) {
      setDetailError(err.message || "Failed to save patient details");
    } finally {
      setSavingDetail(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    if (!resetTarget) return;
    setResetError(null);

    if (newPassword.length < 4) {
      setResetError("New password / PIN must be at least 4 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setResetError("Passwords do not match.");
      return;
    }

    setResetting(true);
    try {
      await adminResetUserPassword(resetTarget._id, newPassword);
      setNotice(
        `Password updated for ${resetTarget.name} (${resetTarget.patientId || resetTarget.username}).`,
      );
      setResetTarget(null);
      await load();
    } catch (err) {
      setResetError(err.message || "Failed to update password.");
    } finally {
      setResetting(false);
    }
  };

  const handleToggleBlock = async (targetUser) => {
    setError(null);
    setNotice(null);
    setBlockingId(targetUser._id);
    try {
      const res = await adminToggleBlockUser(
        targetUser._id,
        !targetUser.blocked,
      );
      setNotice(res.message);
      if (detailData?.user?._id === targetUser._id) {
        setDetailData((prev) => (prev ? { ...prev, user: res.data } : prev));
      }
      await load();
    } catch (err) {
      setError(err.message || "Failed to update block status");
    } finally {
      setBlockingId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setError(null);
    setNotice(null);
    setDeletingUser(true);
    try {
      const res = await adminDeleteUser(deleteTarget._id);
      setNotice(res.message);
      if (detailTarget?._id === deleteTarget._id) {
        setDetailTarget(null);
      }
      setDeleteTarget(null);
      await load();
    } catch (err) {
      setError(err.message || "Failed to delete user");
    } finally {
      setDeletingUser(false);
    }
  };

  const handleDismissRequest = async (reqId) => {
    try {
      await dismissPasswordResetRequest(reqId);
      await load();
    } catch (err) {
      setError(err.message || "Failed to dismiss request.");
    }
  };

  const summaryItems = [
    {
      key: "total",
      label: "Total Accounts",
      value: users.length,
      tone: "info",
      icon: Users,
    },
    {
      key: "admins",
      label: "Admins / Staff",
      value: adminCount,
      tone: "success",
      icon: ShieldCheck,
    },
    {
      key: "patients",
      label: "Patient Accounts",
      value: patientCount,
      tone: "neutral",
      icon: User,
    },
    {
      key: "resets",
      label: "Pending Resets",
      value: pendingResets.length,
      tone: pendingResets.length > 0 ? "warning" : "success",
      icon: KeyRound,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Users & Password Access"
        subtitle="Create patient or admin accounts and reset passwords directly"
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={load}>
              <RefreshCw className="h-4 w-4" />
              Refresh
            </Button>
            <Button
              id="create-user-open-btn"
              size="sm"
              onClick={() => {
                setNewUser(blankNewUser());
                setCreateError(null);
                setCreateOpen(true);
              }}
            >
              <UserPlus className="h-4 w-4" />
              Create User
            </Button>
          </div>
        }
      />

      {error && <Alert variant="destructive" message={error} />}
      {notice && (
        <Alert variant="success" title="Account Updated" message={notice} />
      )}

      <MetricStrip items={summaryItems} loading={loading && users.length === 0} />

      {/* Pending Password Reset Requests */}
      {pendingResets.length > 0 && (
        <Card className="border-l-2 border-l-amber-600">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2">
              <span className="h-2 w-2 rounded-full bg-amber-600" aria-hidden="true" />
              Pending Password Reset Requests ({pendingResets.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-2">
            {pendingResets.map((reqItem) => {
              const targetUser = users.find((u) => u._id === reqItem.userId);
              return (
                <div
                  key={reqItem._id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2.5">
                      <span className="font-medium text-sm text-foreground">
                        {reqItem.userName}
                      </span>
                      <span className="font-mono text-xs text-muted-foreground">
                        {reqItem.identifier}
                      </span>
                      <span className="text-xs text-muted-foreground">
                        · {reqItem.userRole === "admin" ? "Admin" : "Patient"}
                      </span>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Requested {formatDateTime(reqItem.createdAt)}
                      {reqItem.note ? ` · "${reqItem.note}"` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {targetUser && (
                      <Button
                        size="sm"
                        onClick={() => openResetModal(targetUser)}
                      >
                        <KeyRound className="h-4 w-4" />
                        Set New Password
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDismissRequest(reqItem._id)}
                    >
                      <X className="h-4 w-4" />
                      Dismiss
                    </Button>
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {/* Search + Role Filter */}
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <TabsList>
          <TabsTrigger
            active={roleFilter === "all"}
            onClick={() => setRoleFilter("all")}
          >
            All Users ({users.length})
          </TabsTrigger>
          <TabsTrigger
            active={roleFilter === "patient"}
            onClick={() => setRoleFilter("patient")}
          >
            Patients ({patientCount})
          </TabsTrigger>
          <TabsTrigger
            active={roleFilter === "admin"}
            onClick={() => setRoleFilter("admin")}
          >
            Admins ({adminCount})
          </TabsTrigger>
        </TabsList>

        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            id="users-search-input"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search"
            className="pl-9"
          />
        </div>
      </div>

      {/* Users Table */}
      {loading ? (
        <LoadingSkeleton rows={5} />
      ) : filteredUsers.length === 0 ? (
        <EmptyState
          icon={Users}
          title="No matching user accounts"
          description="Clear the filter or create a new patient or admin account"
        />
      ) : (
        <Card>
          <CardContent className="pt-4">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>User</TableHead>
                  <TableHead>Role</TableHead>
                  <TableHead>Login ID / Username</TableHead>
                  <TableHead>Phone / Staff ID</TableHead>
                  <TableHead>Patient Data</TableHead>
                  <TableHead className="text-right">Access Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((u) => {
                  const isSelf = currentUser?._id === u._id;
                  return (
                    <TableRow key={u._id}>
                      <TableCell>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="font-medium text-foreground">
                            {u.name}
                          </span>
                          {isSelf && (
                            <span className="text-xs text-muted-foreground">
                              (You)
                            </span>
                          )}
                          {u.blocked && (
                            <Badge variant="destructive">Blocked</Badge>
                          )}
                        </div>
                      </TableCell>
                      <TableCell>
                        <Badge
                          variant={u.role === "admin" ? "info" : "secondary"}
                        >
                          {u.role === "admin" ? "Admin / Staff" : "Patient"}
                        </Badge>
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {u.patientId || u.username}
                      </TableCell>
                      <TableCell className="font-mono text-xs text-muted-foreground tabular-nums">
                        {u.staffId || u.phone || "—"}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {u.role === "patient" ? (
                          <div className="space-y-0.5">
                            <span className="font-mono text-foreground tabular-nums">
                              {u.prescriptionCount ?? 0} rx
                              {(u.openWindowCount ?? 0) > 0
                                ? ` · ${u.openWindowCount} open`
                                : ""}
                            </span>
                            {(u.age != null || u.address) && (
                              <p className="truncate max-w-[180px]">
                                {[
                                  u.age != null ? `${u.age}y` : null,
                                  u.address || null,
                                ]
                                  .filter(Boolean)
                                  .join(" · ")}
                              </p>
                            )}
                          </div>
                        ) : (
                          <span>Staff access</span>
                        )}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openDetailsModal(u)}
                          >
                            <Eye className="h-4 w-4" />
                            View Data
                          </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => openResetModal(u)}
                          >
                            <KeyRound className="h-4 w-4" />
                            Reset Password
                          </Button>
                          {!isSelf && (
                            <>
                              <Button
                                size="sm"
                                variant={u.blocked ? "secondary" : "outline"}
                                disabled={blockingId === u._id}
                                onClick={() => handleToggleBlock(u)}
                              >
                                {u.blocked ? (
                                  <>
                                    <Unlock className="h-4 w-4" />
                                    Unblock
                                  </>
                                ) : (
                                  <>
                                    <Ban className="h-4 w-4" />
                                    Block
                                  </>
                                )}
                              </Button>
                              <Button
                                size="sm"
                                variant="ghost"
                                className="text-destructive hover:bg-red-50 hover:text-destructive"
                                onClick={() => setDeleteTarget(u)}
                              >
                                <Trash2 className="h-4 w-4" />
                                Delete
                              </Button>
                            </>
                          )}
                        </div>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      )}

      {/* Create New User Dialog */}
      <Dialog
        open={createOpen}
        onOpenChange={(open) => !open && setCreateOpen(false)}
        title="Create New User Account"
        description="Only Clinic Admins can create staff accounts or provision patient accounts manually."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setCreateOpen(false)}
              disabled={creating}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="admin-create-user-form"
              disabled={creating}
            >
              <Plus className="h-4 w-4" />
              {creating ? "Creating…" : "Create User"}
            </Button>
          </>
        }
      >
        <form
          id="admin-create-user-form"
          onSubmit={handleCreateUser}
          className="space-y-4"
        >
          {createError && <Alert variant="destructive" message={createError} />}

          <div className="space-y-1.5">
            <Label htmlFor="new-user-role" required>
              Account Role
            </Label>
            <Select
              id="new-user-role"
              value={newUser.role}
              onChange={(e) =>
                setNewUser((p) => ({ ...p, role: e.target.value }))
              }
            >
              <option value="patient">Patient Portal User</option>
              <option value="admin">Admin / Pharmacist</option>
            </Select>
          </div>

          {newUser.role === "patient" ? (
            <div className="space-y-1.5">
              <Label htmlFor="new-user-patient-id" required>
                Patient ID
              </Label>
              <Input
                id="new-user-patient-id"
                value={newUser.patientId}
                onChange={(e) =>
                  setNewUser((p) => ({ ...p, patientId: e.target.value }))
                }
                placeholder="e.g. PT-1006"
                className="font-mono"
                required
              />
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="new-user-username" required>
                  Admin Username
                </Label>
                <Input
                  id="new-user-username"
                  value={newUser.username}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, username: e.target.value }))
                  }
                  placeholder="e.g. pharmacist2"
                  className="font-mono"
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="new-user-staff-id">Staff ID (optional)</Label>
                <Input
                  id="new-user-staff-id"
                  value={newUser.staffId}
                  onChange={(e) =>
                    setNewUser((p) => ({ ...p, staffId: e.target.value }))
                  }
                  placeholder="e.g. STAFF-02"
                  className="font-mono"
                />
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="new-user-name" required>
                Full Name
              </Label>
              <Input
                id="new-user-name"
                value={newUser.name}
                onChange={(e) =>
                  setNewUser((p) => ({ ...p, name: e.target.value }))
                }
                placeholder="Full name"
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="new-user-phone">Phone (optional)</Label>
              <Input
                id="new-user-phone"
                value={newUser.phone}
                onChange={(e) =>
                  setNewUser((p) => ({ ...p, phone: e.target.value }))
                }
                placeholder="Phone number"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="new-user-password" required>
              Initial Password / PIN (min 4 chars)
            </Label>
            <Input
              id="new-user-password"
              type="password"
              value={newUser.password}
              onChange={(e) =>
                setNewUser((p) => ({ ...p, password: e.target.value }))
              }
              placeholder="4+ characters"
              required
            />
          </div>
        </form>
      </Dialog>

      {/* Reset / Change Password Dialog */}
      <Dialog
        open={Boolean(resetTarget)}
        onOpenChange={(open) => !open && setResetTarget(null)}
        title={`Reset Password — ${resetTarget?.name || ""}`}
        description={
          resetTarget
            ? `Set a new password/PIN for ${resetTarget.role} account (${resetTarget.patientId || resetTarget.username}).`
            : ""
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setResetTarget(null)}
              disabled={resetting}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              form="admin-reset-pw-form"
              disabled={resetting}
            >
              <CheckCircle2 className="h-4 w-4" />
              {resetting ? "Updating…" : "Save New Password"}
            </Button>
          </>
        }
      >
        <form
          id="admin-reset-pw-form"
          onSubmit={handleResetPassword}
          className="space-y-4"
        >
          {resetError && <Alert variant="destructive" message={resetError} />}

          <div className="space-y-1.5">
            <Label htmlFor="reset-new-password" required>
              New Password / PIN (min 4 chars)
            </Label>
            <Input
              id="reset-new-password"
              type="password"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              placeholder="Enter new password or PIN"
              required
            />
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="reset-confirm-password" required>
              Confirm New Password
            </Label>
            <Input
              id="reset-confirm-password"
              type="password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              placeholder="Re-enter password"
              required
            />
          </div>
        </form>
      </Dialog>

      {/* Admin Patient / User Data Viewer & Editor Dialog */}
      <Dialog
        open={Boolean(detailTarget)}
        onOpenChange={(open) => !open && setDetailTarget(null)}
        className="max-w-3xl"
        title={`User & Patient Data — ${detailData?.user?.name || detailTarget?.name || ""}`}
        description={
          detailTarget
            ? `${detailTarget.role === "admin" ? "Admin / Staff" : "Patient"} · ${detailTarget.patientId || detailTarget.username}`
            : ""
        }
        footer={
          <>
            {detailTarget && detailTarget._id !== currentUser?._id && (
              <>
                <Button
                  type="button"
                  variant={detailData?.user?.blocked ? "secondary" : "outline"}
                  onClick={() =>
                    handleToggleBlock(detailData?.user || detailTarget)
                  }
                  disabled={blockingId === detailTarget._id}
                >
                  {detailData?.user?.blocked ? (
                    <>
                      <Unlock className="h-4 w-4" />
                      Unblock
                    </>
                  ) : (
                    <>
                      <Ban className="h-4 w-4" />
                      Block User
                    </>
                  )}
                </Button>
                <Button
                  type="button"
                  variant="destructive"
                  onClick={() => setDeleteTarget(detailData?.user || detailTarget)}
                >
                  <Trash2 className="h-4 w-4" />
                  Delete User
                </Button>
              </>
            )}
            {detailTarget && (
              <Button
                type="button"
                variant="outline"
                onClick={() => {
                  const u = detailData?.user || detailTarget;
                  setDetailTarget(null);
                  openResetModal(u);
                }}
              >
                <KeyRound className="h-4 w-4" />
                Reset Password
              </Button>
            )}
            <Button
              type="button"
              onClick={() => setDetailTarget(null)}
            >
              Close
            </Button>
          </>
        }
      >
        {detailLoading ? (
          <LoadingSkeleton rows={4} />
        ) : (
          <div className="space-y-5">
            {detailError && <Alert variant="destructive" message={detailError} />}

            {detailData?.user && (
              <div className="rounded-lg border border-border bg-muted/25 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-medium text-muted-foreground">
                    Account & Demographic Details
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setEditingDetail((v) => !v)}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {editingDetail ? "Cancel Edit" : "Edit Details"}
                  </Button>
                </div>

                {editingDetail ? (
                  <form
                    onSubmit={handleSaveDetailProfile}
                    className="space-y-3"
                  >
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1">
                        <Label htmlFor="admin-edit-name" required>
                          Full Name
                        </Label>
                        <Input
                          id="admin-edit-name"
                          value={detailForm.name}
                          onChange={(e) =>
                            setDetailForm((p) => ({ ...p, name: e.target.value }))
                          }
                          required
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="admin-edit-phone">Phone</Label>
                        <Input
                          id="admin-edit-phone"
                          value={detailForm.phone}
                          onChange={(e) =>
                            setDetailForm((p) => ({
                              ...p,
                              phone: e.target.value,
                            }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="admin-edit-age">Age</Label>
                        <Input
                          id="admin-edit-age"
                          type="number"
                          min={0}
                          max={130}
                          value={detailForm.age}
                          onChange={(e) =>
                            setDetailForm((p) => ({ ...p, age: e.target.value }))
                          }
                        />
                      </div>
                      <div className="space-y-1">
                        <Label htmlFor="admin-edit-gender">Gender</Label>
                        <Select
                          id="admin-edit-gender"
                          value={detailForm.gender}
                          onChange={(e) =>
                            setDetailForm((p) => ({
                              ...p,
                              gender: e.target.value,
                            }))
                          }
                        >
                          <option value="">Prefer not to say</option>
                          <option value="male">Male</option>
                          <option value="female">Female</option>
                          <option value="other">Other</option>
                        </Select>
                      </div>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor="admin-edit-address">
                        Village / Address
                      </Label>
                      <Input
                        id="admin-edit-address"
                        value={detailForm.address}
                        onChange={(e) =>
                          setDetailForm((p) => ({
                            ...p,
                            address: e.target.value,
                          }))
                        }
                      />
                    </div>
                    <div className="flex justify-end">
                      <Button type="submit" size="sm" disabled={savingDetail}>
                        {savingDetail ? "Saving" : "Save Details"}
                      </Button>
                    </div>
                  </form>
                ) : (
                  <dl className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-3">
                    <div>
                      <dt className="text-muted-foreground">Login ID</dt>
                      <dd className="mt-0.5 font-mono font-medium text-primary">
                        {detailData.user.patientId || detailData.user.username}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Phone</dt>
                      <dd className="mt-0.5 font-mono text-foreground">
                        {detailData.user.phone || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Age / Gender</dt>
                      <dd className="mt-0.5 text-foreground capitalize">
                        {detailData.user.age != null
                          ? `${detailData.user.age} yrs`
                          : "—"}
                        {detailData.user.gender
                          ? ` · ${detailData.user.gender}`
                          : ""}
                      </dd>
                    </div>
                    <div className="col-span-2">
                      <dt className="text-muted-foreground">Village / Address</dt>
                      <dd className="mt-0.5 text-foreground">
                        {detailData.user.address || "—"}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-muted-foreground">Created</dt>
                      <dd className="mt-0.5 font-mono text-muted-foreground">
                        {formatShortDate(detailData.user.createdAt)}
                      </dd>
                    </div>
                  </dl>
                )}
              </div>
            )}

            {detailData?.user?.role === "patient" && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-sm font-medium text-foreground">
                    Patient Prescription History ({detailData.prescriptions?.length || 0})
                  </h4>
                  <div className="flex items-center gap-3 font-mono text-xs text-muted-foreground tabular-nums">
                    <span>Open: {detailData.stats?.openWindowCount ?? 0}</span>
                    <span>Dispensed: {detailData.stats?.dispensedCount ?? 0}</span>
                    <span>Expired: {detailData.stats?.expiredCount ?? 0}</span>
                  </div>
                </div>

                {(detailData.prescriptions || []).length === 0 ? (
                  <p className="rounded-lg border border-border p-4 text-xs text-muted-foreground">
                    No prescriptions linked to {detailData.user.patientId} yet
                  </p>
                ) : (
                  <div className="space-y-3">
                    {detailData.prescriptions.map((rx) => (
                      <div
                        key={rx.prescriptionId}
                        className="rounded-lg border border-border bg-card p-3 space-y-2 text-xs"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-mono font-medium text-primary">
                              {rx.prescriptionId}
                            </span>
                            <StatusBadge status={rx.status} />
                            <WindowStatusBadge
                              windowStatus={rx.windowStatus}
                              windowRemainingMs={rx.windowRemainingMs}
                              windowExpiresAt={rx.windowExpiresAt}
                            />
                          </div>
                          <span className="font-mono text-muted-foreground">
                            {formatShortDate(rx.prescribedAt)}
                          </span>
                        </div>
                        <p className="text-foreground">
                          {rx.diagnosis || "Consultation"} · {rx.doctorName}
                        </p>
                        <div className="flex flex-wrap gap-1.5">
                          {(rx.items || []).map((it, idx) => (
                            <span
                              key={idx}
                              className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-2 py-0.5 font-mono"
                            >
                              {it.medicineName} {it.dosage}
                              {it.dosageUnit} × {it.quantity}
                            </span>
                          ))}
                        </div>
                        {rx.dispensingRecord && (
                          <p className="text-muted-foreground">
                            {rx.dispensingRecord.dispensedAt ? (
                              <>
                                {rx.dispensingRecord.fulfilmentLabel} by{" "}
                                <span className="font-mono">
                                  {rx.dispensingRecord.dispensedBy}
                                </span>{" "}
                                on {formatDateTime(rx.dispensingRecord.dispensedAt)}
                              </>
                            ) : (
                              <>
                                Match status: {rx.dispensingRecord.fulfilmentLabel || "Matched"} (pending collection)
                              </>
                            )}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            {(detailData?.recentActivities || []).length > 0 && (
              <div className="space-y-2">
                <h4 className="text-sm font-medium text-foreground">
                  Recent Account Activity
                </h4>
                <ul className="divide-y divide-border rounded-lg border border-border text-xs">
                  {detailData.recentActivities.map((act) => (
                    <li
                      key={act._id}
                      className="flex items-center justify-between gap-2 px-3 py-2"
                    >
                      <span className="text-foreground">{act.title}</span>
                      <span className="font-mono text-muted-foreground">
                        {formatDateTime(act.createdAt)}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </div>
        )}
      </Dialog>

      {/* Delete User Confirmation Dialog */}
      <Dialog
        open={Boolean(deleteTarget)}
        onOpenChange={(open) => !open && setDeleteTarget(null)}
        title="Delete User Account"
        description={
          deleteTarget
            ? `Permanently delete ${deleteTarget.name} (${deleteTarget.patientId || deleteTarget.username})? Active sessions and pending reset requests will be removed.`
            : ""
        }
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={() => setDeleteTarget(null)}
              disabled={deletingUser}
            >
              Cancel
            </Button>
            <Button
              id="confirm-delete-user-btn"
              type="button"
              variant="destructive"
              onClick={handleConfirmDelete}
              disabled={deletingUser}
            >
              <Trash2 className="h-4 w-4" />
              {deletingUser ? "Deleting" : "Confirm Delete"}
            </Button>
          </>
        }
      >
        <p className="text-sm text-muted-foreground">
          Existing dispensed audit records are preserved for clinic compliance, while login access for this user account is removed immediately.
        </p>
      </Dialog>
    </div>
  );
}
