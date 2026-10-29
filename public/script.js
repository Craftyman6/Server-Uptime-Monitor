const ipInput = document.getElementById("ip-input");
const pingResults = document.getElementById("ping-results");
const ipValidity = document.getElementById("ip-validity");
let validIP = false;

/*
Initalizes ping to happen after button is pressed.
*/
async function ping() {
    const ip = getIP();
    if (ip == null) { return; }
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


const pingIP = async (ip) => {
    try {
        const r = await fetch(`/api/ping?ip=${ip.join(".")}`);
        if (!r.ok) return null;
        return (await r.json()).up;
    } catch {
        return null;
    }
};


const history = [];             // Keeping the logs of pings
const Timing_MS = 5000;

let monitoring = false;

// Pull this IP's history from the server and redraw the bar
async function loadHistory() {
    const ip = getIP();
    if (ip == null) return;
    try { localStorage.setItem("lastIP", ipInput.value); } catch {} // Catch error if no file
    try {
        const r = await fetch(`/api/history?ip=${ip.join(".")}`);
        if (!r.ok) return;
        const data = await r.json();
        monitoring = data.monitoring;
        document.getElementById("monitor-btn").innerHTML = `<b>${monitoring ? "Stop" : "Start"} Monitoring</b>`; // Update Button
        history.length = 0;
        for (const e of data.history) {
            history.push({ time: new Date(e.time), up: e.up });
        }
        renderUptimeBar();
    } catch {}
}

// Ask the server to start/stop monitoring this IP
// Check monitoring, True runs app.delete, False runs app.post
async function toggleMonitor() {
    const ip = getIP();
    if (ip == null) return;
    await fetch(`/api/monitor?ip=${ip.join(".")}`, {
        method: monitoring ? "DELETE" : "POST",
    });
    await loadHistory();
}

// Refresh the bar from the server every 5s
setInterval(loadHistory, Timing_MS);

// Bar Rendering
// Grab div from html
const uptimeBar = document.getElementById("uptimeBar");
const uptimePercent = document.getElementById("uptimePercent");

function renderUptimeBar() {
    
    // Reset the bar
    uptimeBar.innerHTML = "";
    
    // Use history for bar creation
    for (const entry of history) {
        
        // Create a new segment
        const seg = document.createElement("div");
        // give segment name based on status
        seg.className = "segment " + (entry.up ? "up" : "down");
        // Format the timestamp from function
        seg.title = `${entry.time.toLocaleTimeString()} — ${entry.up ? "Up" : "Down"}`;
        // add segment to bar
        uptimeBar.appendChild(seg);
    }

    // filter entries for status
    const upCount = history.filter(e => e.up).length;

    // percentage display
    uptimePercent.textContent = history.length
        ? `${(upCount / history.length * 100).toFixed(1)}% uptime`
        : "";
}


function setPingResult(status) {
    if (status) {
        pingResults.textContent = "Reply gotten!";
        pingResults.style.backgroundcolor = 'rgba(14, 28, 105, 0.16)';
    } else {
        pingResults.textContent = "No response";
        pingResults.style.backgroundcolor = 'rgba(29, 46, 143, 0.16)';
    }
}

/*
Returns the currently typed in IP on the page. If the string does not match the format
of an IP address (0-255.0-255.0-255.0-255), returns null. If it does, it returns the IP
address as an array of four integers (cooresponding to each octet).
*/
function getIP() {return stringToIP(ipInput.value)}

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
    const ip = getIP();
    if (ip == null) {
        ipValidity.textContent = "Invalid IP format";
        ipValidity.style.backgroundcolor = 'rgba(29, 46, 143, 0.16)';
        return;
    }
    ipValidity.textContent = "Valid IP format";
    ipValidity.style.backgroundcolor = 'rgba(14, 28, 105, 0.16)';
}

ipInput.addEventListener("input", () => {
    validateIP();
    history.length = 0;   // clear last results
    renderUptimeBar();
    loadHistory();        
});

let currentUser = null;
let savedServers = [];

// displays saved servers linked to gmail account
function showMyServers() {
    const list = document.getElementById("my-servers");
    list.replaceChildren();
    for (const server of savedServers) {
        const entry = document.createElement("p");
        entry.textContent = `${server.name} (${server.ip})`;
        list.appendChild(entry);
    }
}

// log in functions for logging in with gmail account
document.getElementById("save-server-button").onclick = () => {
    if (!currentUser) return alert("Sign in before saving a server.");
    const name = document.getElementById("server-name").value.trim();
    const ip = getIP();
    if (!name || !ip) return alert("Enter a server name and a valid IP address.");
    savedServers.push({ name, ip: ip.join(".") });
    localStorage.setItem(`servers:${currentUser.id}`, JSON.stringify(savedServers));
    showMyServers();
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
        savedServers = user ? JSON.parse(localStorage.getItem(`servers:${user.id}`) || "[]") : [];
        showMyServers();
        if (user) {
            const button = document.createElement("button");
            button.type = "button";
            button.textContent = "Sign out";
            button.title = `Signed in as ${user.email}`;
            button.onclick = () => authRequest("logout", {}).then(setupLogin).catch(error => alert(error.message));
            box.replaceChildren(`${user.email} `, button);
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
loadHistory();
