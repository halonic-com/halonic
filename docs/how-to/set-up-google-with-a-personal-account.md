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
- **Sign-in:** while the app is in *Testing*, a personal account signs in again
  every 7 days. Publishing the app removes this, as **Why not publish?** in
  step 3 says. A Workspace account has no such limit.

Google only lets listed test users into an app in *Testing*, and ends the
sign-in after 7 days. Studio's header says so: "With a personal account, Google
ends the sign-in every 7 days".

## Set up

1. Open the connector's page in the Library and choose **Set up** under
   **Google account**. This opens "Set up Google for *address*" in the Inbox.
   Studio asks for the account type only when the address doesn't show it;
   choose **Personal Google account**. The progress reads "Step 1 of 6".
2. Follow steps 1 and 2: the project and the APIs. Each step has links to the
   right Console page.
3. In step 3, fill in the consent screen with the values Studio gives you. Then
   add your own address under **Test users**, using the copy button next to it.
4. Tick "*your address* is listed under "Test users"". **Done, next** waits
   until you tick it. If it is disabled, the reason says "Tick '*your address*
   is listed under "Test users"' to go on."
5. Follow the remaining steps: the client, its ID and secret, and the sign-in.
   Google shows the client secret only once, so copy it when it appears.

## Publish with your own pages instead

Google keeps **Publish app** disabled until an app has a home page and a privacy
policy. If you have both, open **Why not publish?** in step 3 and choose
**Publish with my own pages**. The setup then has 7 steps, step 3 asks you to
tick "The status says "In production"", and the Scopes step is back. Choose
**Stay in Testing instead** to switch back. That clears the "In production" tick
and opens step 3 again.

## If Google shows "Error 403: access_denied"

In *Testing*, only test users get in, and Studio accepts a sign-in only with
the address the setup is for. Sign in with that address. If it is not on the
list, add it: while Studio waits for the sign-in, open **Google showed an error
instead?** in the sign-in step and choose **Open step 3**, which clears the
tick. Add the address under **Test users**, tick again, and sign in again.
