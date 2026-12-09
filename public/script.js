const ipInput = document.getElementById("ip-input");
const pingResults = document.getElementById("ping-results");
const ipValidity = document.getElementById("ip-validity");
let validIP = false;

const downtimeAlert = document.getElementById("downtime-alert");
const downtimePanel = document.getElementById("downtime-panel");
const downtimeCount = document.getElementById("downtime-count");
const downtimeList = document.getElementById("downtime-list");
const downtimeMessage = document.getElementById("downtime-message");
const clearDowntime = document.getElementById("clear-downtime");
let downtimeVersion = 0;
let clearingDowntime = false;

function showDowntime(notices) {
    downtimeCount.textContent = notices.length;
    downtimeCount.hidden = notices.length === 0 || !currentUser;
    downtimeAlert.setAttribute("aria-label", `Downtime notices: ${notices.length}`);
    downtimeList.replaceChildren();
    for (const notice of notices) {
        const item = document.createElement("li");
        const start = new Date(notice.start).toLocaleString();
        const end = notice.end === null ? "No recovery recorded" : `Recovered: ${new Date(notice.end).toLocaleString()}`;
        item.textContent = `${notice.ip} — Down: ${start}. ${end}.`;
        downtimeList.appendChild(item);
    }
    downtimeMessage.textContent = notices.length ? "" : "No downtime notices.";
    clearDowntime.disabled = notices.length === 0;
}

async function loadDowntime() {
    if (clearingDowntime) return;
    const version = ++downtimeVersion;
    try {
        const response = await fetch("/api/downtime");
        if (!response.ok) throw new Error("Could not load downtime notices.");
        const notices = await response.json();
        if (version === downtimeVersion) showDowntime(notices);
    } catch (error) {
        if (version === downtimeVersion) downtimeMessage.textContent = error.message;
    }
}

downtimeAlert.onclick = () => {
    downtimePanel.hidden = !downtimePanel.hidden;
    downtimeAlert.setAttribute("aria-expanded", String(!downtimePanel.hidden));
    if (!downtimePanel.hidden) loadDowntime();
};
document.addEventListener("click", event => {
    if (!downtimePanel.contains(event.target) && !downtimeAlert.contains(event.target)) {
        downtimePanel.hidden = true;
        downtimeAlert.setAttribute("aria-expanded", "false");
    }
});
document.addEventListener("keydown", event => {
    if (event.key === "Escape" && !downtimePanel.hidden) {
        downtimePanel.hidden = true;
        downtimeAlert.setAttribute("aria-expanded", "false");
        downtimeAlert.focus();
    }
});
clearDowntime.onclick = async () => {
    clearingDowntime = true;
    ++downtimeVersion;
    clearDowntime.disabled = true;
    try {
        const response = await fetch("/api/downtime", { method: "DELETE" });
        if (!response.ok) throw new Error("Could not clear downtime notices.");
        showDowntime([]);
    } catch (error) {
        downtimeMessage.textContent = error.message;
        clearDowntime.disabled = false;
    } finally {
        clearingDowntime = false;
    }
};
loadDowntime();
setInterval(loadDowntime, 5000);

/*
Initalizes ping to happen after button is pressed.
*/
async function ping() {
    const ip = await getIP();
    if (ip == null) {
        pingResults.textContent = "Could not ping this address.";
        return;
    }
    pingResults.textContent = "Waiting for response...";
    pingResults.style.backgroundcolor = 'rgba(29, 46, 143, 0.16)';
    setPingResult(await pingIP(ip));
}

/*
Pings host of given ip. Calls setPingResult function based on success of
ping. As a simple simulation of functionality, it currnetly only waits 4
seconds and randomly sets result status.
*/
const testDelay = ms => new Promise(res => setTimeout(res, ms));

// Returns the ping results of a specific ip. True if successful, false if no response, null if an error occured
const pingIP = async (ip) => {
    try {
        const r = await fetch(`/api/ping?ip=${ip.join(".")}`);
        if (!r.ok) return null;
        return (await r.json()).up;
    } catch {
        return null;
    }
};

const Timing_MS = 5000;

// Adds the current IP to the list of monitored IPs, creating a monitor element for it on the page
async function addMonitor() {
    const ip = await getIP();
    if (ip == null) {console.log("invalid ip"); return;}
    const r = await fetch(`/api/monitor`);
    if (!r.ok) {console.log("fetch didn't work"); return;}
    const targets = await r.json();
    if (targets.includes(ip.join("."))) {console.log("ip already here"); return; }
    const added = await fetch(`/api/monitor?ip=${ip.join(".")}`, {
        method: "POST",
    });
    if (!added.ok) return alert((await added.json().catch(() => ({}))).error || "Couldn't add the monitor.");
    loadMonitors();
}

// Removes the current IP from the list of monitored IPs, removing its respective element on the page
async function removeMonitor(ip) {
    const removed = await fetch(`/api/monitor?ip=${ip}`, {
        method: "DELETE"
    });
    if (!removed.ok) return alert((await removed.json().catch(() => ({}))).error || "Couldn't remove the monitor.");
    loadMonitors();
}

// Grabs the current monitor list and history from the server and sets that data to monitor elements
async function loadMonitors() {
    const r = await fetch(`/api/monitor`);
    if (!r.ok) return;
    const targets = await r.json();
    let newMonitors = [];
    for (const target of targets) {
        monitor = document.createElement('div');
        monitor.className = "monitor";

        label = document.createElement('h3');
        label.textContent = target;
        monitor.appendChild(label);

        removeButton = document.createElement("button");
        removeButton.className = "remove-monitor-btn signed-in-only";
        removeButton.textContent = "Remove";
        removeButton.onclick = () => removeMonitor(target);
        monitor.appendChild(removeButton);

        try{
            const uptimeBar = document.createElement("div");
            uptimeBar.id = "uptimeBar";
            const r = await fetch(`/api/history?ip=${target}`);
            if (!r.ok) {console.log("fetch history fail"); throw new Error("Failed to fetch history");}
            const data = await r.json();
            history.length = 0;
            for (const entry of data.history) {
                // Create a new segment
                const seg = document.createElement("div");
                // give segment name based on status
                seg.className = "segment " + (entry.up ? "up" : "down");
                // Format the timestamp from function
                seg.title = `${new Date(entry.time).toLocaleTimeString()} — ${entry.up ? "Up" : "Down"}`;
                // add segment to bar
                uptimeBar.appendChild(seg);
            }
            monitor.appendChild(uptimeBar);
        } catch (error) {
            console.error(error);
        }

        newMonitors.push(monitor);
    }
    const monitors = document.getElementById("monitors");
    monitors.innerHTML = '';
    for (const monitor of newMonitors) {
        monitors.appendChild(monitor);
    }
}

// Refresh the bar from the server every 5s
setInterval(loadMonitors, Timing_MS);

function setPingResult(status) {
    if (status) {
        pingResults.textContent = "Reply gotten!";
        pingResults.style.backgroundcolor = 'rgba(14, 28, 105, 0.16)';
    } else {
        pingResults.textContent = "No response";
        pingResults.style.backgroundcolor = 'rgba(29, 46, 143, 0.16)';
    }
}

// Resolve the input to the IPv4 array used by pinging and monitoring.

async function getIP() {
    const input = ipInput.value.trim();
    const ip = stringToIP(input);
    if (ip) return ip;

    try {
        ipValidity.textContent = "Resolving URL...";
        const response = await fetch("/api/resolve?url=" + encodeURIComponent(input));
        const data = await response.json();
        if (ipInput.value.trim() !== input) return null;
        if (!response.ok) throw new Error(data.error || "Could not resolve URL.");
        ipValidity.textContent = "Resolved IP: " + data.ip;
        return stringToIP(data.ip);
    } catch (error) {
        if (ipInput.value.trim() === input) ipValidity.textContent = error.message;
        return null;
    }
}

/*
Takes a string to parse it an an IP address. If the string does not match the format
of an IP address (0-255.0-255.0-255.0-255), returns null. If it does, it returns the IP
address as an array of four integers (cooresponding to each octet).
*/
function stringToIP(ip) {
    const octetStrings = ip.split(".");
    var octetInts = [0,0,0,0];
    // return if there are not four sections when divided by periods
    if (octetStrings.length != 4) {
        return null;
    }

    for (let i = 0; i < 4; i++) {
        const octetString = octetStrings[i];
        // return if octet isn't 1-3 digits (blocks "", "1a", " 1", "-1", etc.)
        if (!/^\d{1,3}$/.test(octetString)) {
            return null;
        }
        const octetInt = parseInt(octetString, 10);
        // return if octet is outside of an octet's range
        if (octetInt > 255) {
            return null;
        }
        octetInts[i] = octetInt;
    }
    return octetInts;
}

/*
Adds a listener to the updating of the IP text input block, updating the
ip validity display and the validIP variable. Function is also called
on load of page.
*/
function validateIP() {
    const ip = stringToIP(ipInput.value.trim());
    if (ip == null) {
        ipValidity.textContent = "Enter a URL or IP address, then click Ping.";
        ipValidity.style.backgroundcolor = 'rgba(29, 46, 143, 0.16)';
        return;
    }
    ipValidity.textContent = "Valid IP format";
    ipValidity.style.backgroundcolor = 'rgba(14, 28, 105, 0.16)';
}

ipInput.addEventListener("input", () => {
    validateIP();    
});

let currentUser = null;
let savedServers = [];

async function myServersRequest(method = "GET", server, id) {
    const response = await fetch("/api/my-servers" + (id ? "/" + encodeURIComponent(id) : ""), {
        method,
        ...(server ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(server) } : {}),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Could not load My Servers.");
    return data;
}

// displays saved servers linked to gmail account
function showMyServers() {
    const list = document.getElementById("my-servers");
    list.replaceChildren();
    for (const server of savedServers) {
        const entry = document.createElement("p");
        const selectButton = document.createElement("button");
        selectButton.type = "button";
        selectButton.textContent = `${server.name} (${server.ip})`;
        selectButton.onclick = () => {
            ipInput.value = server.ip;
            validateIP();
            ipInput.focus();
        };
        entry.appendChild(selectButton);
        const removeButton = document.createElement("button");
        removeButton.type = "button";
        removeButton.textContent = "×";
        removeButton.setAttribute("aria-label", `Remove ${server.name}`);
        const userId = currentUser?.id;
        removeButton.onclick = async () => {
            if (!currentUser || currentUser.id !== userId) return;
            removeButton.disabled = true;
            try {
                const servers = await myServersRequest("DELETE", null, server.id);
                if (currentUser?.id !== userId) return;
                savedServers = servers;
                showMyServers();
            } catch (error) {
                if (currentUser?.id === userId) alert(error.message);
            } finally {
                removeButton.disabled = false;
            }
        };
        entry.append(" ", removeButton);
        list.appendChild(entry);
    }
}

// log in functions for logging in with gmail account
document.getElementById("save-server-button").onclick = async () => {
    if (!currentUser) return alert("Sign in before saving a server.");
    const userId = currentUser.id;
    const name = document.getElementById("server-name").value.trim();
    const ip = await getIP();
    if (currentUser?.id !== userId) return;
    if (!name || !ip) return alert("Enter a server name and a valid URL or IP address.");
    try {
        const servers = await myServersRequest("POST", { name, ip: ip.join(".") });
        if (currentUser?.id !== userId) return;
        savedServers = servers;
        showMyServers();
    } catch (error) {
        if (currentUser?.id === userId) alert(error.message);
    }
};

async function authRequest(path, body) {
    const response = await fetch(`/api/auth/${path}`, body === undefined ? {} : {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Google sign-in failed. Refresh and try again.");
    return data;
}

async function setupLogin() {
    try {
        const box = document.getElementById("sign-in-button");
        const { clientId, nonce, user } = await authRequest("config");
        currentUser = user;
        downtimeCount.hidden = !user || Number(downtimeCount.textContent) === 0;
        // Show the controls when signed in (or when Google sign-in isn't set up at all)
        document.body.classList.toggle("signed-in", Boolean(user) || !clientId);
        savedServers = [];
        restoreHomelab(user);
        showMyServers();
        if (typeof loadStats === "function") loadStats();
        if (user) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Sign out";
            button.title = `Signed in as ${user.email}`;
            button.onclick = () => authRequest("logout", {}).then(setupLogin).catch(error => alert(error.message));
            box.replaceChildren(`${user.email} `, button);
            const servers = await myServersRequest();
            if (currentUser?.id !== user.id) return;
            savedServers = servers;
            showMyServers();
            return;
        }
        if (!clientId || !window.google?.accounts?.id) throw new Error("Google sign-in is unavailable. Refresh and try again.");
        google.accounts.id.initialize({ client_id: clientId, nonce, callback: response => {
            authRequest("google", { credential: response.credential }).then(setupLogin).catch(error => alert(error.message));
        } });
        box.replaceChildren();
        google.accounts.id.renderButton(box, { theme: "outline", size: "medium" });
    } catch (error) {
        alert(error.message);
    }
}
window.addEventListener("load", setupLogin);

try { ipInput.value = localStorage.getItem("lastIP") ?? ""; } catch {}
validateIP();
loadMonitors();
//  Homelab stats (Unraid + Proxmox) 
const formatBytes = bytes => {
    if (bytes == null || isNaN(bytes)) return "n/a";
    const units = ["B", "KB", "MB", "GB", "TB", "PB"];
    let i = 0;
    while (bytes >= 1024 && i < units.length - 1) { bytes /= 1024; i++; }
    return `${bytes.toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
};

// Line graph of recent percentages (0-100). Nulls are gaps (server unreachable).
// Newest sample sits at the right edge; the graph fills in from the right.
function sparkline(values, length, sampleMs) {
    const NS = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(NS, "svg");
    svg.setAttribute("class", "stat-graph");
    svg.setAttribute("viewBox", `0 0 ${length - 1} 100`);
    svg.setAttribute("preserveAspectRatio", "none");
    const title = document.createElementNS(NS, "title");
    title.textContent = `Last ${Math.round((length * sampleMs) / 60000)} minutes`;
    svg.appendChild(title);

    const offset = length - values.length;
    const last = values[values.length - 1];
    const high = last != null && last >= 90;
    let run = [];
    const flush = () => {
        if (run.length > 1) {
            const line = run.map(([x, y], i) => `${i ? "L" : "M"}${x} ${y}`).join(" ");
            const area = document.createElementNS(NS, "path");
            area.setAttribute("d", `${line} L${run[run.length - 1][0]} 100 L${run[0][0]} 100 Z`);
            area.setAttribute("class", high ? "area high" : "area");
            const stroke = document.createElementNS(NS, "path");
            stroke.setAttribute("d", line);
            stroke.setAttribute("class", high ? "line high" : "line");
            stroke.setAttribute("vector-effect", "non-scaling-stroke");
            svg.append(area, stroke);
        }
        run = [];
    };
    values.forEach((v, i) => {
        if (v == null) return flush();
        run.push([i + offset, 100 - Math.min(100, Math.max(0, v))]);
    });
    flush();
    return svg;
}

// Builds one row: label, value text, and either a history graph or a fill bar (0-100)
function statRow(label, value, percent, graph) {
    const row = document.createElement("div");
    row.className = "stat-row";
    const name = document.createElement("span");
    name.className = "stat-label";
    name.textContent = label;
    const text = document.createElement("span");
    text.textContent = value;
    row.append(name, text);
    if (graph) {
        row.appendChild(graph);
    } else if (percent != null && !isNaN(percent)) {
        const bar = document.createElement("div");
        bar.className = "stat-bar";
        const fill = document.createElement("div");
        fill.style.width = `${Math.min(100, Math.max(0, percent))}%`;
        if (percent >= 90) fill.className = "high";
        bar.appendChild(fill);
        row.appendChild(bar);
    }
    return row;
}

function statCard(title, s, past, length, sampleMs) {
    const card = document.createElement("div");
    card.className = "stat-card";
    const h = document.createElement("h3");
    h.textContent = title;
    card.appendChild(h);

    if (!s.configured) {
        card.appendChild(statRow("Status", "Not configured"));
        return card;
    }
    if (s.fromServer) {
        const note = statRow("Settings", "Saved on the server");
        note.classList.add("stale");
        card.appendChild(note);
    }
    if (s.error && !s.stale) {
        card.appendChild(statRow("Error", s.error));
        return card;
    }
    if (s.stale) {
        const seconds = Math.round((Date.now() - s.updated) / 1000);
        const warn = statRow("Last check failed", `showing data from ${seconds}s ago`);
        warn.classList.add("stale");
        warn.title = s.error;
        card.appendChild(warn);
    }
    const graph = key => sparkline(past.map(p => p[key]), length, sampleMs);
    card.appendChild(statRow("CPU load", `${s.cpuPercent.toFixed(1)}%`, s.cpuPercent, graph("cpu")));
    const memPct = (s.memory.used / s.memory.total) * 100;
    card.appendChild(statRow("RAM used", `${formatBytes(s.memory.used)} / ${formatBytes(s.memory.total)}`, memPct, graph("mem")));
    for (const d of s.disks) {
        card.appendChild(statRow(`Disk: ${d.name}`, `${formatBytes(d.free)} free of ${formatBytes(d.total)}`, (d.used / d.total) * 100));
    }
    return card;
}

let statsLoading = false;
async function loadStats() {
    if (statsLoading) return;
    const unraidBox = document.getElementById("unraid-stats");
    const proxmoxBox = document.getElementById("proxmox-stats");
    statsLoading = true;
    try {
        const r = await fetch("/api/stats", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
                unraid: {
                    url: document.getElementById("unraid-url").value,
                    apiKey: document.getElementById("unraid-api-key").value,
                },
                proxmox: {
                    url: document.getElementById("proxmox-url").value,
                    tokenId: document.getElementById("proxmox-token-id").value,
                    tokenSecret: document.getElementById("proxmox-token-secret").value,
                    node: document.getElementById("proxmox-node").value,
                },
            }),
        });
        const data = await r.json();
        if (!r.ok) {
            unraidBox.textContent = data.error || "Couldn't load stats.";
            proxmoxBox.textContent = data.error || "Couldn't load stats.";
            return;
        }
        unraidBox.replaceChildren(
            statCard("Unraid", data.unraid, data.history.unraid, data.historyLength, data.sampleMs)
        );
        proxmoxBox.replaceChildren(
            statCard("Proxmox", data.proxmox, data.history.proxmox, data.historyLength, data.sampleMs)
        );
    } catch (error) {
        unraidBox.textContent = error.message || "Couldn't reach the server.";
        proxmoxBox.textContent = error.message || "Couldn't reach the server.";
    } finally {
        statsLoading = false;
    }
}
loadStats();
setInterval(loadStats, Timing_MS);

//  Remember homelab connection info 
// Saved in this browser per Google account API keys are kept in localStorage on this device; "Forget" removes them.
const HOMELAB_FIELDS = ["unraid-url", "unraid-api-key", "proxmox-url", "proxmox-token-id", "proxmox-token-secret", "proxmox-node"];
const homelabKey = user => `homelab:${user.id}`;

function restoreHomelab(user) {
    let saved = {};
    if (user) {
        try { saved = JSON.parse(localStorage.getItem(homelabKey(user)) || "{}"); } catch {}
    }
    for (const id of HOMELAB_FIELDS) document.getElementById(id).value = saved[id] ?? "";
}

function saveHomelab() {
    if (!currentUser) return;
    const data = {};
    for (const id of HOMELAB_FIELDS) data[id] = document.getElementById(id).value.trim();
    try { localStorage.setItem(homelabKey(currentUser), JSON.stringify(data)); } catch {}
}

// Save whenever Connect is clicked (the buttons' own onclick still loads the stats)
document.getElementById("unraid-btn").addEventListener("click", saveHomelab);
document.getElementById("proxmox-btn").addEventListener("click", saveHomelab);

document.getElementById("homelab-forget").onclick = () => {
    if (currentUser) {
        try { localStorage.removeItem(homelabKey(currentUser)); } catch {}
    }
    for (const id of HOMELAB_FIELDS) document.getElementById(id).value = "";
    loadStats();
};
