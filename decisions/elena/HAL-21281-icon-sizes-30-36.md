# Decision: the Windows app icons gain the 30 and 36 px sizes

- Approval: https://paperclip.ing/HAL/issues/HAL-21281
- Kind: user-visible
- Signature: ed25519:sha256:H_TEiCBwniz-xuAw0H_8Qyq9EdLD-LQUeUHvFk2fKeM:9fZVtZvfjSu19JCNMcLzbxZXNamfoPA9dvnWTlV5FQeiEBlU97I1rdSmYBbAn0XOSpiYEHjOgh+He7vusI5ZCg==

The Windows taskbar shows a 30 px icon at 125% scaling and a 36 px icon at 150%. The set merged in
HAL-20571 had neither, so Windows shrank the 32 and 40 px images and their edges went soft. The
designer drew both sizes on HAL-21281 (three lines in `dark-blue-icons.mjs` give them their own pixel
grid; the other sizes come out the same to the byte), from the drawings the board approved on
HAL-20465, so no new board decision is needed. So `studio.app-icons` changes: each `.ico` holds 16,
20, 24, 30, 32, 36, 40, 48, 64 and 256 px. The test changes to match: its size list gains 30 and
36.

## Covers

- studio.app-icons
- apps/studio/src/studio/app-icons.test.ts
