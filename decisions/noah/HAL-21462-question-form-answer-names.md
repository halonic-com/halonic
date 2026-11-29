# Decision: a question card's Your answer field says which question it answers, and Submit says when only that field is blank

- Approval: HAL-21462 (the two findings of the words and accessibility check HAL-21456 on pull request 7035, assigned to Noah to fix); the reviewer of this pull request signs this note
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:RlJNfYJ+zbTQNr2Ck/q0JgNqIyTR54sXCS0R01zrSJm5vRZLLPI+aQMgfYjq8Zw28z77MV4dSp8goHjBFeDXCw==

## What changes

The `kit.question-form-written` requirement gains three things for the **Your answer** field under a picked "Other" or free-text choice, and two examples:

- Screen readers hear the field as "Your answer to ‹prompt›". The label people see stays "Your answer".
- The field is marked required until the card is answered, so it shows the kit's "Required" after its label, as every required field does.
- While that field is blank, Submit is described by "Write your answer to submit." when no required question lacks a pick. "Answer each question to submit." stays for a required question with no pick, as before.

No test was weakened, skipped or deleted. The tests of this requirement find the field by its label, which now ends in "Required" while the form can be answered, so their helper accepts both; every assertion they made stays, and two tests are added.

## Why

A card with two questions that both take a written answer had two fields with the same name, so a screen reader's list of form fields could not tell them apart (WCAG 2.4.6). The form already names **Clear answer** by its question in the same way.

With every question picked and only the written answer missing, "Answer each question to submit." did not say what was missing. Submit needs the field, so the field now says so too.

## Covers

- kit.question-form-written
