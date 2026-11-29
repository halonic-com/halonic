import { describe, expect, it } from "vitest";
import { queryParameters } from "./query.ts";

/** What the recorder's safety net reads, with `URL` (tests run on Node, which has it). */
function asUrlReadsIt(url: string): [string, string][] {
  return [...new URL(url, "https://relative.invalid").searchParams];
}

describe("queryParameters", () => {
  it.each([
    "https://api.example.com/?key=fake&limit=10",
    "/callback?code=fake",
    "https://api.example.com/?key=%3Cscrubbed%3Asecret%3E&token=&limit=10",
    `https://api.example.com/?next=${encodeURIComponent("https://login.example.com/?token=fake")}`,
    "https://api.example.com/?q=two+words&name=caf%C3%A9",
    "https://api.example.com/?flag&&empty=&=nameless",
    "https://api.example.com/?a=1&a=2#token=not-the-query",
    "https://api.example.com/#frag?token=not-the-query",
    "https://api.example.com/orders",
    // Bytes that aren't UTF-8: each broken sequence is one U+FFFD, as URL writes it.
    "/?%74%6F%6B%65%6E%FF=fake",
    "/?token=%E0%A4%A&key=%ZZ&pct=100%",
    "/?a=%C0%AF%ED%A0%80%F4%90%80%80%F0%9F%98%80%E2%82",
    "/?a=%E2a%82&b=%E2%82%AC%80&c=%F0%9F%98&d=%C3%A9%C3",
    // URL removes tabs, LFs and CRs anywhere, and trims C0 controls and spaces at both ends.
    "/orders?%7\t4oken=fake",
    "/orders?pass%7\r7ord=fake",
    "/orders?api%5\tFkey=fake",
    "/orders?to\nken=fa\nke",
    "/orders?token=fake\u001f",
    " \u0000/orders?token=fake \u0001",
  ])("reads %s as URL does", (url) => {
    expect(queryParameters(url)).toEqual(asUrlReadsIt(url));
  });

  it("reads a secret name with a stray byte after it as that name, so its value is checked", () => {
    expect(queryParameters("/?%74%6F%6B%65%6E%FF=fake")).toEqual([["token\uFFFD", "fake"]]);
  });
});
