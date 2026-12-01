import { Avatar } from "../../src/avatar/avatar.tsx";
import { PlainList, PlainRow } from "../../src/plain-list/plain-list.tsx";
import type { PartSection } from "../state-table.tsx";

const ignore = () => undefined;

/** The sheet's chats: Chief open, Mail triage under it, which takes the row's state. */
function Chats() {
  return (
    <div className="w-80 phone:w-full">
      <PlainList label="Chats">
        <PlainRow
          id="chief"
          picture={<Avatar name="Chief" size="sidebar" />}
          title="Chief"
          line="Shall I merge #12?"
          time="09:30"
          current
          onSelect={ignore}
        />
        <PlainRow
          id="mail-triage"
          picture={<Avatar name="Mail triage" size="sidebar" />}
          title="Mail triage"
          line="Sorted 14 messages."
          time="09:12"
          unread={{ label: " unread", count: "2" }}
          onSelect={ignore}
        />
      </PlainList>
    </div>
  );
}

const secondRow = '[data-row-id="mail-triage"] > button:first-child';

export const plainListSection: PartSection = {
  id: "plain-list",
  number: "6.1",
  name: "PlainList, PlainRow",
  order:
    "kit 6 · two chats, Chief open; the state is on the second row, so its fill shows beside the open row's (HAL-22593)",
  notApplicable:
    "disabled, error, busy (a row only opens its item); the row action (its own tests, `kit.plain-list`)",
  rows: [
    { name: "Default", copies: () => <Chats /> },
    { name: "Hover", force: "hover", target: secondRow, copies: () => <Chats /> },
    { name: "Focus", force: "focus", target: secondRow, copies: () => <Chats /> },
  ],
};
