# fs-node.approval-desk-files

- Status: active
- Since: unreleased
- Source: HAL-22217, with the conditions on HAL-22219; `OpenApprovals` and `ConfirmerKeys` from `@halonicjs/ports`

The file open approvals store shall keep a host's open approvals as one JSON file in a folder with mode `700` and a file with mode `600`, replacing the file whole on every change so a reader sees the old list or the new one. It shall refuse to keep an approval that isn't exactly an open approval, and reading a file that isn't a list of open approvals, or that is a link, shall throw.

The file confirmer keys store shall keep one Ed25519 public key. The first key registered shall win: any later registration shall answer `taken` and leave the kept key as it is, also when two registrations race. `verify` shall answer `true` only for a valid Ed25519 signature by the kept key over the message, and `false` for any other signature, a malformed one or none kept, never throwing for those.

## Examples

- Given a store that kept key A,
  when key B is registered,
  then the answer is `taken` and a signature by B doesn't verify.
- Given an open approval kept by one store,
  when a new store on the same folder lists,
  then it finds that approval.
