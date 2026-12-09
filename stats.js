// Pulls live CPU, RAM and disk stats from Unraid (GraphQL API, Unraid 7.2+)
// and Proxmox VE (REST API), using configuration submitted by the page.

const http = require("http");
const https = require("https");
const { createHash } = require("crypto");

// Homelab boxes usually use self-signed certs; allow them unless told otherwise
const allowSelfSigned = process.env.ALLOW_SELF_SIGNED !== "false";

// Fresh connection per request. Node reuses idle connections by default, and Proxmox
// closes idle ones on its side, so a reused one can fail with "read ECONNRESET".
const agents = {
  "http:": new http.Agent({ keepAlive: false }),
  "https:": new https.Agent({ keepAlive: false, rejectUnauthorized: !allowSelfSigned }),
};
// Unraid can take several seconds to answer, so allow 10 s before giving up
const TIMEOUT_MS = 10000;

// Small request helper (built-in fetch can't skip cert checks without extra packages)
function requestOnce(url, { method = "GET", headers = {}, body } = {}) {
  return new Promise((resolve, reject) => {
    const u = new URL(url);
    const lib = u.protocol === "https:" ? https : http;
    const req = lib.request(u, {
      method,
      headers,
      agent: agents[u.protocol],
      timeout: TIMEOUT_MS,
    }, res => {
      let data = "";
      res.on("data", chunk => (data += chunk));
      res.on("end", () => {
        if (res.statusCode < 200 || res.statusCode >= 300) {
          // Proxmox puts the reason (e.g. "hostname lookup 'pve1' failed") in the status text
          const reason = res.statusMessage && res.statusMessage !== http.STATUS_CODES[res.statusCode]
            ? `: ${res.statusMessage}` : "";
          return reject(new Error(`HTTP ${res.statusCode} from ${u.host}${reason}`));
        }
        resolve(data);
      });
    });
    req.on("timeout", () => req.destroy(Object.assign(new Error(`Timed out reaching ${u.host}`), { code: "ETIMEDOUT" })));
    req.on("error", reject);
    if (body) req.write(body);
    req.end();
  });
}

// Network blips (dropped or timed-out connections) get one quick retry before counting as a failure.
// These requests only read data, so sending one twice is harmless.
const RETRY_CODES = new Set(["ECONNRESET", "ETIMEDOUT", "EPIPE", "ECONNABORTED", "EAI_AGAIN"]);
async function request(url, opts) {
  try {
    return await requestOnce(url, opts);
  } catch (error) {
    if (!RETRY_CODES.has(error.code) && error.message !== "socket hang up") throw error;
    await new Promise(r => setTimeout(r, 500));
    return requestOnce(url, opts);
  }
}

const requestJson = (url, opts = {}) =>
  request(url, { ...opts, headers: { Accept: "application/json", ...opts.headers } }).then(data => {
    try { return JSON.parse(data); } catch { throw new Error(`Non-JSON reply from ${new URL(url).host}`); }
  });

const num = v => (v === null || v === undefined || v === "" ? null : Number(v));

// ---------- Unraid ----------
async function getUnraid(config) {
  if (!config.url && !config.apiKey) return { configured: false };
  if (!config.url || !config.apiKey) throw new Error("Enter both the Unraid URL and API key.");
  const query = `{
    metrics { cpu { percentTotal } memory { total used percentTotal } }
    array { capacity { kilobytes { free used total } } }
  }`;
  const res = await requestJson(new URL("/graphql", config.url).href, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-api-key": config.apiKey },
    body: JSON.stringify({ query }),
  });
  if (res.errors?.length) throw new Error(res.errors[0].message);
  const { metrics, array } = res.data;
  const kb = array?.capacity?.kilobytes ?? {};
  return {
    configured: true,
    cpuPercent: num(metrics?.cpu?.percentTotal),
    memory: { used: num(metrics?.memory?.used), total: num(metrics?.memory?.total) },
    disks: [{
      name: "Array",
      free: num(kb.free) * 1024,
      used: num(kb.used) * 1024,
      total: num(kb.total) * 1024,
    }],
  };
}

// ---------- Proxmox ----------
async function getProxmox(config) {
  if (!config.url && !config.tokenId && !config.tokenSecret && !config.node) {
    return { configured: false };
  }
  if (!config.url || !config.tokenId || !config.tokenSecret || !config.node) {
    throw new Error("Enter the Proxmox URL, token ID, token secret, and node.");
  }
  const base = new URL("/api2/json/", config.url);
  const node = encodeURIComponent(config.node);
  const headers = { Authorization: `PVEAPIToken=${config.tokenId}=${config.tokenSecret}` };
  const get = path => requestJson(new URL(path, base).href, { headers }).then(r => r.data);

  const [status, storage] = await Promise.all([
    get(`nodes/${node}/status`),
    get(`nodes/${node}/storage`),
  ]);

  return {
    configured: true,
    cpuPercent: status.cpu * 100,                       // Proxmox reports 0..1
    memory: { used: status.memory.used, total: status.memory.total },
    disks: storage
      .filter(s => s.active && s.total)
      .map(s => ({ name: s.storage, free: s.avail, used: s.used, total: s.total })),
  };
}

const SAMPLE_MS = 5000;
const HISTORY_LENGTH = 60; // 60 samples x 5 s = 5 minutes
const configurations = new Map();
const MAX_CONFIGURATIONS = 100;

function configValue(value, name, maxLength) {
  if (value === undefined) return "";
  if (typeof value !== "string" || value.length > maxLength) {
    throw new Error(`Invalid ${name}.`);
  }
  return value.trim();
}

// Optional defaults saved on the server (Dockhand stack variables / .env).
const serverDefaults = {
  unraid: {
    url: process.env.UNRAID_URL || "",
    apiKey: process.env.UNRAID_API_KEY || "",
  },
  proxmox: {
    url: process.env.PROXMOX_URL || "",
    tokenId: process.env.PROXMOX_TOKEN_ID || "",
    tokenSecret: process.env.PROXMOX_TOKEN_SECRET || "",
    node: process.env.PROXMOX_NODE || "",
  },
};
const isEmpty = service => Object.values(service).every(v => !v);
for (const [name, service] of Object.entries(serverDefaults)) {
  if (!isEmpty(service)) console.log(`${name}: using saved server settings when the page leaves them blank`);
}

function normalizeConfig(input) {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new Error("Invalid homelab configuration.");
  }
  const unraid = input.unraid ?? {};
  const proxmox = input.proxmox ?? {};
  if (!unraid || typeof unraid !== "object" || Array.isArray(unraid) ||
      !proxmox || typeof proxmox !== "object" || Array.isArray(proxmox)) {
    throw new Error("Invalid homelab configuration.");
  }
  const fromServer = { unraid: false, proxmox: false };
  const config = {
    unraid: {
      url: configValue(unraid.url, "Unraid URL", 2048),
      apiKey: configValue(unraid.apiKey, "Unraid API key", 4096),
    },
    proxmox: {
      url: configValue(proxmox.url, "Proxmox URL", 2048),
      tokenId: configValue(proxmox.tokenId, "Proxmox token ID", 512),
      tokenSecret: configValue(proxmox.tokenSecret, "Proxmox token secret", 4096),
      node: configValue(proxmox.node, "Proxmox node", 256),
    },
  };
  for (const name of ["unraid", "proxmox"]) {
    if (isEmpty(config[name]) && !isEmpty(serverDefaults[name])) {
      config[name] = { ...serverDefaults[name] };
      fromServer[name] = true;
    }
  }
  for (const service of [config.unraid, config.proxmox]) {
    if (service.url) {
      const url = new URL(service.url);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) {
        throw new Error("Homelab URLs must use HTTP or HTTPS and must not contain credentials.");
      }
    }
  }
  return { config, fromServer };
}

const settle = p => p.then(data => data, error => ({ configured: true, error: error.message }));

async function getAllStats(input) {
  const { config, fromServer } = normalizeConfig(input);
  const key = createHash("sha256").update(JSON.stringify(config)).digest("hex");
  let state = configurations.get(key);
  if (!state) {
    state = {
      history: { unraid: [], proxmox: [] },
      lastGood: { unraid: null, proxmox: null },
    };
    if (configurations.size >= MAX_CONFIGURATIONS) {
      configurations.delete(configurations.keys().next().value);
    }
  } else {
    configurations.delete(key);
  }
  configurations.set(key, state);

  let [unraid, proxmox] = await Promise.all([
    settle(getUnraid(config.unraid)),
    settle(getProxmox(config.proxmox)),
  ]);
  const time = Date.now();
  for (const [name, s] of Object.entries({ unraid, proxmox })) {
    if (!s.configured) continue;
    const ok = !s.error;
    // A failed sample is stored as a gap so the graph shows when the server was unreachable
    state.history[name].push({
      time,
      cpu: ok ? s.cpuPercent : null,
      mem: ok && s.memory.total ? (s.memory.used / s.memory.total) * 100 : null,
    });
    if (state.history[name].length > HISTORY_LENGTH) state.history[name].shift();
  }
  // On a failed check, keep showing the last good numbers with the error attached,
  // so one missed sample doesn't blank the card
  const withFallback = (name, s) => {
    if (!s.configured) return s;
    if (!s.error) { state.lastGood[name] = { ...s, updated: time }; return state.lastGood[name]; }
    return state.lastGood[name] ? { ...state.lastGood[name], error: s.error, stale: true } : s;
  };
  unraid = withFallback("unraid", unraid);
  proxmox = withFallback("proxmox", proxmox);
  // Let the page show that saved server settings are in use (the settings themselves stay here)
  if (fromServer.unraid) unraid = { ...unraid, fromServer: true };
  if (fromServer.proxmox) proxmox = { ...proxmox, fromServer: true };
  return { unraid, proxmox, time, history: state.history, historyLength: HISTORY_LENGTH, sampleMs: SAMPLE_MS };
}

module.exports = { getAllStats };