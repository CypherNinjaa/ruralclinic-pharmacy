const BASE_URL = import.meta.env.VITE_API_URL || "/api";

async function request(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, {
    headers: { "Content-Type": "application/json", ...options.headers },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.message || `Request failed (${res.status})`);
    err.status = res.status;
    err.errors = data.errors || [];
    throw err;
  }
  return data;
}

export const getHealth = () => request("/health");
export const getDashboardSummary = () => request("/dashboard/summary");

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

export const deletePrescription = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}`, { method: "DELETE" });

export const matchPrescription = (id) =>
  request(`/prescriptions/${encodeURIComponent(id)}/match`, { method: "POST" });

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
