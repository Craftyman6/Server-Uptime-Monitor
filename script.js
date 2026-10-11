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
        changeDisplayDiv(pingResults, "Please type a valid IP", "grey");
        return;
    }
    changeDisplayDiv(pingResults, "Waiting for response", "grey");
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
        changeDisplayDiv(pingResults, "Reply gotten!", "green");
    } else {
        changeDisplayDiv(pingResults, "No response", "grey");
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
        changeDisplayDiv(ipValidity, "Invalid IP format", "grey");
        return;
    }
    changeDisplayDiv(ipValidity, "Valid IP format", "green");
}
ipInput.addEventListener("input", (event) => validateIP(getIP()));
validateIP(getIP());

/*
Takes a display div element and updates its text to a given string
and its colors to a given preset
*/
function changeDisplayDiv(div, text, color) {
    div.textContent = text;
    switch (color) {
        case "green":
            div.style.backgroundColor = "darkgreen";
            div.style.borderColor = "darkseagreen";
            div.style.color = "darkseagreen";
            break;
        case "grey":
            // Go to default
        default:
            div.style.backgroundColor = "rgba(33, 48, 135, 0.4)";
            div.style.borderColor = "rgb(175, 181, 235)";
            div.style.color = "rgb(175, 181, 235)";
            break;
    }
}