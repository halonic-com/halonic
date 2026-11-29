# Decision: a Paperclip keep never writes over another workspace's entry, and Disconnect leaves it

- Approval: /HAL/issues/HAL-21447 (Liam chose option A, and agreed on Julian's minor from HAL-20497)
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:gLnT5jhZVLjlonKoTysDkkrun4dEr+KebdsE46ScYNCt3ETX+lbx4Wc4KaivqVDqgeZasUyIWc0AcDVQGdmQDw==

One keychain entry is kept per connection name (`paperclip-<connection>`).
It names the workspaces it was signed in from, and two workspaces with the
same address and company share it. Julian found two ways another workspace
could lose its working key (HAL-20497):

- Disconnect in a workspace whose host doesn't hold the key deleted the entry
  anyway. That removed another workspace's working key from this computer
  without revoking it.
- A sign-in could write over an entry that another workspace had signed in to
  since. The services check the host's row for this workspace, which says
  nothing about such an entry, so that key was lost without a revoke.

The rule (`studio.src-tauri.paperclip-key-keep`):

- The keep writes over an existing entry only when the entry's `workspaces`
  names the sign-in's workspace. Otherwise, or when the entry can't be read,
  it writes nothing, cancels the sign-in so the host revokes the new key, and
  the page gets `key-not-saved`.
- Disconnect deletes the entry unless it can be read and names only other
  workspaces. An entry that can't be read is still deleted.

Two keep tests change from writes to refusals, because their entries don't
name the sign-in's workspace: `an_entry_whose_workspaces_isnt_a_list_of_texts_names_none`,
and `a_key_for_another_address_or_company_starts_the_list_again`. The second
keeps its point, a list that starts again, with an entry that also names the
sign-in's workspace. The refusal is a new test. No test or `expect` was removed.

Left open, as Liam chose: when the entry names both workspaces, Sign in again
in one replaces the key the other's host still holds in memory, and that key
isn't revoked. The other workspace gets the new key from the entry when it
next opens. The old key is held nowhere else and expires after 30 days.
Revoking it would sign the other workspace out while it's in use.

## Covers

- studio.src-tauri.paperclip-key-keep
