import { useState } from "react";
import { useTranslation } from "react-i18next";
import {
  Cross,
  KeyRound,
  LogIn,
  ShieldCheck,
  User,
  UserPlus,
} from "lucide-react";
import {
  loginUser,
  registerPatient,
  requestPasswordReset,
} from "../lib/api.js";
import { LanguageSwitcher } from "../components/layout/AppShell.jsx";
import { Alert } from "../components/ui/alert.jsx";
import { Button } from "../components/ui/button.jsx";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "../components/ui/card.jsx";
import { Input } from "../components/ui/input.jsx";
import { Label } from "../components/ui/label.jsx";
import { TabsList, TabsTrigger } from "../components/ui/tabs.jsx";

export function LoginPage({ onLoginSuccess, dbInfo }) {
  const { t } = useTranslation();
  const [mode, setMode] = useState("patient"); // "patient" | "admin" | "register"
  const [identifier, setIdentifier] = useState("");
  const [password, setPassword] = useState("");

  const [regName, setRegName] = useState("");
  const [regPhone, setRegPhone] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [registeredAccount, setRegisteredAccount] = useState(null);

  const [forgotRole, setForgotRole] = useState("patient");
  const [forgotIdentifier, setForgotIdentifier] = useState("");
  const [forgotNote, setForgotNote] = useState("");
  const [forgotSuccess, setForgotSuccess] = useState(null);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [errorDetails, setErrorDetails] = useState([]);
  const [fieldErrors, setFieldErrors] = useState({});

  const clearErrors = () => {
    setError(null);
    setErrorDetails([]);
    setFieldErrors({});
  };

  const performLogin = async (role, id, pass) => {
    setBusy(true);
    clearErrors();
    try {
      const res = await loginUser({ role, identifier: id, password: pass });
      onLoginSuccess(res.data.token, res.data.user);
    } catch (err) {
      setError(err.message || "Invalid login credentials.");
      setErrorDetails(err.errors || []);
    } finally {
      setBusy(false);
    }
  };

  const handleLoginSubmit = async (e) => {
    e.preventDefault();
    await performLogin(mode === "admin" ? "admin" : "patient", identifier, password);
  };

  const handleRegisterSubmit = async (e) => {
    e.preventDefault();
    clearErrors();
    setRegisteredAccount(null);

    const localErrors = [];
    if (regName.trim().length < 2) {
      localErrors.push({
        field: "name",
        message: "Full name must be at least 2 characters.",
      });
    }
    if (!/^[0-9+\-\s()]{6,25}$/.test(regPhone.trim())) {
      localErrors.push({
        field: "phone",
        message: "Valid phone number (6–25 digits) is required.",
      });
    }
    if (String(regPassword).length < 4) {
      localErrors.push({
        field: "password",
        message: "PIN / Password must be at least 4 characters.",
      });
    }

    if (localErrors.length > 0) {
      const map = {};
      localErrors.forEach((it) => {
        map[it.field] = it.message;
      });
      setFieldErrors(map);
      setErrorDetails(localErrors);
      setError(localErrors.map((it) => it.message).join(" "));
      return;
    }

    setBusy(true);
    try {
      const res = await registerPatient({
        name: regName.trim(),
        phone: regPhone.trim(),
        password: regPassword,
      });
      setRegisteredAccount({
        token: res.data.token,
        user: res.data.user,
      });
      setRegName("");
      setRegPhone("");
      setRegPassword("");
    } catch (err) {
      const serverErrs = err.errors || [];
      const map = {};
      serverErrs.forEach((it) => {
        if (it.field) map[it.field] = it.message;
      });
      setFieldErrors(map);
      setErrorDetails(serverErrs);
      setError(
        serverErrs.length > 0
          ? serverErrs.map((it) => it.message).join(" ")
          : err.message || "Could not create account. Please check your details.",
      );
    } finally {
      setBusy(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    clearErrors();
    setForgotSuccess(null);
    setRegisteredAccount(null);
  };

  const handleForgotSubmit = async (e) => {
    e.preventDefault();
    setBusy(true);
    clearErrors();
    setForgotSuccess(null);
    try {
      const res = await requestPasswordReset({
        role: forgotRole,
        identifier: forgotIdentifier,
        note: forgotNote,
      });
      setForgotSuccess(
        res.message ||
          "Password reset request sent to Clinic Admin. Contact the on-duty pharmacist/admin to get your new password.",
      );
      setForgotNote("");
    } catch (err) {
      setError(err.message || "Could not submit reset request.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-background text-foreground flex flex-col">
      <header className="border-b border-border bg-card px-4 py-3 sm:px-8">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Cross className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h1 className="text-[15px] font-medium text-foreground">
                {t("app.title")}
              </h1>
              <p className="text-xs text-muted-foreground">
                {t("app.subtitle")}
              </p>
            </div>
          </div>
          <div className="flex items-center gap-3">
            {dbInfo?.db && (
              <span className="hidden sm:inline-flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-600" aria-hidden="true" />
                {dbInfo.db === "mongodb" ? "MongoDB" : "SQLite"}
              </span>
            )}
            <LanguageSwitcher compact />
          </div>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-4 py-8">
        <div className="w-full max-w-4xl grid grid-cols-1 gap-6 lg:grid-cols-12 items-stretch">
          {/* Left Clinic Information Column */}
          <Card className="lg:col-span-5 overflow-hidden flex flex-col justify-between">
            <div>
              <img
                src="/clinic-hero-banner.jpg"
                alt="RuralClinic Pharmacy counter"
                className="h-44 w-full object-cover border-b border-border"
              />
              <CardHeader>
                <CardTitle className="text-lg">
                  Clinic Pharmacy Portal
                </CardTitle>
                <CardDescription>
                  Track your 3-day prescription window, prescription history, and shelf stock availability, or sign in as Pharmacist to manage dispensing and stock alerts
                </CardDescription>
              </CardHeader>
            </div>
            <CardContent className="space-y-2.5 pt-2">
              <p className="text-xs font-medium text-muted-foreground">
                Demo accounts
              </p>
              <div className="grid grid-cols-1 gap-2">
                <Button
                  type="button"
                  variant="outline"
                  className="justify-between"
                  disabled={busy}
                  onClick={() => performLogin("patient", "PT-1003", "1234")}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="truncate">Patient Demo (Suresh · PT-1003)</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    1234
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  className="justify-between"
                  disabled={busy}
                  onClick={() => performLogin("patient", "PT-1001", "1234")}
                >
                  <span className="inline-flex min-w-0 items-center gap-2">
                    <User className="h-4 w-4 text-muted-foreground" />
                    <span className="truncate">History Demo (Ramesh · PT-1001)</span>
                  </span>
                  <span className="shrink-0 font-mono text-xs text-muted-foreground tabular-nums">
                    1234
                  </span>
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="justify-between"
                  disabled={busy}
                  onClick={() => performLogin("admin", "admin", "admin123")}
                >
                  <span className="inline-flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 text-muted-foreground" />
                    Admin / Pharmacist Demo
                  </span>
                  <span className="font-mono text-xs text-muted-foreground tabular-nums">
                    admin123
                  </span>
                </Button>
              </div>
            </CardContent>
          </Card>

          {/* Right Sign-in Form */}
          <Card className="lg:col-span-7 flex flex-col justify-center">
            <CardHeader className="border-b border-border space-y-3">
              <TabsList className="w-full">
                <TabsTrigger
                  id="login-tab-patient"
                  active={mode === "patient"}
                  onClick={() => switchMode("patient")}
                  className="flex-1 justify-center"
                >
                  <User className="h-3.5 w-3.5" />
                  Patient Login
                </TabsTrigger>
                <TabsTrigger
                  id="login-tab-admin"
                  active={mode === "admin"}
                  onClick={() => switchMode("admin")}
                  className="flex-1 justify-center"
                >
                  <ShieldCheck className="h-3.5 w-3.5" />
                  Admin Login
                </TabsTrigger>
                <TabsTrigger
                  id="login-tab-register"
                  active={mode === "register"}
                  onClick={() => switchMode("register")}
                  className="flex-1 justify-center"
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Register
                </TabsTrigger>
              </TabsList>
              <div>
                <CardTitle>
                  {mode === "admin"
                    ? "Admin & Pharmacist Sign In"
                    : mode === "register"
                      ? "New Patient Registration"
                      : mode === "forgot"
                        ? "Password Recovery (Admin Reset)"
                        : "Patient Portal Sign In"}
                </CardTitle>
                <CardDescription>
                  {mode === "admin"
                    ? "Manage dispensing, prescription append, inventory, and stock alerts"
                    : mode === "register"
                      ? "Enter your details — your Patient ID is generated automatically"
                      : mode === "forgot"
                        ? "Send a reset request to your Clinic Admin / Pharmacist to set a new password"
                        : "Enter your Patient ID or phone number and PIN"}
                </CardDescription>
              </div>
            </CardHeader>

            <CardContent className="pt-5 space-y-4">
              {error && (
                <Alert
                  variant="destructive"
                  message={error}
                  errors={errorDetails}
                />
              )}
              {forgotSuccess && (
                <Alert
                  variant="success"
                  title="Reset Request Submitted"
                  message={forgotSuccess}
                />
              )}

              {mode === "forgot" ? (
                <form onSubmit={handleForgotSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="forgot-identifier" required>
                      Patient ID, Phone, or Admin Username
                    </Label>
                    <Input
                      id="forgot-identifier"
                      value={forgotIdentifier}
                      onChange={(e) => setForgotIdentifier(e.target.value)}
                      placeholder="PT-1003 or admin"
                      className="font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label htmlFor="forgot-note">Note for Clinic Admin (optional)</Label>
                    <Input
                      id="forgot-note"
                      value={forgotNote}
                      onChange={(e) => setForgotNote(e.target.value)}
                      placeholder="Waiting at pharmacy counter"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => switchMode(forgotRole)}
                      disabled={busy}
                    >
                      Back to Sign In
                    </Button>
                    <Button
                      id="forgot-submit-btn"
                      type="submit"
                      disabled={busy}
                    >
                      <KeyRound className="h-4 w-4" />
                      {busy ? "Sending Request" : "Request Admin Password Reset"}
                    </Button>
                  </div>
                </form>
              ) : mode === "register" ? (
                registeredAccount ? (
                  <div className="space-y-4">
                    <Alert
                      variant="success"
                      title="Account Created"
                      message={`Welcome, ${registeredAccount.user.name}. Your Patient ID has been generated automatically.`}
                    />
                    <div className="rounded-lg border border-border bg-muted/40 p-4 space-y-1.5">
                      <p className="text-xs text-muted-foreground">
                        Generated Patient ID
                      </p>
                      <p
                        id="generated-patient-id"
                        className="font-mono text-2xl font-medium text-primary tabular-nums"
                      >
                        {registeredAccount.user.patientId}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        Use <span className="font-mono">{registeredAccount.user.patientId}</span> or phone{" "}
                        <span className="font-mono">{registeredAccount.user.phone}</span> with your password to sign in anytime
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <Button
                        type="button"
                        variant="outline"
                        onClick={() => {
                          setIdentifier(registeredAccount.user.patientId);
                          setPassword("");
                          switchMode("patient");
                        }}
                      >
                        Go to Sign In
                      </Button>
                      <Button
                        id="continue-to-dashboard-btn"
                        type="button"
                        onClick={() =>
                          onLoginSuccess(
                            registeredAccount.token,
                            registeredAccount.user,
                          )
                        }
                      >
                        <LogIn className="h-4 w-4" />
                        Continue to Patient Dashboard
                      </Button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleRegisterSubmit}
                    className="space-y-4"
                    noValidate
                  >
                    <div className="space-y-1.5">
                      <Label htmlFor="reg-name" required>
                        Full Name
                      </Label>
                      <Input
                        id="reg-name"
                        value={regName}
                        error={Boolean(fieldErrors.name)}
                        onChange={(e) => {
                          setRegName(e.target.value);
                          setFieldErrors((p) => ({ ...p, name: undefined }));
                        }}
                        placeholder="Patient full name"
                        required
                      />
                      {fieldErrors.name && (
                        <p className="text-xs text-destructive">
                          {fieldErrors.name}
                        </p>
                      )}
                    </div>
                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-phone" required>
                          Phone Number
                        </Label>
                        <Input
                          id="reg-phone"
                          value={regPhone}
                          error={Boolean(fieldErrors.phone)}
                          onChange={(e) => {
                            setRegPhone(e.target.value);
                            setFieldErrors((p) => ({ ...p, phone: undefined }));
                          }}
                          placeholder="9800001006"
                          required
                        />
                        {fieldErrors.phone && (
                          <p className="text-xs text-destructive">
                            {fieldErrors.phone}
                          </p>
                        )}
                      </div>
                      <div className="space-y-1.5">
                        <Label htmlFor="reg-password" required>
                          PIN / Password (min 4 chars)
                        </Label>
                        <Input
                          id="reg-password"
                          type="password"
                          value={regPassword}
                          error={Boolean(fieldErrors.password)}
                          onChange={(e) => {
                            setRegPassword(e.target.value);
                            setFieldErrors((p) => ({
                              ...p,
                              password: undefined,
                            }));
                          }}
                          placeholder="4+ characters"
                          required
                        />
                        {fieldErrors.password && (
                          <p className="text-xs text-destructive">
                            {fieldErrors.password}
                          </p>
                        )}
                      </div>
                    </div>
                    <Button
                      id="register-submit-btn"
                      type="submit"
                      className="w-full"
                      disabled={busy}
                    >
                      <UserPlus className="h-4 w-4" />
                      {busy ? "Creating Account" : "Create Patient Account"}
                    </Button>
                  </form>
                )
              ) : (
                <form onSubmit={handleLoginSubmit} className="space-y-4">
                  <div className="space-y-1.5">
                    <Label htmlFor="login-identifier" required>
                      {mode === "admin"
                        ? "Admin Username or Staff ID"
                        : "Patient ID or Phone"}
                    </Label>
                    <Input
                      id="login-identifier"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder={
                        mode === "admin" ? "admin" : "PT-1003"
                      }
                      className="font-mono"
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <Label htmlFor="login-password" required>
                        {mode === "admin" ? "Password" : "PIN / Password"}
                      </Label>
                      <button
                        id="forgot-password-link"
                        type="button"
                        onClick={() => {
                          setForgotRole(mode === "admin" ? "admin" : "patient");
                          setForgotIdentifier(identifier);
                          switchMode("forgot");
                        }}
                        className="text-xs font-medium text-primary hover:underline cursor-pointer"
                      >
                        Forgot password?
                      </button>
                    </div>
                    <Input
                      id="login-password"
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === "admin" ? "admin123" : "1234"}
                      required
                    />
                  </div>
                  <Button
                    id="login-submit-btn"
                    type="submit"
                    className="w-full"
                    disabled={busy}
                  >
                    <LogIn className="h-4 w-4" />
                    {busy
                      ? "Signing in…"
                      : mode === "admin"
                        ? "Sign In as Admin"
                        : "Sign In as Patient"}
                  </Button>
                </form>
              )}
            </CardContent>
          </Card>
        </div>
      </main>
    </div>
  );
}
