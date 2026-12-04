// Use Node.js for backend
// Browser cannot ping

// Load .env from this folder, no matter where the server is started from
const path = require("path");
const envPath = path.join(__dirname, ".env");
try {
  process.loadEnvFile(envPath);
  console.log(`Loaded settings from ${envPath}`);
} catch {
  console.warn(`No .env file found at ${envPath} (check the name isn't .env.txt)`);
}
// Show which homelab settings are missing, without printing any secrets
for (const [name, keys] of Object.entries({
  Unraid: ["UNRAID_URL", "UNRAID_API_KEY"],
  Proxmox: ["PROXMOX_URL", "PROXMOX_TOKEN_ID", "PROXMOX_TOKEN_SECRET", "PROXMOX_NODE"],
})) {
  const missing = keys.filter(k => !process.env[k]);
  console.log(`${name}: ${missing.length ? `not set up (missing ${missing.join(", ")})` : "settings found"}`);
}

const express = require("express");
const { execFile } = require("child_process");
const net = require("net");
const { lookup } = require("node:dns/promises");
const { randomBytes } = require("crypto");

// use Node's file system module for .json support
const fs = require("fs");

// Create the server app
const app = express();
const clientId = process.env.GOOGLE_CLIENT_ID || "";
const jose = import("jose");
const googleKeys = jose.then(({ createRemoteJWKSet }) =>
  createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"))
);
const sessions = new Map();
const cookieOptions = { httpOnly: true, sameSite: "lax", secure: process.env.NODE_ENV === "production" };
const cookie = (req, name) => (req.headers.cookie || "").split(/;\s*/).find(value => value.startsWith(`${name}=`))?.slice(name.length + 1);
app.use(express.json({ limit: "8kb" }));
app.use(express.static("public"));

app.get("/api/auth/config", (req, res) => {
  const nonce = cookie(req, "uptime_nonce") || randomBytes(16).toString("hex");
  const session = sessions.get(cookie(req, "uptime_session"));
  res.cookie("uptime_nonce", nonce, { ...cookieOptions, maxAge: 600000 });
  res.set("Cache-Control", "no-store").json({ clientId, nonce, user: session?.expires > Date.now() ? session.user : null });
});

app.use("/api/auth", (req, res, next) => {
  if (req.method === "POST" && (!req.is("application/json") ||
      (req.get("origin") && req.get("origin") !== `${req.protocol}://${req.get("host")}`))) {
    return res.status(403).json({ error: "Refresh the page and try again." });
  }
  next();
});
// google email verification
app.post("/api/auth/google", async (req, res) => {
  if (!clientId) return res.status(503).json({ error: "Google sign-in is not configured." });
  try {
    const [{ jwtVerify }, keys] = await Promise.all([jose, googleKeys]);
    const { payload } = await jwtVerify(req.body?.credential, keys, {
      audience: clientId, issuer: ["accounts.google.com", "https://accounts.google.com"],
      algorithms: ["RS256"], requiredClaims: ["exp", "sub", "email", "nonce"],
    });
    if (payload.email_verified !== true || !cookie(req, "uptime_nonce") || payload.nonce !== cookie(req, "uptime_nonce")) throw new Error("Invalid identity");
    const id = randomBytes(32).toString("hex");
    const maxAge = Math.min(3600000, payload.exp * 1000 - Date.now());
    sessions.delete(cookie(req, "uptime_session"));
    sessions.set(id, { user: { id: payload.sub, email: payload.email }, expires: Date.now() + maxAge });
    setTimeout(() => sessions.delete(id), maxAge).unref();
    res.clearCookie("uptime_nonce", cookieOptions).cookie("uptime_session", id, { ...cookieOptions, maxAge }).json({ ok: true });
  } catch (error) {
    console.error("Google sign-in:", error.code || error.message);
    res.status(401).json({ error: "Google sign-in failed. Refresh and try again." });
  }
});
//logging out of google email account
app.post("/api/auth/logout", (req, res) => {
  sessions.delete(cookie(req, "uptime_session"));
  res.clearCookie("uptime_session", cookieOptions).json({ ok: true });
});

// Store history in .json
const SAVE_FILE = "history.json";
const DOWNTIME_FILE = "downtime.json";
const MAX_ENTRIES = 50;
const INTERVAL_MS = 5000;

// Targets are Ip lists, history array of results
let store = { targets: [], history: {} };

// Read String fron json and parse to object
// Catch error for no history on first run
try { store = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8")); } catch {}

// Keep outages separately so they survive the rolling history limit and restarts.
let downtime = {};
try { downtime = JSON.parse(fs.readFileSync(DOWNTIME_FILE, "utf8")); }
catch (error) { if (error.code !== "ENOENT") throw error; }

// Write the storage to json
const save = () => fs.writeFile(SAVE_FILE, JSON.stringify(store), () => {});

function pingHost(ip) {
  const args = process.platform === "win32"
    ? ["-n", "1", "-w", "1000", ip]     // Windows ping flags
    : ["-c", "1", "-W", "1", ip];       // Linux Ping flags
  
  // execFile (not exec) so the IP is never passed through a shell
  return new Promise(resolve => {
    execFile("ping", args, (err, stdout) => {
      const m = stdout.match(/time[=<]([\d.]+)\s*ms/);
      resolve({ up: !err, ms: m ? parseFloat(m[1]) : null });
    });
  });
}

// Ping every monitored IP on a timer, independent of any browser
setInterval(async () => {
  for (const ip of store.targets) {
    const result = await pingHost(ip);
    const time = Date.now();
    const outages = (downtime[ip] ??= []);
    const last = outages[outages.length - 1];
    if (!result.up && (!last || last.end !== null)) {
      outages.push({ start: time, end: null });
    } else if (result.up && last?.end === null) {
      last.end = time;
    }
    const list = (store.history[ip] ??= []);
    list.push({ time, ...result });
    if (list.length > MAX_ENTRIES) list.shift();
  }
  save();
  try { fs.writeFileSync(DOWNTIME_FILE, JSON.stringify(downtime, null, 2)); }
  catch (error) { console.error("Saving downtime:", error.message); }
}, INTERVAL_MS);

// input checking
const validIp = (req, res, next) =>
  net.isIPv4(req.query.ip) ? next() : res.status(400).json({ error: "invalid ip" });

// EXPRESS METHODS

// Resolve a URL or domain name to an IPv4 address.
app.get("/api/resolve", async (req, res) => {
  const input = req.query.url;
  if (typeof input !== "string" || !input.trim()) {
    return res.status(400).json({ error: "Enter a URL or domain name." });
  }

  let hostname;
  try {
    const value = input.trim();
    const url = new URL(value.includes("://") ? value : "http://" + value);
    if (!["http:", "https:"].includes(url.protocol)) throw new Error("Unsupported protocol");
    hostname = url.hostname;
  } catch {
    return res.status(400).json({ error: "Enter a valid HTTP or HTTPS URL or domain name." });
  }

  try {
    const { address } = await lookup(hostname, { family: 4 });
    res.json({ ip: address });
  } catch {
    res.status(502).json({ error: "Could not resolve this domain to an IPv4 address." });
  }
});

// Single Ping
app.get("/api/ping", validIp, async (req, res) => res.json(await pingHost(req.query.ip)));

// Get list of currently monitored IPs
app.get("/api/monitor", (req, res) => res.json(store.targets));

// Start monitoring, add IP to target list, save to json
app.post("/api/monitor", validIp, (req, res) => {
  if (!store.targets.includes(req.query.ip)) store.targets.push(req.query.ip);
  save(); res.json({ monitoring: true });
});

// Stop monitoring, remove IP from array for monitoring, does not delete history
app.delete("/api/monitor", validIp, (req, res) => {
  store.targets = store.targets.filter(t => t !== req.query.ip);
  save(); res.json({ monitoring: false });
});

// Polls page every 5s, for button label and history
app.get("/api/history", validIp, (req, res) => res.json({
  monitoring: store.targets.includes(req.query.ip),
  history: store.history[req.query.ip] ?? [],
}));

// HOMELAB STATS (Unraid + Proxmox, keys from .env)
const { getAllStats, startSampling } = require("./stats");
startSampling();

// If Google sign-in is set up, only signed-in users can see homelab stats
const requireUser = (req, res, next) => {
  if (!clientId) return next();
  const session = sessions.get(cookie(req, "uptime_session"));
  if (session?.expires > Date.now()) return next();
  res.status(401).json({ error: "Sign in to see homelab stats." });
};

app.get("/api/stats", requireUser, async (req, res) => {
  res.set("Cache-Control", "no-store").json(await getAllStats());
});

app.listen(3000, () => console.log("http://localhost:3000"));
