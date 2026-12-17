import crypto from "node:crypto";
import express from "express";
import { ObjectId } from "mongodb";
import { client, db } from "./connection.js";
import otpRoutes from "./otp.js";

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "10kb" }));

const PORT = process.env.PORT || 3001;
const users = db.collection("users");
const reports = db.collection("reports");
const supportRequests = db.collection("supportRequests");
const clientState = db.collection("clientState");
const locations = db.collection("locations");
const locationHistory = db.collection("locationHistory"); // every GPS update, never deleted
const busLastSeen = db.collection("busLastSeen"); // permanent last-known GPS per bus (admin panel only)
const adminAccounts = db.collection("adminAccounts");
const adminBuses = db.collection("adminBuses");

const getBusConfig = async (code) => {
  const saved = await adminBuses.findOne({ code });
  if (saved) return saved.isActive === false ? null : { ...(BUSES[code] || {}), ...saved };
  return BUSES[code] || null;
};

const clientId = (req, res) => {
  const id = String(req.get("X-Client-Id") || "");
  if (!/^[A-Za-z0-9_-]{8,100}$/.test(id)) {
    res.status(400).json({ error: "A valid client id is required." });
    return null;
  }
  return id;
};

// Stop coordinates are representative points, so GPS-based ETAs are approximate and not traffic-aware.
const BUSES = {
  "482913": { name: "KSRTC Fast Passenger", route: "Ettumanoor - Kottayam", short: "Ettumanoor", op: "KSRTC", status: "Unavailable", dist: "—", dur: 24, p0: 0, sp: 0, stops: ["Ettumanoor", "Medical College", "Nagampadam", "Kottayam"], stopCoords: [[9.67,76.57],[9.63519,76.52309],[9.59605,76.52838],[9.5858,76.5234]] },
  "305716": { name: "KSRTC City Service", route: "Kottayam - Changanassery", short: "Changanassery", op: "KSRTC", status: "Unavailable", dist: "—", dur: 31, p0: 0, sp: 0, stops: ["Kottayam", "Thirunakkara", "Changanassery"], stopCoords: [[9.5858,76.5234],[9.59059,76.52143],[9.44545,76.54084]] },
  "771204": { name: "KSRTC Ordinary", route: "Kottayam - Pala", short: "Pala", op: "KSRTC", status: "Unavailable", dist: "—", dur: 42, p0: 0, sp: 0, stops: ["Kottayam", "Pampady", "Pala"], stopCoords: [[9.5858,76.5234],[9.570191,76.638935],[9.713391,76.687433]] }
};

const hash = (password, salt) => crypto.scryptSync(password, salt, 64).toString("hex");

const attempts = new Map();
const limit = (max) => (req, res, next) => {
  const key = `${req.path}:${req.ip}`, now = Date.now(), e = attempts.get(key);
  if (!e || e.resetAt <= now) { attempts.set(key, { count: 1, resetAt: now + 900000 }); return next(); }
  if (++e.count > max) return res.status(429).json({ error: "Too many attempts. Please try again later." });
  next();
};
setInterval(() => attempts.forEach((e, k) => e.resetAt <= Date.now() && attempts.delete(k)), 600000).unref();

const liveBuses = async () => {
  const [shared, savedBusRecords] = await Promise.all([locations.aggregate([
    { $sort: { updatedAt: -1 } },
    { $group: { _id: "$bus", latitude: { $first: "$latitude" }, longitude: { $first: "$longitude" }, accuracy: { $first: "$accuracy" }, updatedAt: { $first: "$updatedAt" }, contributors: { $sum: 1 } } }
  ]).toArray(), adminBuses.find({}).toArray()]);
  const byCode = Object.fromEntries(shared.map((x) => [x._id, x]));
  const removedCodes = new Set(savedBusRecords.filter((bus) => bus.isActive === false).map((bus) => bus.code));
  const catalog = Object.fromEntries(Object.entries(BUSES).filter(([code]) => !removedCodes.has(code)));
  savedBusRecords.filter((bus) => bus.isActive !== false).forEach((saved) => {
    catalog[saved.code] = {
      ...(catalog[saved.code] || {}),
      name: saved.name,
      route: saved.route,
      short: saved.short || saved.route,
      op: saved.op || "Private",
      dur: saved.dur || 30,
      dist: "—",
      p0: 0,
      sp: 0,
      stops: saved.stops || [],
      stopCoords: saved.stopCoords || []
    };
  });
  return Object.fromEntries(Object.entries(catalog).map(([code, bus]) => {
    const x = byCode[code];
    const age = x ? Date.now() - new Date(x.updatedAt).getTime() : Infinity;
    const status = age < 45000 ? "Live" : age < 300000 ? "Estimated" : "Unavailable";
    const location = age < 300000 ? { latitude: x.latitude, longitude: x.longitude, accuracy: x.accuracy, updatedAt: x.updatedAt } : null;
    const route = location ? routeMetrics(bus, location) : null;
    return [code, { ...bus, status, p0: route?.progress || 0, sp: 0, nextStopIndex: route?.nextStopIndex || 0, etas: route?.etas || [], onRoute: route?.onRoute || false, location, contributors: x?.contributors || 0 }];
  }));
};

const distanceKm = (a, b) => {
  const rad = (n) => n * Math.PI / 180;
  const dLat = rad(b.latitude - a.latitude), dLon = rad(b.longitude - a.longitude);
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(x), Math.sqrt(1 - x));
};

const routeMetrics = (bus, location) => {
  const points = bus.stopCoords.map(([latitude, longitude]) => ({ latitude, longitude }));
  const lengths = points.slice(1).map((point, i) => distanceKm(points[i], point));
  const total = lengths.reduce((sum, value) => sum + value, 0);
  const xy = (point, baseLat) => ({ x: point.longitude * Math.cos(baseLat * Math.PI / 180), y: point.latitude });
  let covered = 0, best = { gap: Infinity, along: 0, segment: 0, part: 0 };
  lengths.forEach((length, i) => {
    const a = xy(points[i], location.latitude), b = xy(points[i + 1], location.latitude), p = xy(location, location.latitude);
    const dx = b.x - a.x, dy = b.y - a.y;
    const part = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1)));
    const gap = Math.hypot(p.x - (a.x + dx * part), p.y - (a.y + dy * part));
    if (gap < best.gap) best = { gap, along: covered + length * part, segment: i, part };
    covered += length;
  });
  const nextStopIndex = Math.min(points.length - 1, best.segment + (best.part > 0.98 ? 2 : 1));
  const routeStops = [0];
  lengths.forEach((length) => routeStops.push(routeStops.at(-1) + length));
  const etas = routeStops.map((distance) => Math.round(Math.max(0, distance - best.along) * bus.dur / total));
  return { progress: total ? best.along / total : 0, nextStopIndex, etas, onRoute: best.gap < 0.03 };
};

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/buses", async (_req, res, next) => {
  try {
    res.json({ buses: await liveBuses() });
  } catch (error) {
    next(error);
  }
});


// Search all buses by name, code, route, operator or stop
app.get("/api/buses/search", async (req, res, next) => {
  try {
    const query = String(
      req.query.q || req.query.search || ""
    ).trim().toLowerCase();

    if (!query) {
      return res.status(400).json({
        error: "Please enter a bus name, code, route or stop."
      });
    }

    const normalize = (value) =>
      String(value || "")
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, " ")
        .trim();

    const searchTerms = normalize(query)
      .split(/\s+/)
      .filter(Boolean);

    const allBuses = await liveBuses();

    const results = Object.entries(allBuses)
          .filter(([code]) => code === query)
      .map(([code, bus]) => ({
        code,
        ...bus
      }))
      .sort((a, b) => a.name.localeCompare(b.name));

    res.json({
      buses: results,
      count: results.length
    });
  } catch (error) {
    next(error);
  }
});


app.get("/api/buses/nearby", async (req, res, next) => {

  try {
    const user = { latitude: Number(req.query.lat), longitude: Number(req.query.lon) };
    if (!Number.isFinite(user.latitude) || !Number.isFinite(user.longitude)) return res.status(400).json({ error: "Current location is required." });
    const buses = await liveBuses();
    const nearby = Object.entries(buses).filter(([, b]) => b.location && b.onRoute && b.status !== "Unavailable").map(([code, b]) => ({ code, ...b, dist: `${distanceKm(user, b.location).toFixed(1)} km` })).sort((a, b) => parseFloat(a.dist) - parseFloat(b.dist));
    res.json({ buses: nearby });
  } catch (error) { next(error); }
});
app.get("/api/buses/:code", async (req, res, next) => {
  try {
    const buses = await liveBuses();
    const bus = buses[req.params.code];
    if (!bus) return res.status(404).json({ error: `No bus found for code ${req.params.code}.` });
    res.json({ code: req.params.code, ...bus });
  } catch (error) { next(error); }
});

const adminToken = (email, expiresAt) => {
  const payload = Buffer.from(JSON.stringify({ email, expiresAt })).toString("base64url");
  const signature = crypto.createHmac("sha256", process.env.ADMIN_TOKEN_SECRET).update(payload).digest("base64url");
  return `${payload}.${signature}`;
};

const requireAdmin = (req, res, next) => {
  const secret = process.env.ADMIN_TOKEN_SECRET;
  if (!secret) return res.status(503).json({ error: "Admin access is not configured on the server." });
  const token = String(req.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra) return res.status(401).json({ error: "Admin sign in is required." });
  const expected = crypto.createHmac("sha256", secret).update(payload).digest();
  let supplied;
  try { supplied = Buffer.from(signature, "base64url"); } catch { return res.status(401).json({ error: "Admin session is invalid." }); }
  if (supplied.length !== expected.length || !crypto.timingSafeEqual(supplied, expected)) return res.status(401).json({ error: "Admin session is invalid." });
  try {
    const session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8"));
    if (!session.email || !Number.isFinite(session.expiresAt) || session.expiresAt <= Date.now()) return res.status(401).json({ error: "Admin session has expired. Please sign in again." });
    req.adminEmail = session.email;
    next();
  } catch { return res.status(401).json({ error: "Admin session is invalid." }); }
};

app.post("/api/admin/register", limit(10), async (req, res, next) => {
  try {
    const setupCode = String(process.env.ADMIN_REGISTRATION_CODE || "");
    const secret = String(process.env.ADMIN_TOKEN_SECRET || "");
    if (!setupCode || !secret) return res.status(503).json({ error: "Admin registration is not configured on the server." });
    if (await adminAccounts.countDocuments({}) > 0) return res.status(409).json({ error: "Admin registration is already complete. Please sign in." });
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    const registrationCode = String(req.body?.registrationCode || "");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid admin email." });
    if (password.length < 8) return res.status(400).json({ error: "Choose a password with at least 8 characters." });
    const digest = (value) => crypto.createHash("sha256").update(value).digest();
    if (digest(registrationCode).length !== digest(setupCode).length || !crypto.timingSafeEqual(digest(registrationCode), digest(setupCode))) {
      return res.status(401).json({ error: "The admin setup code is incorrect." });
    }
    const salt = crypto.randomBytes(16);
    await adminAccounts.insertOne({ name: String(req.body?.name || "").trim().slice(0, 100), email, salt: salt.toString("hex"), passwordHash: hash(password, salt), createdAt: new Date() });
    res.status(201).json({ ok: true, message: "Admin account created. Sign in with your new credentials." });
  } catch (error) { next(error); }
});

const isAdmin = async (email, password) => {
  const digest = (value) => crypto.createHash("sha256").update(value).digest();
  const envEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const envPassword = String(process.env.ADMIN_PASSWORD || "");
  if (envEmail && envPassword && crypto.timingSafeEqual(digest(email), digest(envEmail)) && crypto.timingSafeEqual(digest(password), digest(envPassword))) return true;
  const account = await adminAccounts.findOne({ email });
  return !!account && crypto.timingSafeEqual(Buffer.from(account.passwordHash, "hex"), Buffer.from(hash(password, Buffer.from(account.salt, "hex")), "hex"));
};

app.post("/api/admin/login", limit(10), async (req, res, next) => {
  try {
  const expectedEmail = String(process.env.ADMIN_EMAIL || "").trim().toLowerCase();
  const expectedPassword = String(process.env.ADMIN_PASSWORD || "");
  const secret = String(process.env.ADMIN_TOKEN_SECRET || "");
  if (!secret) return res.status(503).json({ error: "Admin access is not configured on the server." });
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const digest = (value) => crypto.createHash("sha256").update(value).digest();
  const configuredMatches = !!expectedEmail && !!expectedPassword && crypto.timingSafeEqual(digest(email), digest(expectedEmail)) && crypto.timingSafeEqual(digest(password), digest(expectedPassword));
  const account = configuredMatches ? null : await adminAccounts.findOne({ email });
  const accountMatches = !!account && crypto.timingSafeEqual(Buffer.from(account.passwordHash, "hex"), Buffer.from(hash(password, Buffer.from(account.salt, "hex")), "hex"));
  if (!configuredMatches && !accountMatches) return res.status(401).json({ error: "Incorrect admin email or password." });
  const expiresAt = Date.now() + 8 * 60 * 60 * 1000;
  res.json({ token: adminToken(email, expiresAt), email, expiresAt });
  } catch (error) { next(error); }
});

app.get("/api/admin/overview", requireAdmin, async (_req, res, next) => {
  try {
    const registeredAdmins = await adminAccounts.find({}, { projection: { email: 1 } }).toArray();
    const adminEmails = [...new Set([
      String(process.env.ADMIN_EMAIL || "").trim().toLowerCase(),
      ...registeredAdmins.map((admin) => String(admin.email || "").trim().toLowerCase())
    ].filter(Boolean))];
    const userFilter = adminEmails.length ? { email: { $nin: adminEmails } } : {};
    const [buses, usersCount, reportsCount, supportCount, adminUsers, adminReports, adminSupport, addedBuses, lastSeenList] = await Promise.all([
      liveBuses(),
      users.countDocuments(userFilter),
      reports.countDocuments(),
      supportRequests.countDocuments(),
      users.find(userFilter, { projection: { name: 1, email: 1, createdAt: 1 } })
        .sort({ createdAt: -1 }).toArray()
        .then((list) => list.map((u) => ({ ...u, createdAt: u.createdAt || u._id.getTimestamp() }))),
     reports.find({}, { projection: { bus: 1, type: 1, text: 1, user: 1, email: 1, status: 1, adminNote: 1, createdAt: 1, updatedAt: 1 } }).sort({ createdAt: -1 }).toArray(),
   supportRequests.find({}, { projection: { user: 1, email: 1, message: 1, status: 1, adminNote: 1, createdAt: 1, updatedAt: 1 } }).sort({ createdAt: -1 }).toArray(),
      adminBuses.find({ isActive: { $ne: false } }, { projection: { code: 1, name: 1, route: 1, stops: 1, stopCoords: 1, short: 1, op: 1, dur: 1, createdAt: 1 } }).sort({ createdAt: 1 }).toArray(),
      busLastSeen.find({}).toArray()
    ]);
    const lastSeenByBus = Object.fromEntries(lastSeenList.map((x) => [x._id, { latitude: x.latitude, longitude: x.longitude, accuracy: x.accuracy, updatedAt: x.updatedAt }]));
    // Status for admins: Live / Estimated while fresh, "Offline" once stale but a GPS fix was received before, "No GPS yet" if never.
    const adminStatus = (code, liveStatus) => liveStatus !== "Unavailable" ? liveStatus : (lastSeenByBus[code] ? "Offline" : "No GPS yet");
    const managedBusCodes = new Set(addedBuses.map((bus) => bus.code));
    const busList = [
      ...Object.entries(buses).filter(([code]) => !managedBusCodes.has(code)).map(([code, bus]) => ({ code, name: bus.name, route: bus.route, status: adminStatus(code, bus.status), location: bus.location, lastSeen: lastSeenByBus[code] || null, onRoute: bus.onRoute })),
      ...addedBuses.map((bus) => {
        const live = buses[bus.code];
        return { ...bus, status: adminStatus(bus.code, live?.status || "Unavailable"), location: live?.location || null, lastSeen: lastSeenByBus[bus.code] || null, onRoute: live?.onRoute || false };
      })
    ];
    const busNames = new Map(busList.map((bus) => [String(bus.code), bus.name]));
    const reportsWithBusNames = adminReports.map((report) => ({ ...report, busName: busNames.get(String(report.bus || "")) || "Bus name unavailable" }));
    const openReports = await reports.countDocuments({ status: { $ne: "Resolved" } });
    res.json({
      counts: { buses: busList.length, users: usersCount, reports: reportsCount, openReports, supportRequests: supportCount, activeGps: Object.values(buses).filter((bus) => bus.location).length,
        lastGpsAt: lastSeenList.reduce((latest, x) => (!latest || new Date(x.updatedAt) > new Date(latest)) ? x.updatedAt : latest, null) },
      buses: busList,
      users: adminUsers,
      reports: reportsWithBusNames,
      supportRequests: adminSupport
    });
  } catch (error) { next(error); }
});

app.post("/api/admin/buses", requireAdmin, async (req, res, next) => {
  try {
    const code = String(req.body?.code || "").trim();
    const name = String(req.body?.name || "").trim();
    const route = String(req.body?.route || "").trim();
    if (!/^\d{6}$/.test(code) || !name || !route) return res.status(400).json({ error: "Enter a 6-digit bus code, bus name and route." });
    const existingBus = await adminBuses.findOne({ code });
    if (existingBus?.isActive !== false && (existingBus || BUSES[code])) return res.status(409).json({ error: "That bus code is already in use." });
    const routeData = parseAdminBusRoute(req.body, route);
    if (routeData.error) return res.status(400).json({ error: routeData.error });
    const bus = { code, name, route, ...routeData.data, isActive: true, createdAt: new Date() };
    if (existingBus?.isActive === false) await adminBuses.updateOne({ code }, { $set: { ...bus, updatedAt: new Date() }, $unset: { deletedAt: "" } });
    else await adminBuses.insertOne(bus);
    res.status(201).json({ bus: { ...bus, status: "Unavailable", location: null, onRoute: false } });
  } catch (error) { next(error); }
});

const parseAdminBusRoute = (body, route) => {
  const stopsText = String(body?.stops || "").trim();
  const coordinatesText = String(body?.coordinates || "").trim();
  const stops = stopsText ? stopsText.split(",").map((stop) => stop.trim()).filter(Boolean) : route.split(/\s+-\s+/).map((stop) => stop.trim()).filter(Boolean);
  const stopCoords = coordinatesText ? coordinatesText.split(";").map((pair) => pair.trim().split(",").map((v) => (v.trim() ? Number(v) : NaN))) : [];
  if (stopsText && stops.length < 2) return { error: "Enter at least two route stops separated by commas." };
  if (!coordinatesText || stops.length < 2 || stopCoords.length !== stops.length || stopCoords.some((pair) => pair.length !== 2 || !pair.every(Number.isFinite) || Math.abs(pair[0]) > 90 || Math.abs(pair[1]) > 180)) {
    return { error: "Enter one valid latitude,longitude pair for each stop, separated by semicolons." };
  }
  return { data: { stops, stopCoords, short: stops.at(-1) || route, op: String(body?.operator || "Private").trim() || "Private", dur: Math.max(1, Number(body?.duration) || 30) } };
};

app.put("/api/admin/buses/:code", requireAdmin, async (req, res, next) => {
  try {
    const code = String(req.params.code || "").trim();
    const name = String(req.body?.name || "").trim();
    const route = String(req.body?.route || "").trim();
    if (!/^\d{6}$/.test(code) || !name || !route) return res.status(400).json({ error: "Enter a bus name and route." });
    const routeData = parseAdminBusRoute(req.body, route);
    if (routeData.error) return res.status(400).json({ error: routeData.error });
    const result = await adminBuses.updateOne({ code, isActive: { $ne: false } }, { $set: { name, route, ...routeData.data, updatedAt: new Date() } });
    if (!result.matchedCount) return res.status(404).json({ error: "Bus not found." });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.delete("/api/admin/buses/:code", requireAdmin, async (req, res, next) => {
  try {
    const code = String(req.params.code || "").trim();
    const result = await adminBuses.updateOne({ code, isActive: { $ne: false } }, { $set: { isActive: false, deletedAt: new Date() } });
    if (!result.matchedCount) return res.status(404).json({ error: "Bus not found." });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.delete("/api/admin/users/:id", requireAdmin, async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid user id." });
    const result = await users.deleteOne({ _id: new ObjectId(req.params.id) });
    if (!result.deletedCount) return res.status(404).json({ error: "User not found." });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

const setAdminRequestStatus = (collection) => async (req, res, next) => {
  try {
    if (!ObjectId.isValid(req.params.id)) return res.status(400).json({ error: "Invalid request id." });
    const status = String(req.body?.status || "");
    if (!["Open", "Resolved"].includes(status)) return res.status(400).json({ error: "Choose Open or Resolved." });
    const result = await collection.updateOne({ _id: new ObjectId(req.params.id) }, { $set: { status, updatedAt: new Date() } });
    if (!result.matchedCount) return res.status(404).json({ error: "Request not found." });
    res.json({ ok: true, status });
  } catch (error) { next(error); }
};

app.patch("/api/admin/reports/:id/status", requireAdmin, setAdminRequestStatus(reports));
app.patch("/api/admin/support/:id/status", requireAdmin, setAdminRequestStatus(supportRequests));

app.get("/api/state", async (req, res, next) => {
  try {
    const id = clientId(req, res);
    if (!id) return;
    const saved = await clientState.findOne({ _id: id });
    res.json({ favorites: saved?.favorites || {}, recent: saved?.recent || [], settings: saved?.settings || { alerts: true, anon: true, saver: false }, nread: saved?.nread || {}, ncleared: !!saved?.ncleared });
  } catch (error) { next(error); }
});

app.put("/api/state", async (req, res, next) => {
  try {
    const id = clientId(req, res);
    if (!id) return;
    const { favorites, recent, settings, nread, ncleared } = req.body || {};
    await clientState.updateOne({ _id: id }, { $set: {
      favorites: favorites && typeof favorites === "object" ? favorites : {},
      recent: Array.isArray(recent) ? recent.slice(0, 3) : [],
      settings: settings && typeof settings === "object" ? settings : { alerts: true, anon: true, saver: false },
      nread: nread && typeof nread === "object" ? nread : {},
      ncleared: !!ncleared,
      updatedAt: new Date()
    } }, { upsert: true });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post("/api/locations", async (req, res, next) => {
  try {
    const id = clientId(req, res);
    if (!id) return;
    const bus = String(req.body?.bus || "");
    const latitude = Number(req.body?.latitude);
    const longitude = Number(req.body?.longitude);
    const configuredBus = await getBusConfig(bus);
    if (!configuredBus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || Math.abs(latitude) > 90 || Math.abs(longitude) > 180) {
      return res.status(400).json({ error: "Valid bus and GPS coordinates are required." });
    }
    const accuracy = Number(req.body?.accuracy) || null;
    const now = new Date();
    await Promise.all([
      locationHistory.insertOne({ bus, latitude, longitude, accuracy, createdAt: now }),
      locations.updateOne({ clientId: id, bus }, { $set: { latitude, longitude, accuracy, updatedAt: now } }, { upsert: true }),
      busLastSeen.updateOne({ _id: bus }, { $set: { latitude, longitude, accuracy, updatedAt: now } }, { upsert: true })
    ]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.delete("/api/locations", async (req, res, next) => {
  try {
    const id = clientId(req, res);
    if (!id) return;
    const bus = String(req.body?.bus || "");
    const configuredBus = await getBusConfig(bus);
    if (!configuredBus) return res.status(400).json({ error: "Valid bus code is required." });
    await locations.deleteOne({ clientId: id, bus });
    res.json({ ok: true });
  } catch (error) { next(error); }
});

app.post("/api/auth/login", limit(20), async (req, res, next) => {
  try {
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");
    if (process.env.ADMIN_TOKEN_SECRET && await isAdmin(email, password)) {
      return res.json({ role: "admin", token: adminToken(email, Date.now() + 8 * 60 * 60 * 1000) });
    }
    const user = await users.findOne({ email });
    const expectedHash = hash(password, Buffer.from(user?.salt || "", "hex"));
    if (!user || !crypto.timingSafeEqual(Buffer.from(user.hash, "hex"), Buffer.from(expectedHash, "hex"))) {
      return res.status(401).json({ error: "Wrong email or password. New here? Tap Register." });
    }
    res.json({ user: { name: user.name, email: user.email } });
  } catch (error) {
    next(error);
  }
});

app.post("/api/reports", limit(30), async (req, res, next) => {
  try {
    if (!String(req.body?.type || "").trim() || String(req.body?.text || "").length > 1000) return res.status(400).json({ error: "Choose what is wrong first." });
    await reports.insertOne({
      bus: String(req.body?.bus || "").slice(0, 20),
      type: String(req.body?.type || "").slice(0, 50),
      text: String(req.body?.text || ""),
      user: String(req.body?.user || "").slice(0, 100) || null,
      email: String(req.body?.email || "").trim().toLowerCase().slice(0, 200) || null,
      createdAt: new Date()
    });
    res.status(201).json({ ok: true });
  } catch (error) {
    next(error);
  }
});

app.post("/api/support", limit(30), async (req, res, next) => {
  try {
    const message = String(req.body?.message || "").trim();
    if (!message) return res.status(400).json({ error: "Please enter a support message." });
    if (message.length > 2000) return res.status(400).json({ error: "Support message must be 2000 characters or fewer." });
    await supportRequests.insertOne({
      user: String(req.body?.user || "Guest").slice(0, 100),
      email: String(req.body?.email || "").slice(0, 200) || null,
      message,
      createdAt: new Date()
    });
    res.status(201).json({ ok: true });
  } catch (error) { next(error); }
});

otpRoutes(app, { users, hash, limit });

app.use((error, _req, res, _next) => {
  console.error(error);
  res.status(500).json({ error: "Server error" });
});

await client.connect();
await adminBuses.createIndex({ code: 1 }, { unique: true });
// Housekeeping indexes. Locations older than 5 minutes are already ignored, so expiring them after 1 hour changes nothing visible.
await Promise.all([
 
  locations.createIndex({ clientId: 1, bus: 1 }),
  reports.createIndex({ createdAt: -1 }),
  supportRequests.createIndex({ createdAt: -1 }),
  users.createIndex({ email: 1 }, { unique: true })
]).catch((error) => console.warn("Index setup skipped:", error.message));
await adminBuses.bulkWrite(Object.entries(BUSES).map(([code, bus]) => ({
  updateOne: {
    filter: { code },
    update: { $setOnInsert: { code, name: bus.name, route: bus.route, stops: bus.stops, stopCoords: bus.stopCoords, short: bus.short, op: bus.op, dur: bus.dur, isActive: true, createdAt: new Date() } },
    upsert: true
  }
})), { ordered: false });
const adminBusDocs = await adminBuses.find({}).toArray();
const busBackfills = adminBusDocs.flatMap((bus) => {
  const defaults = BUSES[bus.code];
  const set = {};
  if (!Array.isArray(bus.stops) || !bus.stops.length) set.stops = defaults?.stops || String(bus.route || "").split(/\s+-\s+/).filter(Boolean);
  if (!Array.isArray(bus.stopCoords)) set.stopCoords = defaults?.stopCoords || [];
  if (!bus.short) set.short = defaults?.short || set.stops?.at(-1) || bus.route;
  if (!bus.op) set.op = defaults?.op || "Private";
  if (!Number.isFinite(bus.dur) || bus.dur < 1) set.dur = defaults?.dur || 30;
  if (typeof bus.isActive !== "boolean") set.isActive = true;
  return Object.keys(set).length ? [{ updateOne: { filter: { _id: bus._id }, update: { $set: set } } }] : [];
});
if (busBackfills.length) await adminBuses.bulkWrite(busBackfills, { ordered: false });
const server = app.listen(PORT, () => console.log(`BUSTO backend on http://localhost:${PORT}`));
const shutdown = () => server.close(() => client.close().finally(() => process.exit(0)));
process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);