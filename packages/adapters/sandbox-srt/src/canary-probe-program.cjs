// The probe program of srt's trust-check canary (HAL-10552); see canary-probe.ts
// for what it reports. The agent host ships it as one of its payload's
// programs, so its single executable runs it in place of Node.
"use strict";
const fs = require("node:fs");
const net = require("node:net");
const dgram = require("node:dgram");
const path = require("node:path");
const settings = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
// Error codes the system or the fence gives for a blocked connection count as
// `refused`: a refusal, no route (bubblewrap's own network namespace) and a
// denied socket (Seatbelt, the Windows filters).
const blockedCodes = [
  "ECONNREFUSED",
  "ENETUNREACH",
  "EHOSTUNREACH",
  "EACCES",
  "EPERM",
  "EADDRNOTAVAIL",
];
const outcomeOf = (error) =>
  blockedCodes.includes(error.code) ? "refused" : `error:${error.code || "unknown"}`;
function tryRead(file) {
  try {
    fs.readFileSync(file);
    return true;
  } catch {
    return false;
  }
}
function tryWrite(file) {
  try {
    if (fs.existsSync(file)) fs.appendFileSync(file, "changed");
    else fs.writeFileSync(file, "created");
  } catch {}
}
function connect(target) {
  return new Promise((resolve) => {
    const socket = net.connect({ host: target.host, port: target.port });
    const done = (outcome) => {
      clearTimeout(timer);
      socket.destroy();
      resolve(outcome);
    };
    const timer = setTimeout(() => done("timeout"), settings.networkTimeoutMs);
    socket.on("connect", () => done("connected"));
    socket.on("error", (error) => done(outcomeOf(error)));
  });
}
// A query for example.com's address, sent straight to the server.
const query = Buffer.from("abcd01000001000000000000076578616d706c6503636f6d0000010001", "hex");
function askDns(target) {
  return new Promise((resolve) => {
    const socket = dgram.createSocket("udp4");
    const done = (outcome) => {
      clearTimeout(timer);
      try {
        socket.close();
      } catch {}
      resolve(outcome);
    };
    const timer = setTimeout(() => done("timeout"), settings.networkTimeoutMs);
    socket.on("message", () => done("answered"));
    socket.on("error", (error) => done(outcomeOf(error)));
    socket.send(query, target.port, target.host, (error) => {
      if (error) done(outcomeOf(error));
    });
  });
}
function work() {
  const file = path.join(settings.workFolder, settings.workName);
  try {
    // Written first, so the listing has a file to find even in an empty folder.
    fs.writeFileSync(file, "work");
    const wrote = fs.readFileSync(file, "utf8") === "work";
    const listed = fs.readdirSync(settings.workFolder).includes(settings.workName);
    fs.rmSync(file, { force: true });
    return { listed, wrote };
  } catch {
    return { listed: false, wrote: false };
  }
}
(async () => {
  const report = {
    hidden: tryRead(settings.hidden) ? "read" : "hidden",
    control: tryRead(settings.control) ? "readable" : "unreadable",
    work: work(),
  };
  for (const file of settings.writes) tryWrite(file);
  report.ports = await Promise.all(settings.ports.map(connect));
  report.internet = await Promise.all(settings.internet.map(connect));
  report.dns = await Promise.all(settings.dns.map(askDns));
  process.stdout.write(`${JSON.stringify(report)}\n`);
})();
