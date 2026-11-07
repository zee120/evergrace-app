# Step 1 — Object-Oriented Design

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

## 1. Three Models and Their Attributes

I selected the `User`, `Video`, and `Plan` models. Member information is stored in `User`, which also contains plan and Stripe subscription fields.

Prisma model represents the data blueprint of a class. A field with `?` is optional. A field with a default value is still required in the stored record, although its value can be generated automatically.

### User

The `User` model stores account information, membership details, and relationships to user activity.

| Attribute name | Required or optional? |
|---|---|
| `id` | Required |
| `email` | Required |
| `role` | Required |
| `name` | Optional |
| `age` | Optional |
| `plan` | Required |
| `passwordHash` | Optional |
| `stripeCustomerId` | Optional |
| `stripeSubscriptionId` | Optional |
| `track` | Optional |
| `preferences` | Required |
| `createdAt` | Required |
| `lastActiveAt` | Required |
| `healthAnswers` | Optional relationship |
| `progress` | List relationship; can be empty |
| `follows` | List relationship; can be empty |
| `notifications` | List relationship; can be empty |
| `moodCheckIns` | List relationship; can be empty |
| `savedVideos` | List relationship; can be empty |
| `lessonCompletions` | List relationship; can be empty |
| `sessions` | List relationship; can be empty |

### Video

The `Video` model stores information about a video, its access requirements, playback sources, and related content.

| Attribute name | Required or optional? |
|---|---|
| `id` | Required |
| `title` | Required |
| `slug` | Required |
| `summary` | Required |
| `categoryId` | Required |
| `category` | Required relationship |
| `masterId` | Optional |
| `master` | Optional relationship |
| `levelId` | Optional |
| `level` | Optional relationship |
| `intensity` | Required |
| `stance` | Required |
| `duration` | Required |
| `access` | Required |
| `status` | Required |
| `muxAssetId` | Optional |
| `muxPlaybackId` | Optional |
| `sourceUrl` | Optional |
| `thumbnailUrl` | Optional |
| `chapters` | List relationship; can be empty |
| `transcriptLines` | List relationship; can be empty |
| `progress` | List relationship; can be empty |
| `savedBy` | List relationship; can be empty |
| `notifications` | List relationship; can be empty |
| `createdAt` | Required |
| `publishedAt` | Optional |

List relationships use `[]` rather than `?`. They represent collections of related records and can contain zero items. They are not nullable optional fields.

### Plan

The `Plan` model stores the pricing text, perks, and access descriptions displayed for membership plans. It does not represent an individual user's subscription.

| Attribute name | Required or optional? |
|---|---|
| `key` | Required |
| `price` | Required |
| `perks` | Required |
| `unlocks` | Required |
| `order` | Required |

## 2. Polymorphism Example
Component: `Button`

Component source: `src/components/ui/button.tsx`

### First usage: Magic-link sign-in form

File: `src/components/magic-link-form.tsx`

```tsx
<Button type="submit" size="hero" className="mt-4 w-full" disabled={pending}>
  {pending ? "Sending…" : "Send my magic link →"}
</Button>
```
### Second usage: Manage-plan button

File: `src/components/manage-plan-button.tsx`

```tsx
<Button variant={variant} size={size} className={className} onClick={() => planModal.open()}>
  <ArrowUpIcon />
  {label}
</Button>
```

This is like polymorphism because the same `Button` component produces different appearances and behaviour depending on its props. In the magic-link form, it is a large submit button that becomes disabled while sending; in the manage-plan component, it displays an icon and label and opens the plan modal when clicked. This demonstrates flexible component reuse rather than traditional class inheritance and method overriding.

## 3. Proposed Inheritance Example

A possible inheritance design for EverGrace would be a shared `ContentItem` interface for video and blog content. The existing `Video` and `BlogPost` models both contain `id`, `title`, and `slug`, so these fields could belong to the shared interface.

```ts
interface ContentItem {
  id: string;
  title: string;
  slug: string;
}

interface VideoContent extends ContentItem {
  duration: number;
  intensity: string;
  stance: string;
}

interface BlogPostContent extends ContentItem {
  body: string;
  excerpt: string;
  readMinutes: number;
}
```

`VideoContent extends ContentItem` means that the video type includes all the fields defined in `ContentItem`, plus its own video-specific fields. Similarly, `BlogPostContent` includes the shared fields and adds fields used for blog posts.

This would reduce repeated type definitions and allow shared code to accept either kind of content when it only needs an ID, title, and slug. This is a proposed TypeScript interface design, not inheritance currently declared between the Prisma models.

## 4. Class vs. Object
A class is like a template that describes what information something should have. An object is one example made from that template. In EverGrace, the User model works like a template for users. It includes fields such as id, email, name, role, and plan. It is a Prisma model, not an actual TypeScript class, but it helps explain the same idea.

For example, imagine a user named Alex Chen. His email is alex@example.com, his role is MEMBER, and his plan is BASIC. Alex’s record is one example of the User model. Another user can have a different name, email, and plan, but both users follow the same structure. Each user also has a unique ID so the app can tell them apart.

The model sets the rules for all users. For example, an email is required, but a name and age are optional. An object holds the actual information for one user. If Alex changes his plan, only his record changes. The model and the other users stay the same. So, the model is the shared template, while an object contains one user’s information.