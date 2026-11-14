// Use Node.js for backend
// Browser cannot ping

const express = require("express");
const { execFile } = require("child_process");
const net = require("net");

const app = express();
app.use(express.static("public"));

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