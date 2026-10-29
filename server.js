// Use Node.js for backend
// Browser cannot ping

const express = require("express");
const { execFile } = require("child_process");
const net = require("net");
const { randomBytes } = require("crypto");
const { createRemoteJWKSet, jwtVerify } = require("jose");

const app = express();
const clientId = process.env.GOOGLE_CLIENT_ID || "";
const googleKeys = createRemoteJWKSet(new URL("https://www.googleapis.com/oauth2/v3/certs"));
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
    const { payload } = await jwtVerify(req.body?.credential, googleKeys, {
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

app.get("/api/ping", (req, res) => {
  const ip = req.query.ip;
  if (!net.isIPv4(ip)) return res.status(400).json({ error: "invalid ip" });

  const args = process.platform === "win32"
    ? ["-n", "1", "-w", "1000", ip]
    : ["-c", "1", "-W", "1", ip];

  // execFile (not exec) so the IP is never passed through a shell
  execFile("ping", args, (err, stdout) => {
    const m = stdout.match(/time[=<]([\d.]+)\s*ms/);
    res.json({ up: !err, ms: m ? parseFloat(m[1]) : null });
  });
});

app.listen(3000, () => console.log("http://localhost:3000"));
