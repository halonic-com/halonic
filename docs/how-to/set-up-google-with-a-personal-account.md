# Set up Google with a personal account

Studio's Google setup walks you through the steps in Google's Cloud Console so a
connector such as Gmail or Google Drive can sign in. With a personal Google
account (not a Workspace one), your app stays in *Testing*: you add your own
address as a test user, and you don't have to publish the app.

## What is different for a personal account

- **Steps:** 6 for a personal account (7 if you publish), 7 for a Workspace
  account.
- **Step 3:** a personal account lists its address under **Test users**. A
  Workspace account chooses the **Internal** audience.
- **Scopes step:** left out while a personal app is in *Testing*, and included
  for a Workspace account.
- **Sign-in:** a personal account signs in again every 7 days. A Workspace
  account has no such limit.

Google only lets listed test users into an app in *Testing*, and ends the
sign-in after 7 days. Studio's header says so: "With a personal account, Google
ends the sign-in every 7 days".

## Set up

1. Open the Google setup in Studio and choose a personal account. The progress
   reads "Step 1 of 6".
2. Follow steps 1 and 2: the project and the APIs. Each step has links to the
   right Console page and values to copy.
3. In step 3, fill in the consent screen with the values Studio gives you. Then
   add your own address under **Test users**, using the copy button next to it.
4. Tick "*your address* is listed under "Test users"". **Done, next** waits
   until you tick it. If it is disabled, the reason says "Tick '*your address*
   is listed under "Test users"' to go on."
5. Follow the remaining steps: the client, its credentials, and the sign-in.
   Google shows the client secret only once, so copy it when it appears.

## Use a second personal account with the same app

A second personal account can use the app of the first one. Steps 1, 2 and 4 to 6
are done for you. Step 3 stays open with one action: "Add *second address* under
Test users." You can do this once the first account has ticked its own address as
a test user.

## Publish with your own pages instead

Google keeps **Publish app** disabled until an app has a home page and a privacy
policy. If you have both, open **Why not publish?** in step 3 and choose
**Publish with my own pages**. The setup then has 7 steps, step 3 asks you to
tick "The status says "In production"", and the Scopes step is back. Choose
**Stay in Testing instead** to switch back. That clears the "In production" tick
and opens step 3 again.

## If Google shows "Error 403: access_denied"

In *Testing*, only test users get in. Add the address you sign in with under
**Test users**: open the list "Google showed an error instead?" and choose
**Open step 3**.
