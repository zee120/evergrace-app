# Step 2 — Architecture and Frameworks

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

## 1. Architecture Diagram

EverGrace separates its code into four main layers: Domain, Queries, Actions, and Components. Each layer has a different job.

[EverGrace four architecture layers]: (step2-architecture.png)

- **Domain:** Defines business rules without accessing the database.
- **Queries:** Reads information from the database and prepares it for display.
- **Actions:** Checks user requests and updates information in the database.
- **Components:** Displays the interface and handles user clicks.

The arrows show the layer order, not the order of every user request. For example, a click starts in a component, which calls an action that checks a domain rule.

## 2. Feature Trace: Following or Unfollowing a Master

The feature I selected is following or unfollowing a master from the dashboard. A master is an instructor in EverGrace. This feature is available to signed-in users with Member or Premium plans.

### Domain Layer

File: `src/lib/domain.ts`

Function: `canFollow(plan)`

This function checks whether the user's plan allows following. It returns true for Member and Premium plans and false for the Basic plan. This is a business rule, and it does not access the database.

### Queries Layer

File: `src/lib/queries.ts`

Function: `getDashboardData(viewer)`

This function reads information needed for the dashboard. For this feature, it loads the available masters and the user's existing follow records. It prepares a `following` value for each master so the interface knows which masters the user already follows.

The page in `src/app/dashboard/page.tsx` calls this function and passes the information to the `FollowChips` component.

### Actions Layer

File: `src/actions/member.ts`

Function: `toggleFollow(input)`

This function handles requests to follow or unfollow a master. It checks that the user is signed in using `requireViewer()`, validates the input using `followSchema.parse(input)`, and checks the user's plan using `canFollow(viewer.plan)`.

If the user already follows the master, the function deletes the follow record. Otherwise, it creates a new record using Prisma. It then calls `revalidatePath("/dashboard")` so the dashboard can show updated information.

### Components Layer

File: `src/components/follow-chips.tsx`

Components: `FollowChips` and `Chip`

These components display buttons for following categories, masters, and levels. Clicking a master's button calls `toggleFollow()` with the kind `MASTER` and the master's ID.

The button changes its appearance immediately. If the action returns an unsuccessful result, the component restores the previous appearance and shows a message. After a successful result, it calls `router.refresh()` to refresh the dashboard.

### How the Feature Works

1. The user opens the dashboard.
2. `getDashboardData()` loads the masters and the user's follow records.
3. `FollowChips` displays the buttons and shows which masters are already followed.
4. The user clicks a master's follow button.
5. `toggleFollow()` checks the user's login, input, and membership plan.
6. Prisma creates or deletes the follow record.
7. The dashboard refreshes to show the updated information.


## 3. Framework Features and Custom Code

### What Next.js and Prisma Provide

- Next.js uses the project's folder structure to create routes, such as `/dashboard`, and provides server rendering, Server Actions, and tools for refreshing page data.
- Prisma generates a typed database client from the schema and provides methods such as `findMany()`, `create()`, and `delete()` for working with records.

### What the EverGrace Developers Wrote

- The developers wrote the membership rule in `canFollow()` and the checks inside `toggleFollow()` that decide whether a user can follow a master.
- They also wrote the dashboard queries and components that choose what information to display and how the follow buttons behave.

## 4. Without Framework Support

Without Next.js, the team would need to build or put together its own routing, page rendering, and a way for browser requests to reach server code. Without Prisma, the team would need to write database queries and turn the results into objects the application can use. It would also need another way to keep database fields and TypeScript types consistent. The team would still write EverGrace's business rules, but more work would be needed to build the tools supporting those rules.

## Sources

- `docs/ARCHITECTURE.md`
- `src/lib/domain.ts`
- `src/lib/queries.ts`
- `src/actions/member.ts`
- `src/components/follow-chips.tsx`
- `src/app/dashboard/page.tsx`
