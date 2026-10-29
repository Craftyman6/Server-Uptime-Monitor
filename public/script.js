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
const MAX_Entries = 50          // Bar drops first entry after max
const Timing_MS = 5000;
let monitorTimer = null;

// Record the up/down history by date, push to history
async function recordPing() {

    // Check for provided IP
    const ip = getIP();
    if (ip == null) return;

    // wait for ping to finsh
    const up = await pingIP(ip);
    setPingResult(up);

    history.push({ time: new Date(), up });
    if (history.length > MAX_Entries) history.shift();
    renderUptimeBar();

}

async function monitorLoop() {
    await recordPing();
    if (monitorTimer) monitorTimer = setTimeout(monitorLoop, Timing_MS);
}

function toggleMonitor() {
    if (monitorTimer) {
        clearTimeout(monitorTimer);
        monitorTimer = null;
    } else {
        monitorTimer = true;   
        monitorLoop();
    }
}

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
    history.length = 0;   // clear old host's results
    renderUptimeBar();
});
validateIP(getIP());