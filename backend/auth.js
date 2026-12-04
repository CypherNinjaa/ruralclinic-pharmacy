import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { Sessions, Users, newId } from "./db.js";
import { norm, str } from "./validators.js";

const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export function hashPassword(password) {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(String(password), salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function verifyPassword(password, stored) {
  const parts = String(stored || "").split(":");
  if (parts.length !== 2) return false;
  const [salt, hex] = parts;
  try {
    const derived = scryptSync(String(password), salt, 64);
    const expected = Buffer.from(hex, "hex");
    return (
      derived.length === expected.length && timingSafeEqual(derived, expected)
    );
  } catch {
    return false;
  }
}

export function sanitizeUser(user) {
  if (!user) return null;
  const { passwordHash: _ignored, ...safe } = user;
  return safe;
}

export async function seedUsers() {
  if ((await Users.count()) > 0) return false;
  const ts = new Date().toISOString();

  await Users.save("admin-1", {
    _id: "admin-1",
    role: "admin",
    username: "admin",
    name: "Dr. Anita Sharma",
    staffId: "STAFF-01",
    patientId: null,
    phone: "",
    passwordHash: hashPassword("admin123"),
    createdAt: ts,
    updatedAt: ts,
  });

  const demoPatients = [
    ["PT-1001", "Ramesh Kumar", "9800001001"],
    ["PT-1002", "Lakshmi Devi", "9800001002"],
    ["PT-1003", "Suresh Patel", "9800001003"],
    ["PT-1004", "Priya Reddy", "9800001004"],
    ["PT-1005", "Mohan Singh", "9800001005"],
  ];

  for (const [patientId, name, phone] of demoPatients) {
    const id = `patient-${patientId}`;
    await Users.save(id, {
      _id: id,
      role: "patient",
      username: patientId.toLowerCase(),
      name,
      patientId,
      phone,
      staffId: null,
      passwordHash: hashPassword("1234"),
      createdAt: ts,
      updatedAt: ts,
    });
  }

  console.log("Seeded default admin (admin/admin123) and 5 demo patients (PT-1001..PT-1005 / 1234)");
  return true;
}

export async function findUserByIdentifier(role, identifier) {
  const key = norm(identifier);
  if (!key) return null;
  const all = await Users.all();
  return (
    all.find((u) => {
      if (role && u.role !== role) return false;
      return (
        norm(u.username) === key ||
        norm(u.patientId) === key ||
        norm(u.phone) === key ||
        norm(u.staffId) === key
      );
    }) || null
  );
}

export async function createSession(user) {
  const token = randomBytes(32).toString("hex");
  const createdAt = new Date().toISOString();
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS).toISOString();

  await Sessions.save(token, {
    _id: token,
    token,
    userId: user._id,
    role: user.role,
    patientId: user.patientId || null,
    createdAt,
    expiresAt,
  });

  return { token, expiresAt };
}

export async function revokeSession(token) {
  if (!token) return false;
  return Sessions.remove(token);
}

export async function attachAuth(req, res, next) {
  const authHeader = req.get("authorization") || "";
  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) return next();

  const token = str(match[1], 200);
  if (!token) return next();

  try {
    const session = await Sessions.get(token);
    if (!session) return next();
    if (Date.parse(session.expiresAt) <= Date.now()) {
      await Sessions.remove(token);
      return next();
    }
    const user = await Users.get(session.userId);
    if (!user) return next();
    req.authToken = token;
    req.user = sanitizeUser(user);
  } catch {
    // ignore invalid lookup errors
  }
  return next();
}

export function requireAuth(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }
  return next();
}

export function requireAdmin(req, res, next) {
  if (!req.user) {
    return res.status(401).json({
      success: false,
      message: "Authentication required. Please log in.",
    });
  }
  if (req.user.role !== "admin") {
    return res.status(403).json({
      success: false,
      message: "Admin / pharmacist access required.",
    });
  }
  return next();
}

export async function registerPatientAccount({ patientId, name, phone, password }) {
  const cleanPatientId = str(patientId, 50).toUpperCase();
  const cleanName = str(name, 100);
  const cleanPhone = str(phone, 30);
  const errors = [];

  if (!/^[A-Za-z0-9-_]{3,50}$/.test(cleanPatientId)) {
    errors.push({
      field: "patientId",
      message: "Patient ID must be 3–50 letters, numbers, dashes, or underscores.",
    });
  }
  if (cleanName.length < 2) {
    errors.push({
      field: "name",
      message: "Full name must be at least 2 characters.",
    });
  }
  if (String(password ?? "").length < 4) {
    errors.push({
      field: "password",
      message: "Password / PIN must be at least 4 characters.",
    });
  }

  if (errors.length > 0) {
    return { errors, user: null };
  }

  const existing = await findUserByIdentifier("patient", cleanPatientId);
  if (existing) {
    return { conflict: `Patient account ${cleanPatientId} already exists.`, user: null };
  }

  const id = `patient-${cleanPatientId}-${newId().slice(0, 6)}`;
  const ts = new Date().toISOString();
  const user = await Users.save(id, {
    _id: id,
    role: "patient",
    username: cleanPatientId.toLowerCase(),
    name: cleanName,
    patientId: cleanPatientId,
    phone: cleanPhone,
    staffId: null,
    passwordHash: hashPassword(password),
    createdAt: ts,
    updatedAt: ts,
  });

  return { errors: [], user: sanitizeUser(user) };
}
