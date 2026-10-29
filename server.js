// Use Node.js for backend
// Browser cannot ping

const express = require("express");
const { execFile } = require("child_process");
const net = require("net");

// use Node's file system module for .json support
const fs = require("fs");

// Create the server app
const app = express();

// Serve the files in public folder
app.use(express.static("public"));


// Store history in .json
const SAVE_FILE = "history.json";
const MAX_ENTRIES = 50;
const INTERVAL_MS = 5000;

// Targets are Ip lists, history array of results
let store = { targets: [], history: {} };

// Read String fron json and parse to object
// Catch error for no history on first run
try { store = JSON.parse(fs.readFileSync(SAVE_FILE, "utf8")); } catch {}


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
    const list = (store.history[ip] ??= []);
    list.push({ time: Date.now(), ...result });
    if (list.length > MAX_ENTRIES) list.shift();
  }
  save();
}, INTERVAL_MS);

// input checking
const validIp = (req, res, next) =>
  net.isIPv4(req.query.ip) ? next() : res.status(400).json({ error: "invalid ip" });

// EXPRESS METHODS

// Single Ping
app.get("/api/ping", validIp, async (req, res) => res.json(await pingHost(req.query.ip)));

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

app.listen(3000, () => console.log("http://localhost:3000"));