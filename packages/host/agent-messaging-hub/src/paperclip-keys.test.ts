import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it, vi } from "vitest";
import { keyMatches, PaperclipKeys, type PaperclipKeyUse } from "./paperclip-keys.ts";

// A fake key only these tests use, so its absence from answers means something.
const fakeKey = "pcp_board_fake-key-for-tests-only";
const acme = { address: "https://paperclip.acme.test", company: "acme-company" };
const halonic = { workspace: "/work/acme", connection: "halonic" };

/** A store holding the fake key for `halonic`, made for `acme`. */
function keysForAcme(): PaperclipKeys {
  const keys = new PaperclipKeys();
  keys.replace(halonic, { key: fakeKey, ...acme });
  return keys;
}

/** A request that records what it was given and answers `ok`. */
function recordingRequest() {
  return vi.fn(async (_use: PaperclipKeyUse) => ({ kind: "ok" as const }));
}

verifies("agent-host.paperclip-key-hand-over", () => {
  describe("the guard before every request", () => {
    it("sends a request with the key to the address the key was made for", async () => {
      const request = recordingRequest();
      expect(await keysForAcme().callWith(halonic, acme, request)).toEqual({ kind: "ok" });
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: "https://paperclip.acme.test" });
    });

    it("makes no request and reports signed-out when the address changed to another server", async () => {
      const request = recordingRequest();
      const answer = await keysForAcme().callWith(
        halonic,
        { ...acme, address: "https://evil.test" },
        request,
      );
      expect(answer).toEqual({ kind: "failed", failure: "signed-out" });
      expect(request).not.toHaveBeenCalled();
    });

    it("makes no request when only the scheme or the port changed", async () => {
      const request = recordingRequest();
      const keys = keysForAcme();
      for (const address of ["http://paperclip.acme.test", "https://paperclip.acme.test:8443"]) {
        expect(await keys.callWith(halonic, { ...acme, address }, request)).toEqual({
          kind: "failed",
          failure: "signed-out",
        });
      }
      expect(request).not.toHaveBeenCalled();
    });

    it("makes no request and reports signed-out for another company", async () => {
      const request = recordingRequest();
      const answer = await keysForAcme().callWith(
        halonic,
        { ...acme, company: "other-company" },
        request,
      );
      expect(answer).toEqual({ kind: "failed", failure: "signed-out" });
      expect(request).not.toHaveBeenCalled();
    });

    it("reads the address as the browser does, so case, the default port and a slash don't count", async () => {
      const request = recordingRequest();
      const now = { ...acme, address: "https://PAPERCLIP.acme.test:443/" };
      expect(await keysForAcme().callWith(halonic, now, request)).toEqual({ kind: "ok" });
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: "https://paperclip.acme.test" });
    });

    it("makes no request for a connection it holds no key for, or one it forgot", async () => {
      const request = recordingRequest();
      const keys = keysForAcme();
      expect(await keys.callWith({ ...halonic, connection: "acme" }, acme, request)).toEqual({
        kind: "failed",
        failure: "signed-out",
      });
      keys.forget(halonic);
      expect(keys.has(halonic)).toBe(false);
      expect(await keys.callWith(halonic, acme, request)).toEqual({
        kind: "failed",
        failure: "signed-out",
      });
      expect(request).not.toHaveBeenCalled();
    });

    it("makes no request when the file's address isn't a web address", async () => {
      const request = recordingRequest();
      const keys = keysForAcme();
      for (const address of ["not an address", "file:///etc/hosts"]) {
        expect(await keys.callWith(halonic, { ...acme, address }, request)).toMatchObject({
          failure: "signed-out",
        });
      }
      expect(request).not.toHaveBeenCalled();
    });
  });

  describe("the store", () => {
    it("refuses plain http to another computer, and keeps it to this one", async () => {
      const keys = new PaperclipKeys();
      expect(() =>
        keys.replace(halonic, { key: fakeKey, ...acme, address: "http://paperclip.acme.test" }),
      ).toThrow(RangeError);
      expect(keys.has(halonic)).toBe(false);
      for (const address of [
        "http://localhost:3100",
        "http://127.0.0.1:3100",
        "http://[::1]:3100",
      ]) {
        keys.replace(halonic, { key: fakeKey, ...acme, address });
        expect(keys.madeFor(halonic)).toEqual({ address, company: acme.company });
      }
    });

    it("binds the key to its workspace, so another workspace's file of the same name gets no call", async () => {
      const request = recordingRequest();
      const other = { ...halonic, workspace: "/work/clone-of-acme" };
      expect(await keysForAcme().callWith(other, acme, request)).toEqual({
        kind: "failed",
        failure: "signed-out",
      });
      expect(request).not.toHaveBeenCalled();
    });

    it("refuses a key whose address isn't http or https, keeping the one held before", async () => {
      const keys = keysForAcme();
      expect(() =>
        keys.replace(halonic, { key: "other", address: "ftp://acme.test", company: "x" }),
      ).toThrow(RangeError);
      const request = recordingRequest();
      await keys.callWith(halonic, acme, request);
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: "https://paperclip.acme.test" });
    });
  });

  describe("putting the earlier key back", () => {
    const keyB = "pcp_board_fake-key-b";
    const keyC = "pcp_board_fake-key-c";

    it("puts the earlier key back while the key it replaced is still held", async () => {
      const keys = keysForAcme();
      const putBack = keys.replace(halonic, { key: keyB, ...acme });
      putBack?.();
      const request = recordingRequest();
      await keys.callWith(halonic, acme, request);
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: "https://paperclip.acme.test" });
    });

    it("keeps a newer key when a later sign-in replaced the one it would undo", async () => {
      const keys = keysForAcme();
      const putBackB = keys.replace(halonic, { key: keyB, ...acme });
      keys.replace(halonic, { key: keyC, ...acme });
      putBackB?.();
      const request = recordingRequest();
      await keys.callWith(halonic, acme, request);
      expect(request).toHaveBeenCalledWith({ key: keyC, origin: "https://paperclip.acme.test" });
    });

    it("keeps no key when Disconnect forgot the one it would undo", () => {
      const keys = keysForAcme();
      const putBackB = keys.replace(halonic, { key: keyB, ...acme });
      keys.forget(halonic);
      putBackB?.();
      expect(keys.has(halonic)).toBe(false);
    });
  });

  describe("the shared key-match rule", () => {
    const madeFor = { address: "https://paperclip.acme.test", company: "acme-company" };

    it("matches the same origin and company, whatever the path", () => {
      expect(
        keyMatches(madeFor, { ...madeFor, address: "https://Paperclip.acme.test:443/api" }),
      ).toBe(true);
    });

    it("doesn't match another server or another company", () => {
      expect(keyMatches(madeFor, { ...madeFor, address: "https://evil.acme.test" })).toBe(false);
      expect(keyMatches(madeFor, { ...madeFor, company: "other-company" })).toBe(false);
    });

    it("doesn't match plain http to a host other than this computer", () => {
      const http = { address: "http://paperclip.acme.test", company: "acme-company" };
      expect(keyMatches(http, http)).toBe(false);
    });
  });
});

verifies("agent-host.paperclip-sign-in-revoke", () => {
  describe("withdraw", () => {
    const signedIn = { key: fakeKey, ...acme, signInId: "sign-in-a" };

    it("takes out the key the named sign-in made, so no request can use it any more", async () => {
      const keys = new PaperclipKeys();
      keys.replace(halonic, signedIn);
      const withdrawn = keys.withdraw(halonic, "sign-in-a");
      expect(withdrawn?.madeFor).toEqual(acme);
      expect(keys.has(halonic)).toBe(false);
      const request = recordingRequest();
      expect(await withdrawn?.send(request)).toEqual({ kind: "ok" });
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: acme.address });
    });

    it("changes nothing for a key another sign-in made", () => {
      const keys = new PaperclipKeys();
      keys.replace(halonic, signedIn);
      keys.replace(halonic, {
        ...signedIn,
        key: "pcp_board_second-fake-key",
        signInId: "sign-in-b",
      });
      expect(keys.withdraw(halonic, "sign-in-a")).toBeUndefined();
      expect(keys.withdraw({ ...halonic, workspace: "/work/other" }, "sign-in-b")).toBeUndefined();
      expect(keys.withdraw(halonic, "sign-in-b")).toBeDefined();
    });

    it("never takes a key Studio handed back from its keychain, nor a missing one", () => {
      const keys = keysForAcme();
      expect(keys.withdraw(halonic, "sign-in-a")).toBeUndefined();
      expect(keys.has(halonic)).toBe(true);
      expect(new PaperclipKeys().withdraw(halonic, "sign-in-a")).toBeUndefined();
    });

    it("keeps a key a later sign-in stores after the take", async () => {
      const keys = new PaperclipKeys();
      keys.replace(halonic, signedIn);
      const withdrawn = keys.withdraw(halonic, "sign-in-a");
      keys.replace(halonic, {
        ...signedIn,
        key: "pcp_board_second-fake-key",
        signInId: "sign-in-b",
      });
      const request = recordingRequest();
      await withdrawn?.send(request);
      expect(request).toHaveBeenCalledWith({ key: fakeKey, origin: acme.address });
      expect(keys.has(halonic)).toBe(true);
      expect(keys.withdraw(halonic, "sign-in-a")).toBeUndefined();
    });
  });
});
