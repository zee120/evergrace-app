# Step 3 — Client–Server Interaction

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

## 1. Selected Action and Investigation Method

The selected action is following a master from the dashboard. For the successful example, the user is signed in with a Member or Premium plan and is not already following the selected master.

I traced this interaction by reading the component and Server Action.

Files:

- `src/components/follow-chips.tsx`
- `src/actions/member.ts`
- `src/lib/domain.ts`
- `src/app/dashboard/page.tsx`
- `src/lib/queries.ts`

## 2. Event

The event is the user clicking a master's follow button in the dashboard's “Your subscriptions” section.

The `Chip` component runs its `toggle()` function. It immediately changes the button's appearance to show the new follow state while waiting for the server.

## 3. Request and Data Sent

The component calls the `toggleFollow()` Server Action:

ts:
const result = await toggleFollow({ kind, targetId });


For following a master, `kind` is `"MASTER"` and `targetId` is the selected master's ID.

An example of the action input is:

json:
{
  "kind": "MASTER",
  "targetId": "example-masterId"
}


Next.js handles sending the Server Action request from the browser to the server. The component does not manually call a separate `/api/follow` endpoint. The server identifies the current user through their session rather than trusting a user ID supplied in the action input.

## 4. Server Processing

The `toggleFollow()` function in `src/actions/member.ts` performs these steps:

1. Calls `requireViewer()` to check that the user is signed in.
2. Uses `followSchema.parse(input)` to validate the submitted information.
3. Calls `canFollow(viewer.plan)` to check whether the user's plan allows following.
4. Searches the database for an existing follow record matching the user and master.
5. Creates a follow record if none exists, or deletes the existing record to unfollow.
6. Calls `revalidatePath("/dashboard")` so the dashboard can show updated information.

The server checks permissions even though the interface already disables the follow buttons for Basic-plan users.

## 5. Response

When the operation succeeds, the Server Action returns:

ts:
{ ok: true }


The component then calls `router.refresh()` to request updated dashboard information. The dashboard reads the latest data and shows the updated follow state and active follow count.

If the user's plan does not allow following, the action returns `{ ok: false }` with a message. The component restores the previous button state and displays the message.

## 6. Sequence Diagram

![Following a master: client-server sequence diagram](step3-client-server.png)

The diagram shows the successful case where the user is not already following the selected master. Messages are ordered from top to bottom, with requests going from the client to the server and responses returning to the client.

## 7. Possible Failure

The network could disconnect after the user clicks the follow button, leaving the displayed state different from the saved database state. The component restores the previous state when the action returns `{ ok: false }`, but as I checked the code it may not have explicit `try/catch` to handle a thrown network error. Adding error handling that restores the previous state and displays a retry message would improve this behaviour.