import type { ListChange } from "@halonicjs/app";
import type { PairedPhone, RemoteControl, RemoteState } from "@halonicjs/ports";
import { FakeRemoteControl } from "@halonicjs/testing-contracts";
import { verifies } from "@halonicjs/testing-spec";
import { describe, expect, it } from "vitest";
import { RemotePhones } from "./remote-phones.ts";

/** Waits for the streams the fake feeds. */
const flush = () => new Promise((resolve) => setTimeout(resolve, 0));

/** A started store over `remote`, and every change it told. */
async function started(remote: RemoteControl) {
  const phones = new RemotePhones(remote);
  await phones.start();
  const heard: ListChange<PairedPhone>[] = [];
  phones.subscribe((change) => heard.push(change));
  return { phones, heard };
}

/** `remote` with its state stream replaced by `state`. */
function withState(remote: FakeRemoteControl, state: RemoteControl["state"]): RemoteControl {
  return {
    state,
    setRemote: (on) => remote.setRemote(on),
    startPairing: () => remote.startPairing(),
    revoke: (phoneId) => remote.revoke(phoneId),
    revokeAll: () => remote.revokeAll(),
    setAllowRiskyRemotely: (allow) => remote.setAllowRiskyRemotely(allow),
  };
}

verifies("remote.phones-ranged", () => {
  it("reads one range, newest pairing first", async () => {
    const remote = new FakeRemoteControl();
    remote.addPhone({ name: "Pixel 8" });
    remote.addPhone({ name: "iPhone" });
    const { phones } = await started(remote);

    const page = phones.page({ from: "index", start: 0, count: 1 });

    expect(page.items.map((phone) => phone.name)).toEqual(["iPhone"]);
    expect(page).toMatchObject({ start: 0, total: 2, older: page.items[0]?.id });
    phones.dispose();
  });

  it("tells a new phone by id, not the whole list", async () => {
    const remote = new FakeRemoteControl();
    remote.addPhone({ name: "Pixel 8" });
    const { phones, heard } = await started(remote);

    const added = remote.addPhone({ name: "iPhone" });
    await flush();

    expect(heard).toEqual([
      {
        list: "remote.phones",
        total: 2,
        added: [{ index: 0, item: added }],
        updated: [],
        removed: [],
      },
    ]);
    phones.dispose();
  });

  it("tells nothing when only the tunnel changed", async () => {
    const remote = new FakeRemoteControl();
    remote.addPhone({ name: "Pixel 8" });
    await remote.setRemote(true);
    const { phones, heard } = await started(remote);

    remote.setTunnel("degraded", "provider-error");
    await flush();

    expect(heard).toEqual([]);
    phones.dispose();
  });

  it("tells a revoked phone's id", async () => {
    const remote = new FakeRemoteControl();
    const pixel = remote.addPhone({ name: "Pixel 8" });
    const { phones, heard } = await started(remote);

    await remote.revoke(pixel.id);
    await flush();

    expect(heard).toEqual([
      { list: "remote.phones", total: 0, added: [], updated: [], removed: [pixel.id] },
    ]);
    phones.dispose();
  });

  it("fails to start with the host's error", async () => {
    const failing = withState(new FakeRemoteControl(), () => ({
      [Symbol.asyncIterator]: () => ({
        next: (): Promise<IteratorResult<RemoteState>> => Promise.reject(new Error("host gone")),
      }),
    }));

    await expect(new RemotePhones(failing).start()).rejects.toThrow("host gone");
  });
});

describe("RemotePhones", () => {
  it("reports a stream that fails after the first list, and stops following", async () => {
    const remote = new FakeRemoteControl();
    const reported: unknown[] = [];
    let fail: (error: Error) => void = () => undefined;
    let first = true;
    const flaky = withState(remote, () => ({
      [Symbol.asyncIterator]: () => ({
        next: (): Promise<IteratorResult<RemoteState>> => {
          if (!first) return new Promise((_resolve, reject) => (fail = reject));
          first = false;
          return Promise.resolve({ done: false, value: remote.snapshot });
        },
      }),
    }));
    const phones = new RemotePhones(flaky, (error) => reported.push(error));
    await phones.start();

    fail(new Error("host gone"));
    await flush();

    expect(reported).toEqual([new Error("host gone")]);
    phones.dispose();
  });
});
