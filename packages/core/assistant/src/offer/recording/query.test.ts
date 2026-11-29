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
  ])("reads %s as URL does", (url) => {
    expect(queryParameters(url)).toEqual(asUrlReadsIt(url));
  });

  it("keeps an escape it can't decode as written, so it is never a stand-in", () => {
    expect(queryParameters("/?token=%E0%A4%A&key=%ZZ")).toEqual([
      ["token", "%E0%A4%A"],
      ["key", "%ZZ"],
    ]);
  });
});
