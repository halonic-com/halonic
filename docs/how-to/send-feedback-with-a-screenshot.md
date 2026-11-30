# Send feedback with a screenshot

When something in Studio looks wrong or could be better, you can show it in seconds. Press the shortcut, drag a box around what you mean, write a line, and Studio sends it to Paperclip as a task.

Send feedback is there while Studio is connected to Paperclip. It works in the desktop app on Windows, on macOS 14 and later once you allow Screen Recording, and on Linux with X11. See "Where it doesn't work" below for the rest.

## Send feedback

1. Press **Ctrl+Shift+F** (**⌘⇧F** on macOS) in the Studio, Inbox or Messenger window. The shortcut works only in the window you are in, never from other apps. In Studio's main window you can also pick **Send feedback (Ctrl+Shift+F)** in **Help**, or find it with **Ctrl K**.
2. The window dims. Drag a box around the area. Its size shows below it, and inside it you see the window as it was when you pressed the shortcut, which is what gets sent. A menu that was open closes when the window dims, but it still shows inside the box. Or press **Enter** to take the whole window, or click one corner and then the opposite corner. Press **Esc** to cancel, or press the shortcut again. The window also goes back to normal by itself after two minutes.
3. In the Send feedback dialog, write what you noticed. The first line becomes the task's title. Under the screenshot you see the app, the window and the size. Choose **Select again** to pick a new area; what you wrote stays.
4. Press **Send**, or **Ctrl+Enter** (**⌘ ↩**).

The task holds your text, the screenshot of the area you chose, the app and window you were in, the time and the Studio version. Make sure the box covers nothing you don't want to share, and check the screenshot in the dialog before you send: anything on top of the window, such as a notification, is in it too. If you write nothing, Studio says "Write a line about what you saw." and sends nothing.

When it's sent, Studio says "Feedback sent" with the task's ID and title. **Open task** opens the task in your browser.

If the screenshot can't be loaded, the dialog says so and offers **Send without a screenshot**. If Paperclip refuses the feedback, the dialog stays open with what you wrote and says "Couldn't send your feedback" with Paperclip's reason. Choose **Try again**.

## Cancel and undo

Press **Cancel**, **✕** or **Esc** to close the dialog without sending. If you had written something, Studio says "Feedback discarded". Choose **Undo** to bring back your text and screenshot.

## If you are offline

If Studio is offline, or isn't connected to Paperclip, when you press Send, Studio keeps your feedback and the screenshot on this computer and says "Feedback saved" and "It sends by itself once Studio is back online." (or "…connected to Paperclip.").

When the connection is back, Studio sends what is waiting, oldest first, and says "Feedback sent" for each task it created. Each piece of feedback makes one task, even if a reply is lost on the way. Feedback waits for the workspace you wrote it in, and sends once that workspace is open and connected again.

- Studio keeps up to 50 pieces of feedback (100 MB of screenshots). When there are more, it drops the oldest, without a message.
- If Paperclip refuses a piece of feedback 3 times, Studio stops trying and deletes it without a message.
- **Settings › Feedback** shows how many are waiting, for example "3 waiting to send".

## Choose where feedback goes

In **Settings › Feedback**, set **Project** (Halonic apps until you change it) and **Assign to** (Chief until you change it). The settings are kept on this computer for every workspace. An emptied field goes back to its default. Both must name a project and an agent that exist in the Paperclip you're connected to, so set them before your first feedback. If either doesn't match, no task is made.

## Change the shortcut

In **Settings › Keyboard**, find the **Send feedback** row and choose **Change**. When it says "Press the new shortcut", press the keys you want: at least one of Ctrl, Alt or ⌘ is needed. Press **Esc** to stop. The shortcut comes first in Studio's windows, even while you type, so pick keys Studio doesn't already use (not Ctrl+K or Ctrl+C, for example).

## Where it doesn't work

On Linux with Wayland, and on macOS before 14, Studio can't take a screenshot. The shortcut, or **Send feedback** in **Help**, opens a small window that says "Studio can't take a screenshot for feedback on this system." Choose **Not now** to close it. Choose **Send without a screenshot** to write your feedback anyway: the Send feedback dialog opens without a picture in the window where you pressed the shortcut, and the task gets no attachment.

On macOS 14 and later, the first time you press the shortcut, and until you allow Screen Recording for Studio, it opens a window that explains how to allow it. It offers **Send without a screenshot** too. Once Screen Recording is allowed and Studio has restarted, the shortcut takes the screenshot as usual.
