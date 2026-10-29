const ipInput = document.getElementById("ip-input");
const pingResults = document.getElementById("ping-results");
const ipValidity = document.getElementById("ip-validity");
let validIP = false;

/*
Initalizes ping to happen after button is pressed.
*/
function ping() {
    const ip = getIP();
    if (ip == null) {
        pingResults.textContent = "Please type a valid IP";
        pingResults.style.backgroundcolor = rgba(29, 46, 143, 0.16);
        return;
    }
    pingResults.textContent = "Waiting for response...";
    pingResults.style.backgroundcolor = rgba(14, 28, 105, 0.16);
    pingIP(ip);
}

/*
Pings host of given ip. Calls setPingResult function based on success of
ping. As a simple simulation of functionality, it currnetly only waits 4
seconds and randomly sets result status.
*/
const testDelay = ms => new Promise(res => setTimeout(res, ms));
const pingIP = async (ip) => {
    console.log("Pinging host:");
    console.log(ip);

    // TODO: Ping host based on IP.

    // Simple test functionality
    await testDelay(4000);
    setPingResult(Math.random() < 0.5);
}

function setPingResult(status) {
    if (status) {
        pingResults.textContent = "Reply gotten!";
        pingResults.style.backgroundcolor = rgba(29, 46, 143, 0.16);
    } else {
        pingResults.textContent = "No response";
        pingResults.style.backgroundcolor = rgba(14, 28, 105, 0.16);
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
    // return if there are not four sections when devided by periods
    if (octetStrings.length != 4) {
        return null;
    }

    for (let i = 0; i < 4; i++) {
        const octetString = octetStrings[i];
        // return if octet empty or too large
        if (octetString.length < 1 || octetString.length > 3) {
            return null;
        }
        const octetInt = parseInt(octetString);
        // return if octect couldn't be parsed as an int/number
        if (octetInt == NaN) {
            return null;
        }
        // retunr if octect is outside of an octect's range
        if (octetInt < 0 || octetInt > 255) {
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
        ipValidity.style.backgroundcolor = rgba(29, 46, 143, 0.16);
        return;
    }
    ipValidity.textContent = "Valid IP format";
    ipValidity.style.backgroundcolor = rgba(14, 28, 105, 0.16);
}
ipInput.addEventListener("input", (event) => validateIP(getIP()));
validateIP(getIP());