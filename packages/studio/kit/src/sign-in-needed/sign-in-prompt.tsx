import { useId, useRef } from "react";
import { Button } from "../button/button.tsx";
import { LetterTile } from "../letter-tile/letter-tile.tsx";
import { BlockingDialog } from "./blocking-dialog.tsx";

/** Where a sign-in the user started is. */
export type SignInRowProgress =
  | { readonly kind: "idle" }
  | { readonly kind: "waiting"; readonly phrase: string | undefined }
  | { readonly kind: "failed" };

/** One needed sign-in, as the prompt draws it. */
export interface SignInRowItem {
  /** Unique in the prompt. */
  readonly key: string;
  /** Who the user signs in to, such as "Paperclip". */
  readonly provider: string;
  /** The provider's logo, an image's URL; without one, the provider's first letter. */
  readonly logo: string | undefined;
  /** What it is for, as in "Sign in to Google to use {purpose}." */
  readonly purpose: string;
  /** Which account or connection, such as "Acme team". */
  readonly name: string;
  readonly progress: SignInRowProgress;
}

/** The props of `SignInModal`. */
export interface SignInModalProps {
  /** The app that can't work, as in "Inbox needs your Paperclip sign-in to work." */
  readonly app: string;
  /** The blocking sign-ins, at least one, in the order to show. */
  readonly signIns: readonly SignInRowItem[];
  readonly onSignIn: (key: string) => void;
}

/**
 * The modal for the sign-ins an app can't work without (`kit.sign-in-prompt`): a
 * {@link BlockingDialog} with one row per sign-in, each with its logo and **Sign in** button.
 */
export function SignInModal({ app, signIns, onSignIn }: SignInModalProps) {
  const list = useRef<HTMLDivElement>(null);
  const [first] = signIns;
  const single = signIns.length === 1 && first !== undefined;
  const title = single ? `Sign in to ${first.provider}` : "Sign in to keep working";
  const description = single
    ? `${app} needs your ${first.provider} sign-in to work.`
    : `${app} needs these sign-ins to work.`;
  return (
    <BlockingDialog
      title={title}
      description={description}
      initialFocus={() => list.current?.querySelector("button") ?? null}
    >
      <div ref={list} className="flex flex-col gap-3">
        {signIns.map((signIn) => (
          <SignInRow
            key={signIn.key}
            signIn={signIn}
            label={signIn.name}
            logoAlt={signIn.provider}
            onSignIn={onSignIn}
          />
        ))}
      </div>
    </BlockingDialog>
  );
}

/** The props of `SignInBand`. */
export interface SignInBandProps {
  /** The sign-ins that don't block the app, in the order to show. */
  readonly signIns: readonly SignInRowItem[];
  /** Whether a sign-in's state couldn't be read. */
  readonly unreadable: boolean;
  readonly onSignIn: (key: string) => void;
  /** Reads the sign-ins again. */
  readonly onTryAgain: () => void;
}

/**
 * The band under the title bar for sign-ins that don't block the app (`kit.sign-in-prompt`). It
 * has no dismiss button: it goes away once each sign-in is done. It draws nothing while there is
 * nothing to say. Its fill is tinted, except in a framed panel marked `data-under-tabs`, where the
 * active window tab joins the panel: there it takes the panel's fill, so the tab still joins its
 * page (HAL-21279).
 */
export function SignInBand({ signIns, unreadable, onSignIn, onTryAgain }: SignInBandProps) {
  if (signIns.length === 0 && !unreadable) {
    return null;
  }
  return (
    <section
      aria-label="Sign-ins"
      className="flex flex-col gap-2 border-b border-border bg-surface-muted px-4 py-2 in-data-under-tabs:bg-surface"
    >
      {signIns.map((signIn) => (
        <SignInRow
          key={signIn.key}
          signIn={signIn}
          label={`Sign in to ${signIn.provider} to use ${signIn.purpose}.`}
          logoAlt=""
          onSignIn={onSignIn}
        />
      ))}
      {unreadable ? (
        <div className="flex items-center gap-3">
          <p className="min-w-0 flex-1 text-body">Couldn't check your sign-ins.</p>
          <Button size="sm" onClick={onTryAgain}>
            Try again
          </Button>
        </div>
      ) : null}
    </section>
  );
}

interface SignInRowProps {
  readonly signIn: SignInRowItem;
  readonly label: string;
  /** The logo's alt: empty where the label already names the provider, so it isn't heard twice. */
  readonly logoAlt: string;
  readonly onSignIn: (key: string) => void;
}

function SignInRow({ signIn, label, logoAlt, onSignIn }: SignInRowProps) {
  const waiting = signIn.progress.kind === "waiting";
  const statusId = useId();
  return (
    <div className="flex flex-col">
      <div className="flex items-center gap-3">
        {signIn.logo === undefined ? (
          <LetterTile name={signIn.provider} />
        ) : (
          // The 24px logo sits in the letter tile's 28px box, so every row's label starts at one x.
          <span className="flex size-7 shrink-0 items-center justify-center">
            <img src={signIn.logo} alt={logoAlt} className="size-6" />
          </span>
        )}
        <p className="min-w-0 flex-1 text-body wrap-break-word">{label}</p>
        <Button
          size="sm"
          variant="primary"
          busy={waiting}
          busyLabel="Waiting…"
          busyName={`Waiting: ${signIn.provider}, ${signIn.name}`}
          name={`Sign in: ${signIn.provider}, ${signIn.name}`}
          aria-describedby={statusId}
          onClick={() => onSignIn(signIn.key)}
        >
          Sign in
        </Button>
      </div>
      {/* The status line stays mounted, empty while idle: screen readers often skip a live
          region inserted together with its text, and the phrase is the check against a wrong
          approval page. */}
      <p id={statusId} role="status" className="text-small text-fg-muted not-empty:mt-1">
        {waitingText(signIn.progress)}
      </p>
      {signIn.progress.kind === "failed" ? (
        <p role="alert" className="mt-1 text-small text-danger">
          That sign-in didn't finish. Sign in again.
        </p>
      ) : null}
    </div>
  );
}

function waitingText(progress: SignInRowProgress): string {
  if (progress.kind !== "waiting") {
    return "";
  }
  const check = progress.phrase === undefined ? "" : ` Check that it shows: ${progress.phrase}`;
  return `Approve the sign-in in your browser.${check}`;
}
