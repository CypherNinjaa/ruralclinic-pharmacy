import { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  User,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import {
  adminResetUserPassword,
  createAdminUser,
  dismissPasswordResetRequest,
  listAdminUsers,
  listPasswordResetRequests,
} from "../lib/api.js";
import { formatDateTime } from "../lib/utils.js";
import { EmptyState } from "../components/shared/EmptyState.jsx";
import { LoadingSkeleton } from "../components/shared/LoadingSkeleton.jsx";
import { MetricStrip } from "../components/shared/MetricStrip.jsx";
import { PageHeader } from "../components/shared/PageHeader.jsx";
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
        subtitle="Create patient or admin accounts and reset forgotten passwords directly."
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
        <Card className="border-amber-300 bg-amber-50/40">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-base">
              <KeyRound className="h-4 w-4 text-amber-700" />
              Pending Password Reset Requests ({pendingResets.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="pt-4 space-y-2.5">
            {pendingResets.map((reqItem) => {
              const targetUser = users.find((u) => u._id === reqItem.userId);
              return (
                <div
                  key={reqItem._id}
                  className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-card p-3 sm:flex-row sm:items-center"
                >
                  <div className="space-y-0.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-sm text-foreground">
                        {reqItem.userName}
                      </span>
                      <Badge variant="outline" className="font-mono text-xs">
                        {reqItem.identifier}
                      </Badge>
                      <Badge
                        variant={
                          reqItem.userRole === "admin" ? "info" : "secondary"
                        }
                      >
                        {reqItem.userRole}
                      </Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      Requested: {formatDateTime(reqItem.createdAt)}
                      {reqItem.note ? ` · "${reqItem.note}"` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {targetUser && (
                      <Button
                        size="sm"
                        onClick={() => openResetModal(targetUser)}
                      >
                        <KeyRound className="h-3.5 w-3.5" />
                        Set New Password
                      </Button>
                    )}
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDismissRequest(reqItem._id)}
                    >
                      <X className="h-3.5 w-3.5" />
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
            placeholder="Search name, ID, phone…"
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
          description="Try clearing your filter or create a new patient or admin account."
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
                  <TableHead className="text-right">Access Action</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {filteredUsers.map((u) => {
                  const isSelf = currentUser?._id === u._id;
                  return (
                    <TableRow key={u._id}>
                      <TableCell>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold">{u.name}</span>
                          {isSelf && (
                            <Badge variant="outline" className="text-[10px]">
                              You
                            </Badge>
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
                      <TableCell className="font-mono text-xs">
                        {u.patientId || u.username}
                      </TableCell>
                      <TableCell className="text-xs text-muted-foreground">
                        {u.staffId || u.phone || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => openResetModal(u)}
                        >
                          <KeyRound className="h-3.5 w-3.5" />
                          Reset Password
                        </Button>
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
              placeholder="••••"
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
    </div>
  );
}
