# Server-Uptime-Monitor
Simplistic web project for getting uptime information about a a piece of hardware.

Group project for CS37200 (Group 8)

Docker Setup requirements:
Docker Network: tunnel
Stack Variables needed: TS_Authkey (For Tailscale)

Deploy compose.yaml


SIMPLE SETUP FOR LOCAL ONLY (No VPN or Tunnel)
Use compose.simple.yaml

This runs the application without the VPN or tunnel if you are hosting locally.

Proxmox and Unraid Connection info can be entered in the .env file or after logging into the app with an allowed email address in the .env file



# Building
```
$env:GOOGLE_CLIENT_ID = "your-client-id.apps.googleusercontent.com"
$env:SESSION_SECRET = "use-a-long-random-string"
npm init -y
npm install express
node server.js
```