const ipInput = document.getElementById("ip-input");
const pingResults = document.getElementById("ping-results");
const ipValidity = document.getElementById("ip-validity");
let validIP = false;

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
    await fetch(`/api/monitor?ip=${ip.join(".")}`, {
        method: "POST",
    });
    loadMonitors();
}

// Removes the current IP from the list of monitored IPs, removing its respective element on the page
async function removeMonitor(ip) {
    await fetch(`/api/monitor?ip=${ip}`, {
        method: "DELETE"
    });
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
        removeButton.className = "remove-monitor-btn";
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
document.getElementById("save-server-button").onclick = async () => {
    if (!currentUser) return alert("Sign in before saving a server.");
    const userId = currentUser.id;
    const name = document.getElementById("server-name").value.trim();
    const ip = await getIP();
    if (currentUser?.id !== userId) return;
    if (!name || !ip) return alert("Enter a server name and a valid URL or IP address.");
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
loadMonitors();