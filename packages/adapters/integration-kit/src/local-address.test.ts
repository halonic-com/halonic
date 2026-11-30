import { readFileSync } from "node:fs";
import { join } from "node:path";
import { classifyAddress } from "@halonicjs/adapter-http-kit";
import { isLocalUrl } from "@halonicjs/format";
import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { isLocalAddress, isLoopback } from "./local-address.ts";

const hostname = (url: string) => new URL(url).hostname;

verifies("integration-kit.local-http-hosts", () => {
  it.each([
    "http://localhost:3000/",
    "http://127.0.0.1/",
    "http://127.8.9.10/",
    "http://0x7f.1/",
    "http://[::1]:8080/",
  ])("counts %s as this machine", (url) => {
    expect(isLoopback(hostname(url))).toBe(true);
    expect(isLocalAddress(hostname(url))).toBe(true);
  });

  it.each([
    "http://10.0.0.2/",
    "http://172.16.0.1/",
    "http://172.31.255.255/",
    "http://192.168.1.5/",
    "http://[fd00::1]/",
    "http://[fc12:3456::1]/",
    "http://100.116.12.34/",
  ])("counts %s as the local network, not this machine", (url) => {
    expect(isLoopback(hostname(url))).toBe(false);
    expect(isLocalAddress(hostname(url))).toBe(true);
  });

  it.each([
    "http://169.254.169.254/",
    "http://172.32.0.1/",
    "http://8.8.8.8/",
    "http://[fc::1]/",
    "http://[fe80::1]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[fd00:ec2::254]/",
    "http://100.100.100.100/",
    "http://100.100.100.200/",
    "http://100.128.0.1/",
    "http://localhost.evil.example/",
    "http://my-nas.local/",
  ])("doesn't count %s", (url) => {
    expect(isLocalAddress(hostname(url))).toBe(false);
  });

  // The format checks a setting's URL by its text alone; it must refuse every
  // IPv6 metadata address the kit's own table knows, so this reads that table.
  it("leaves every IPv6 metadata address in http-kit's table out of the format's private network", () => {
    const metadataHosts = ipv6MetadataHostsOfHttpKit();
    expect(metadataHosts).toContain("[fd00:ec2::254]");
    // An entry written in another form would be skipped, not checked.
    expect(metadataHosts).toHaveLength(ipv6MetadataEntriesOfHttpKit());
    for (const host of metadataHosts) {
      expect(classifyAddress(host.slice(1, -1))).toBe("metadata");
      expect(isLocalUrl(`http://${host}/`)).toBe(false);
      expect(isLocalUrl(`https://${host}/`)).toBe(false);
    }
  });
});

/** The source of `http-kit`'s address table. */
function httpKitAddressTable(): string {
  return readFileSync(
    join(import.meta.dirname, "..", "..", "http-kit", "src", "address-class.ts"),
    "utf8",
  );
}

/** How many `metadata` lines of `http-kit`'s table hold an IPv6 address, whatever their form. */
function ipv6MetadataEntriesOfHttpKit(): number {
  return httpKitAddressTable()
    .split("\n")
    .filter((line) => line.includes('"metadata"') && /block\(\[0x[0-9a-f]{2},/.test(line)).length;
}

/** Every whole IPv6 address `http-kit`'s address table classes as `metadata`, as `URL` writes it. */
function ipv6MetadataHostsOfHttpKit(): string[] {
  const table = httpKitAddressTable();
  const blocks = table.matchAll(/block\(\[([^\]]+)\],\s*128,\s*"metadata"\)/g);
  return [...blocks].map((found) => {
    const bytes = (found[1] ?? "").split(",").map((byte) => Number(byte.trim()));
    const groups = Array.from({ length: 8 }, (_, index) =>
      (((bytes[index * 2] ?? 0) << 8) | (bytes[index * 2 + 1] ?? 0)).toString(16),
    );
    return hostname(`http://[${groups.join(":")}]/`);
  });
}
