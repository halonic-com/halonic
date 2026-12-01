// @vitest-environment jsdom

import { KindedError } from "@halonicjs/std";
import { createToastStore, ToastStoreProvider } from "@halonicjs/studio-kit";
import { verifies } from "@halonicjs/testing-spec";
import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { fakeRuns } from "../fake-runs.test-helper.ts";
import { Inbox } from "../inbox.ts";
import { InboxViewState } from "../inbox-view-state.ts";
import {
  BudgetUsedUp,
  type InboxRequests,
  type RequestWorkflow,
} from "../request/inbox-requests.ts";
import { waitingRun } from "../test-runs.test-helper.ts";
import { fakeModal, restoreModal } from "../test-support/modal.ts";
import { render, unmountAll } from "../test-support/render.tsx";
import { InboxView } from "./inbox-page.tsx";
import {
  button,
  message,
  open,
  requestsStarting,
  send,
  settled,
  support,
  travel,
  type,
} from "./request-form.test-helper.tsx";

function fakeRequests(offered: readonly RequestWorkflow[], start?: InboxRequests["start"]) {
  const started = vi.fn(start ?? (async () => ({ runId: "r9", hubId: "acme" })));
  return { requests: requestsStarting(offered, started), started };
}

beforeEach(fakeModal);
afterEach(() => {
  unmountAll();
  restoreModal();
});

verifies("inbox.request", () => {
  describe("what the pane offers", () => {
    it("shows the one workflow's label, its description as the placeholder, and Send", async () => {
      const { root } = await open(fakeRequests([support]).requests);
      expect(root.querySelector('[data-pane="item"] h2')?.textContent).toBe(
        "Answer a customer's email",
      );
      expect(message(root).placeholder).toBe(support.description);
      expect(root.querySelector("select")).toBeNull();
      expect(button(root, "Send").disabled).toBe(false);
    });

    it("asks What do you need? when the workflow has no description", async () => {
      const { root } = await open(fakeRequests([travel]).requests);
      expect(message(root).placeholder).toBe("What do you need?");
    });

    it("offers a Request type picker with several workflows", async () => {
      const { root } = await open(fakeRequests([support, travel]).requests);
      const labels = [...root.querySelectorAll("option")].map((option) => option.textContent);
      expect(labels).toEqual([support.label, travel.label]);
      expect(root.textContent).toContain("Request type");
    });

    it("shows no form and no New request without a workflow to start", async () => {
      for (const requests of [undefined, fakeRequests([]).requests]) {
        const { root } = await open(requests);
        expect(root.querySelector("textarea")).toBeNull();
        expect(root.textContent).not.toContain("New request");
        unmountAll();
      }
    });

    it("says it couldn't load the workflows when the read fails, and Try again reads them", async () => {
      let fail = true;
      const requests: InboxRequests = {
        ...fakeRequests([support]).requests,
        offered: async () => {
          if (fail) throw new KindedError("unavailable", "Halonic isn't answering.");
          return [support];
        },
      };
      const { root } = await open(requests);
      const pane = root.querySelector('[data-pane="item"]') as HTMLElement;
      expect(pane.querySelector('[role="status"]')?.textContent).toBe(
        "Couldn't load the workflows you can start.Try again",
      );
      expect(root.querySelector("textarea")).toBeNull();

      fail = false;
      await act(async () => button(root, "Try again").click());
      await settled();
      expect(message(root).placeholder).toBe(support.description);
      expect(root.textContent).not.toContain("Couldn't load the workflows");
    });
  });

  describe("on a phone", () => {
    it("shows a New request row and no form until it is pressed", async () => {
      const { root } = await open(fakeRequests([support]).requests, { phone: true });
      expect(root.querySelector("textarea")).toBeNull();
      expect(root.querySelector("dialog")).toBeNull();
      await act(async () => {
        button(root, "New request").click();
      });
      const sheet = root.querySelector("dialog");
      expect(sheet?.querySelector("h2")?.textContent).toBe("New request");
      // One workflow: a read-only line, which the sheet reads out when it opens.
      const line = sheet?.querySelector("p.text-section");
      expect(line?.textContent).toBe("Answer a customer's email");
      expect(sheet?.getAttribute("aria-describedby")).toContain(line?.id);
      expect(message(root).value).toBe("");
      expect(message(root).placeholder).toBe(support.description);
    });

    it("sends from the sheet, which keeps saying Working… until the card arrives, with Close working", async () => {
      const { requests, started } = fakeRequests([support]);
      const { root, toasts } = await open(requests, { phone: true });
      await act(async () => {
        button(root, "New request").click();
      });
      await type(message(root), "Hi, my order arrived damaged.");
      await send(root);
      expect(started).toHaveBeenCalledWith(support.key, "Hi, my order arrived damaged.");
      expect(root.querySelector("dialog")).not.toBeNull();
      expect(message(root).value).toBe("Hi, my order arrived damaged.");
      expect(root.querySelector('dialog button[type="submit"]')?.getAttribute("aria-busy")).toBe(
        "true",
      );
      // The message was sent, and closing now clears it, so Close no longer says it keeps it.
      const close = root.querySelector('dialog button[aria-label="Close"]');
      expect(close?.getAttribute("aria-disabled")).toBeNull();
      expect(toasts.list().map((toast) => toast.title)).toEqual(["Support reply started"]);
    });

    it("closes the sheet and opens the card by itself when the card arrives while it is open", async () => {
      const { requests } = fakeRequests([support]);
      const { root, runs } = await open(requests, { phone: true });
      await act(async () => {
        // A tap focuses the row, so the sheet takes it as the place to go back to.
        button(root, "New request").focus();
        button(root, "New request").click();
      });
      await type(message(root), "Hi, my order arrived damaged.");
      await send(root);
      await act(async () => {
        runs.change([
          waitingRun("r9", { state: "review", accepts: ["approve", "reject"] }),
          waitingRun("r1", {}),
        ]);
      });
      await settled();
      expect(root.querySelector("dialog")).toBeNull();
      expect(root.textContent).toContain("Approve");
      // The sheet's own way back is New request, hidden under the card: the card's title has focus.
      expect(document.activeElement).toBe(root.querySelector('[data-pane="item"] section h2'));
    });

    it("keeps only the row when Close is pressed before the card arrives", async () => {
      const { requests } = fakeRequests([support]);
      const { root, runs } = await open(requests, { phone: true });
      await act(async () => {
        button(root, "New request").click();
      });
      await type(message(root), "Hi");
      await send(root);
      await act(async () => {
        root.querySelector<HTMLButtonElement>('dialog button[aria-label="Close"]')?.click();
      });
      await act(async () => {
        runs.change([waitingRun("r9", { state: "review", accepts: ["approve", "reject"] })]);
      });
      await settled();
      expect(root.querySelector("dialog")).toBeNull();
      expect(root.textContent).not.toContain("Approve");
      // The text was sent, so the next request starts empty.
      await act(async () => {
        button(root, "New request").click();
      });
      expect(message(root).value).toBe("");
    });

    it("puts focus in Message whether the row is pressed or another page asks", async () => {
      const { requests } = fakeRequests([support]);
      const pressed = await open(requests, { phone: true });
      await act(async () => {
        button(pressed.root, "New request").click();
      });
      expect(document.activeElement).toBe(message(pressed.root));
      unmountAll();
      const asked = await open(requests, { phone: true });
      await act(async () => {
        asked.view.requestNewRequest();
      });
      expect(document.activeElement).toBe(message(asked.root));
    });

    it("keeps the sheet and says what is missing on an empty Send", async () => {
      const { requests, started } = fakeRequests([support]);
      const { root } = await open(requests, { phone: true });
      await act(async () => {
        button(root, "New request").click();
      });
      await send(root);
      expect(started).not.toHaveBeenCalled();
      expect(root.querySelector("dialog")?.textContent).toContain("Write a message first.");
    });
  });

  describe("sending", () => {
    it("starts the picked workflow with the trimmed message, clears it and says it started", async () => {
      const { requests, started } = fakeRequests([support, travel]);
      const { root, toasts } = await open(requests);
      await type(message(root), "  Hi, my order arrived damaged.  ");
      await send(root);
      expect(started).toHaveBeenCalledWith(support.key, "Hi, my order arrived damaged.");
      expect(message(root).value).toBe("");
      expect(toasts.list().map((toast) => toast.title)).toEqual(["Support reply started"]);
    });

    it("gives the toast Open run, which opens the run it started", async () => {
      const { requests } = fakeRequests([support]);
      const openRun = vi.fn();
      const { root, toasts } = await open(requests, { openRun });
      await type(message(root), "Hello");
      await send(root);
      const action = toasts.list()[0]?.action;
      expect(action?.label).toBe("Open run");
      action?.onClick();
      expect(openRun).toHaveBeenCalledWith("acme", "r9");
    });

    it("has no Open run where the page can't open a run", async () => {
      const { requests } = fakeRequests([support]);
      const { root, toasts } = await open(requests);
      await type(message(root), "Hello");
      await send(root);
      expect(toasts.list()[0]?.action).toBeUndefined();
    });

    it("says Working… and keeps focus on Send while the run starts", async () => {
      let finish: (() => void) | undefined;
      const { requests } = fakeRequests(
        [support],
        () =>
          new Promise((resolve) => {
            finish = () => resolve({ runId: "r9", hubId: "acme" });
          }),
      );
      const { root } = await open(requests);
      await type(message(root), "Hello");
      const sendButton = button(root, "Send");
      sendButton.focus();
      await send(root);
      // The kit keeps both labels in the button and shows the busy one: aria-busy says which.
      expect(sendButton.getAttribute("aria-busy")).toBe("true");
      expect(sendButton.textContent).toContain("Working…");
      expect(document.activeElement).toBe(sendButton);
      await act(async () => finish?.());
      expect(sendButton.getAttribute("aria-busy")).toBeNull();
    });

    it("asks for a message first when it is empty, and focuses it", async () => {
      const { requests, started } = fakeRequests([support]);
      const { root } = await open(requests);
      await type(message(root), "   ");
      await send(root);
      expect(started).not.toHaveBeenCalled();
      expect(root.textContent).toContain("Write a message first.");
      expect(document.activeElement).toBe(message(root));
    });

    it("says Not started with the reason, keeps the message and keeps the line in the page", async () => {
      const { requests } = fakeRequests([support], async () => {
        throw new KindedError("denied", "fin@acme.example is signed out.");
      });
      const { root } = await open(requests);
      const alert = root.querySelector('[role="alert"]');
      expect(alert?.textContent).toBe("");
      await type(message(root), "Hello");
      await send(root);
      expect(root.querySelector('[role="alert"]')).toBe(alert);
      expect(alert?.textContent).toBe("Not started: fin@acme.example is signed out.");
      expect(message(root).value).toBe("Hello");
    });
    it("refuses a request when the month's budget is used up, with Change budget", async () => {
      const { requests } = fakeRequests([support], async () => {
        throw new BudgetUsedUp("This month's estimated spend reached its budget of €50.00.");
      });
      const openBudget = vi.fn();
      const { root } = await open(requests, { openBudget });
      await type(message(root), "Hello");
      await send(root);
      const alert = root.querySelector('[role="alert"]');
      expect(alert?.textContent).toBe(
        "Not started: this month's estimated spend reached its budget of €50.00.",
      );
      expect(alert?.parentElement?.textContent).toContain("· Change budget");
      expect(message(root).value).toBe("Hello");
      await act(async () => button(root, "Change budget").click());
      expect(openBudget).toHaveBeenCalledOnce();
    });

    it("keeps a capitalised name in the reason as written", async () => {
      const { requests } = fakeRequests([support], async () => {
        throw new KindedError("denied", "Gmail is signed out.");
      });
      const { root } = await open(requests);
      await type(message(root), "Hello");
      await send(root);
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Not started: Gmail is signed out.",
      );
    });

    it("sends once and keeps working state and refusal when a card is opened meanwhile", async () => {
      let settle: (error?: Error) => void = () => {};
      const { requests, started } = fakeRequests([support], () => {
        return new Promise((resolve, reject) => {
          settle = (error) => (error ? reject(error) : resolve({ runId: "r9", hubId: "acme" }));
        });
      });
      const { root } = await open(requests);
      await type(message(root), "Hello");
      await act(async () => {
        button(root, "Send").click();
      });
      const row = root.querySelector<HTMLElement>('[role="grid"] tr [role="gridcell"]');
      await act(async () => {
        row?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        row?.click();
      });
      await act(async () => {
        button(root, "New request").click();
      });
      expect(button(root, "Send").getAttribute("aria-busy")).toBe("true");
      await send(root);
      expect(started).toHaveBeenCalledTimes(1);
      await act(async () => {
        settle(new KindedError("denied", "Gmail is signed out."));
      });
      await settled();
      expect(root.querySelector('[role="alert"]')?.textContent).toBe(
        "Not started: Gmail is signed out.",
      );
    });
  });

  describe("keeping the text", () => {
    it("keeps the message while a card is open, and New request brings the form back", async () => {
      const { root } = await open(fakeRequests([support]).requests);
      await type(message(root), "Half a thought");
      const row = root.querySelector<HTMLElement>('[role="grid"] tr [role="gridcell"]');
      await act(async () => {
        row?.dispatchEvent(new Event("pointerdown", { bubbles: true }));
        row?.click();
      });
      expect(root.querySelector("textarea")).toBeNull();
      await act(async () => {
        button(root, "New request").click();
      });
      expect(message(root).value).toBe("Half a thought");
      expect(document.activeElement).toBe(message(root));
    });

    it("shows the form with focus in Message when another page asks for it, even before the Inbox shows", async () => {
      const inbox = new Inbox(fakeRuns([waitingRun("r1", {})]).runs);
      const view = new InboxViewState(inbox);
      view.requestNewRequest();
      const root = render(
        <ToastStoreProvider store={createToastStore()}>
          <InboxView inbox={inbox} view={view} requests={fakeRequests([support]).requests} />
        </ToastStoreProvider>,
      );
      await settled();
      expect(document.activeElement).toBe(message(root));
      expect(view.takeNewRequest()).toBe(false);
    });

    it("opens the form with the message another page asks for, and keeps what is already typed", async () => {
      const inbox = new Inbox(fakeRuns([waitingRun("r1", {})]).runs);
      const view = new InboxViewState(inbox);
      view.requestNewRequest("Hi, a sample email");
      const root = render(
        <ToastStoreProvider store={createToastStore()}>
          <InboxView inbox={inbox} view={view} requests={fakeRequests([support]).requests} />
        </ToastStoreProvider>,
      );
      await settled();
      expect(message(root).value).toBe("Hi, a sample email");
      expect(document.activeElement).toBe(message(root));
      expect(view.takeNewRequestText()).toBeUndefined();
      await act(async () => {
        view.requestNewRequest("Another email");
      });
      expect(message(root).value).toBe("Hi, a sample email");
    });

    it("goes back to the list on Esc and keeps the text", async () => {
      const { root } = await open(fakeRequests([support]).requests);
      await type(message(root), "Keep me");
      await act(async () => {
        message(root).dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
      });
      expect(document.activeElement).toBe(
        root.querySelector('[data-pane="list"] [role="gridcell"]'),
      );
      expect(message(root).value).toBe("Keep me");
    });
  });
});
