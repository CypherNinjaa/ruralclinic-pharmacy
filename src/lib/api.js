const BASE_URL = import.meta.env.VITE_API_URL || "/api";
const TOKEN_KEY = "clinic_auth_token";
const USER_KEY = "clinic_auth_user";

export function getAuthToken() {
  return localStorage.getItem(TOKEN_KEY) || "";
}

export function getStoredUser() {
  try {
    const raw = localStorage.getItem(USER_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

export function setAuthSession(token, user) {
  if (token) localStorage.setItem(TOKEN_KEY, token);
  if (user) localStorage.setItem(USER_KEY, JSON.stringify(user));
}

export function clearAuthSession() {
  localStorage.removeItem(TOKEN_KEY);
  localStorage.removeItem(USER_KEY);
}

async function request(path, options = {}) {
  const token = getAuthToken();
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options.headers,
    },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && !path.startsWith("/auth/")) {
      clearAuthSession();
      window.dispatchEvent(new Event("clinic-auth-expired"));
    }
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.errors = data.errors || [];
    throw err;
  }
  return data;
}

export const getHealth = () => request("/health");
export const getDashboardSummary = () => request("/dashboard/summary");

// Auth
export const loginUser = (payload) =>
  request("/auth/login", { method: "POST", body: JSON.stringify(payload) });

export const registerPatient = (payload) =>
  request("/auth/register", { method: "POST", body: JSON.stringify(payload) });

export const getCurrentUser = () => request("/auth/me");

export const updateMyProfile = (payload) =>
  request("/auth/profile", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const changeMyPassword = (payload) =>
  request("/auth/password", {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const logoutUser = () =>
  request("/auth/logout", { method: "POST" }).catch(() => {});

export const requestPasswordReset = (payload) =>
  request("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify(payload),
  });

// Admin User & Password Management
export const listAdminUsers = ({ role, search } = {}) => {
  const q = new URLSearchParams();
  if (role && role !== "all") q.set("role", role);
  if (search) q.set("search", search);
  const qs = q.toString();
  return request(`/admin/users${qs ? `?${qs}` : ""}`);
};

export const createAdminUser = (payload) =>
  request("/admin/users", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const adminResetUserPassword = (userId, newPassword) =>
  request(`/admin/users/${encodeURIComponent(userId)}/password`, {
    method: "PUT",
    body: JSON.stringify({ newPassword }),
  });

export const getAdminUserDetails = (userId) =>
  request(`/admin/users/${encodeURIComponent(userId)}/details`);

export const adminUpdateUserProfile = (userId, payload) =>
  request(`/admin/users/${encodeURIComponent(userId)}/profile`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const adminToggleBlockUser = (userId, blocked) =>
  request(`/admin/users/${encodeURIComponent(userId)}/block`, {
    method: "PUT",
    body: JSON.stringify({ blocked }),
  });

export const adminDeleteUser = (userId) =>
  request(`/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
  });

export const listDispensedPatients = ({ search } = {}) => {
  const q = new URLSearchParams();
  if (search) q.set("search", search);
  const qs = q.toString();
  return request(`/admin/dispensed-patients${qs ? `?${qs}` : ""}`);
};

export const listPasswordResetRequests = () => request("/admin/reset-requests");

export const dismissPasswordResetRequest = (id) =>
  request(`/admin/reset-requests/${encodeURIComponent(id)}/dismiss`, {
    method: "PUT",
  });

// Patient Portal
export const getPatientDashboard = (patientId) =>
  request(
    `/patient/dashboard${patientId ? `?patientId=${encodeURIComponent(patientId)}` : ""}`,
  );

export const getPatientHistory = ({ status, search, page = 1, limit = 50 } = {}) => {
  const q = new URLSearchParams({ page, limit });
  if (status && status !== "all") q.set("status", status);
  if (search) q.set("search", search);
  return request(`/patient/history?${q}`);
};

// Web Push Notifications
export const getVapidPublicKey = () => request("/push/vapid-public-key");

export const subscribePush = (subscription, deviceLabel = "") =>
  request("/push/subscribe", {
    method: "POST",
    body: JSON.stringify({ subscription, deviceLabel }),
  });

export const unsubscribePush = (endpoint) =>
  request("/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint }),
  });

export const sendTestPush = () =>
  request("/push/test", { method: "POST" });

export const sendStockSummaryPush = () =>
  request("/alerts/push-summary", { method: "POST" });

// Prescriptions
export const listPrescriptions = ({
  status,
  search,
  page = 1,
  limit = 50,
} = {}) => {
  const q = new URLSearchParams({ page, limit });
  if (status) q.set("status", status);
  if (search) q.set("search", search);
  return request(`/prescriptions?${q}`);
};

export const createPrescription = (payload) =>
  request("/prescriptions", {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const getPrescription = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}`);

export const updatePrescription = (id, payload) =>
  request(`/prescriptions/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const appendPrescriptionItems = (id, payload) =>
  request(`/prescriptions/${encodeURIComponent(id)}/append`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const reopenPrescriptionWindow = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}/reopen-window`, {
    method: "POST",
  });

export const deletePrescription = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}`, { method: "DELETE" });

export const matchPrescription = (id, options = {}) =>
  request(`/prescriptions/${encodeURIComponent(id)}/match`, {
    method: "POST",
    body: JSON.stringify(options),
  });

export const getDispensingRecord = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}/record`);

export const dispensePrescription = (id, payload) =>
  request(`/prescriptions/${encodeURIComponent(id)}/dispense`, {
    method: "POST",
    body: JSON.stringify(payload),
  });

export const listDispensingLogs = ({
  status,
  search,
  date,
  page = 1,
  limit = 50,
} = {}) => {
  const q = new URLSearchParams({ page, limit });
  if (status && status !== "all") q.set("status", status);
  if (search) q.set("search", search);
  if (date) q.set("date", date);
  return request(`/dispensing/logs?${q}`);
};

// Inventory
export const listInventory = ({
  page = 1,
  limit = 100,
  search,
  form,
  lowStock,
  outOfStock,
} = {}) => {
  const q = new URLSearchParams({ page, limit });
  if (search) q.set("search", search);
  if (form) q.set("form", form);
  if (lowStock) q.set("lowStock", "true");
  if (outOfStock) q.set("outOfStock", "true");
  return request(`/inventory?${q}`);
};

export const addInventoryItem = (payload) =>
  request("/inventory", { method: "POST", body: JSON.stringify(payload) });

export const updateInventoryItem = (id, payload) =>
  request(`/inventory/${encodeURIComponent(id)}`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const updateReorderThreshold = (id, threshold) =>
  request(`/inventory/${encodeURIComponent(id)}/threshold`, {
    method: "PUT",
    body: JSON.stringify({ threshold }),
  });

export const restockInventoryItem = (id, payload) =>
  request(`/inventory/${encodeURIComponent(id)}/restock`, {
    method: "PUT",
    body: JSON.stringify(payload),
  });

export const deleteInventoryItem = (id) =>
  request(`/inventory/${encodeURIComponent(id)}`, { method: "DELETE" });

// Alerts
export const getActiveStockAlerts = () =>
  request("/prescriptions/alerts/inventory");

export const getAlertLogs = ({
  resolved,
  severity,
  alertType,
  page = 1,
  limit = 50,
} = {}) => {
  const q = new URLSearchParams({ page, limit });
  if (resolved !== undefined && resolved !== "all") q.set("resolved", resolved);
  if (severity) q.set("severity", severity);
  if (alertType) q.set("alertType", alertType);
  return request(`/alerts/log?${q}`);
};

export const resolveAlert = (id) =>
  request(`/alerts/log/${encodeURIComponent(id)}/resolve`, { method: "PUT" });

export const updateAlertChannel = (id, { channel, status, error } = {}) =>
  request(`/alerts/log/${encodeURIComponent(id)}/channel`, {
    method: "PUT",
    body: JSON.stringify({ channel, status, error }),
  });
