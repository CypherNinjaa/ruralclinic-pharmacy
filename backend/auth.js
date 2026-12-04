import { randomBytes, scryptSync, timingSafeEqual } from "node:crypto";
import { Prescriptions, Sessions, Users, newId } from "./db.js";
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
    if (!user || user.blocked) {
      if (user?.blocked) await Sessions.remove(token);
      return next();
    }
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

export async function generateNextPatientId() {
  const [users, prescriptions] = await Promise.all([
    Users.all(),
    Prescriptions.all(),
  ]);
  let maxNum = 1005;
  for (const record of [...users, ...prescriptions]) {
    const match = String(record?.patientId || "")
      .toUpperCase()
      .match(/^PT-(\d+)$/);
    if (match) {
      const n = Number(match[1]);
      if (Number.isFinite(n) && n > maxNum) maxNum = n;
    }
  }
  let nextNum = maxNum + 1;
  while (await findUserByIdentifier("patient", `PT-${nextNum}`)) {
    nextNum += 1;
  }
  return `PT-${nextNum}`;
}

export async function registerPatientAccount({ patientId, name, phone, password }) {
  const cleanName = str(name, 100);
  const cleanPhone = str(phone, 30);
  const errors = [];

  if (cleanName.length < 2) {
    errors.push({
      field: "name",
      message: "Full name must be at least 2 characters.",
    });
  }
  if (!/^[0-9+\-\s()]{6,25}$/.test(cleanPhone)) {
    errors.push({
      field: "phone",
      message: "Valid phone number (6–25 characters) is required.",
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

  const existingPhone = await findUserByIdentifier("patient", cleanPhone);
  if (existingPhone) {
    return {
      conflict: `An account with phone number ${cleanPhone} already exists.`,
      user: null,
    };
  }

  let cleanPatientId = str(patientId, 50).toUpperCase();
  if (cleanPatientId) {
    const existingId = await findUserByIdentifier("patient", cleanPatientId);
    if (existingId) {
      return { conflict: `Patient account ${cleanPatientId} already exists.`, user: null };
    }
  } else {
    cleanPatientId = await generateNextPatientId();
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

export async function createUserByAdmin({
  role,
  username,
  patientId,
  staffId,
  name,
  phone,
  password,
}) {
  const cleanRole = norm(role);
  const cleanName = str(name, 100);
  const cleanPhone = str(phone, 30);
  const cleanPassword = String(password ?? "");
  const errors = [];

  if (!["patient", "admin"].includes(cleanRole)) {
    errors.push({ field: "role", message: "Role must be patient or admin." });
  }
  if (cleanName.length < 2) {
    errors.push({
      field: "name",
      message: "Full name must be at least 2 characters.",
    });
  }
  if (cleanPassword.length < 4) {
    errors.push({
      field: "password",
      message: "Password / PIN must be at least 4 characters.",
    });
  }

  let cleanPatientId = null;
  let cleanUsername = "";
  let cleanStaffId = null;

  if (cleanRole === "patient") {
    cleanPatientId = str(patientId || username, 50).toUpperCase();
    if (!/^[A-Za-z0-9-_]{3,50}$/.test(cleanPatientId)) {
      errors.push({
        field: "patientId",
        message: "Patient ID must be 3–50 letters, numbers, dashes, or underscores.",
      });
    }
    cleanUsername = cleanPatientId.toLowerCase();
  } else if (cleanRole === "admin") {
    cleanUsername = str(username, 50).toLowerCase();
    cleanStaffId = str(staffId, 40).toUpperCase() || null;
    if (!/^[a-z0-9-_.]{3,50}$/.test(cleanUsername)) {
      errors.push({
        field: "username",
        message: "Username must be 3–50 lowercase letters, numbers, dots, dashes, or underscores.",
      });
    }
  }

  if (errors.length > 0) {
    return { errors, user: null };
  }

  const allUsers = await Users.all();
  const conflictUser = allUsers.find((u) => {
    if (cleanPatientId && norm(u.patientId) === norm(cleanPatientId)) return true;
    if (cleanUsername && norm(u.username) === norm(cleanUsername)) return true;
    if (cleanStaffId && norm(u.staffId) === norm(cleanStaffId)) return true;
    return false;
  });
  if (conflictUser) {
    return {
      conflict: "An account with this ID or username already exists.",
      user: null,
    };
  }

  const ts = new Date().toISOString();
  const id =
    cleanRole === "admin"
      ? `admin-${cleanUsername}-${newId().slice(0, 6)}`
      : `patient-${cleanPatientId}-${newId().slice(0, 6)}`;

  const saved = await Users.save(id, {
    _id: id,
    role: cleanRole,
    username: cleanUsername,
    name: cleanName,
    patientId: cleanPatientId,
    staffId: cleanStaffId,
    phone: cleanPhone,
    passwordHash: hashPassword(cleanPassword),
    createdAt: ts,
    updatedAt: ts,
  });

  return { errors: [], user: sanitizeUser(saved) };
}

export async function updateUserPassword(userId, newPassword, exceptToken = null) {
  const existing = await Users.get(userId);
  if (!existing) {
    return { notFound: true };
  }
  const cleanPass = String(newPassword ?? "");
  if (cleanPass.length < 4) {
    return {
      errors: [
        {
          field: "newPassword",
          message: "New password / PIN must be at least 4 characters.",
        },
      ],
    };
  }

  const updated = await Users.save(existing._id, {
    ...existing,
    passwordHash: hashPassword(cleanPass),
    updatedAt: new Date().toISOString(),
  });

  const allSessions = await Sessions.all();
  await Promise.all(
    allSessions
      .filter((s) => s.userId === existing._id && s._id !== exceptToken)
      .map((s) => Sessions.remove(s._id)),
  );

  return { user: sanitizeUser(updated), errors: [] };
}

export async function updateUserProfile(
  userId,
  { name, phone, age, gender, address },
) {
  const existing = await Users.get(userId);
  if (!existing) return { notFound: true };

  const cleanName = str(name ?? existing.name, 100);
  const cleanPhone =
    phone !== undefined ? str(phone, 30) : str(existing.phone || "", 30);
  const cleanGender =
    gender !== undefined ? norm(gender) : norm(existing.gender || "");
  const cleanAddress =
    address !== undefined
      ? str(address, 200)
      : str(existing.address || "", 200);

  let cleanAge = existing.age ?? null;
  if (age !== undefined) {
    if (age === "" || age === null) {
      cleanAge = null;
    } else {
      const parsedAge = Number(age);
      cleanAge = Number.isNaN(parsedAge) ? NaN : parsedAge;
    }
  }

  const errors = [];
  if (cleanName.length < 2) {
    errors.push({
      field: "name",
      message: "Full name must be at least 2 characters.",
    });
  }
  if (cleanPhone && !/^[0-9+\-\s()]{6,25}$/.test(cleanPhone)) {
    errors.push({
      field: "phone",
      message: "Phone number must be 6–25 digits or phone characters.",
    });
  }
  if (
    cleanAge !== null &&
    (!Number.isInteger(cleanAge) || cleanAge < 0 || cleanAge > 130)
  ) {
    errors.push({
      field: "age",
      message: "Age must be a whole number between 0 and 130.",
    });
  }
  if (cleanGender && !["male", "female", "other"].includes(cleanGender)) {
    errors.push({
      field: "gender",
      message: "Gender must be male, female, or other.",
    });
  }

  if (errors.length > 0) {
    return { errors };
  }

  if (cleanPhone) {
    const allUsers = await Users.all();
    const conflictPhone = allUsers.find(
      (u) =>
        u._id !== existing._id &&
        u.role === existing.role &&
        norm(u.phone) === norm(cleanPhone),
    );
    if (conflictPhone) {
      return {
        conflict: `Phone number ${cleanPhone} is already linked to another account.`,
      };
    }
  }

  const saved = await Users.save(existing._id, {
    ...existing,
    name: cleanName,
    phone: cleanPhone,
    age: cleanAge,
    gender: cleanGender || "",
    address: cleanAddress,
    updatedAt: new Date().toISOString(),
  });

  return { errors: [], user: sanitizeUser(saved) };
}

export async function setUserBlocked(userId, blocked) {
  const existing = await Users.get(userId);
  if (!existing) return { notFound: true };

  const isBlocked = Boolean(blocked);
  const ts = new Date().toISOString();
  const updated = await Users.save(existing._id, {
    ...existing,
    blocked: isBlocked,
    blockedAt: isBlocked ? ts : null,
    updatedAt: ts,
  });

  if (isBlocked) {
    const allSessions = await Sessions.all();
    await Promise.all(
      allSessions
        .filter((s) => s.userId === existing._id)
        .map((s) => Sessions.remove(s._id)),
    );
  }

  return { user: sanitizeUser(updated) };
}

export async function deleteUserAccount(userId) {
  const existing = await Users.get(userId);
  if (!existing) return { notFound: true };

  await Users.remove(existing._id);
  const allSessions = await Sessions.all();
  await Promise.all(
    allSessions
      .filter((s) => s.userId === existing._id)
      .map((s) => Sessions.remove(s._id)),
  );
  return { deletedUser: sanitizeUser(existing) };
}
