import { verifies } from "@halonicjs/testing-spec";
import { expect, it } from "vitest";
import { connect, FakePaperclip } from "./fake-paperclip.test-helper.ts";

verifies("paperclip-client.open-asks", () => {
  it("lists no open asks and sends Paperclip no request", async () => {
    const paperclip = new FakePaperclip().serveAcme();
    const messaging = connect(paperclip, { offline: false });

    const asks = await messaging.listOpenAsks();

    expect(asks).toEqual([]);
    expect(paperclip.seen).toEqual([]);
  });
});
