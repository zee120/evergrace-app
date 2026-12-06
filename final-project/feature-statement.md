# EverGrace — Final Project

**Course:** COMP 370  
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System

## Team Members

| Full Name | Student ID | Email Address |
|---|---|---|
| Zaid Al-Obaidi | 300225793 | Zaid.al-obaidi@student.ufv.ca |

## Feature Statement

EverGrace members, many of them older adults, learn best in a safe order. The **Skill Level Progression and Prerequisite System** requires a member to complete every lesson in the earlier skill levels before the videos of a higher level will play. Progress is calculated from the member's own lesson completion records. Membership plans still apply separately, so finishing a level never unlocks Premium content by itself. The rules are enforced on the server, so typing a locked video's address does not bypass them.

**Target users:** EverGrace members following the curriculum from Foundations upwards. Administrators keep their preview of all content.

## Project Objectives

- Provide a structured skill level progression system.
- Calculate member progress using existing lesson completion records.
- Prevent members from skipping required skill levels.
- Preserve existing membership-based access restrictions.
- Enforce access requirements on the server.
- Maintain consistency with EverGrace's existing architecture.
- Apply the Factory design pattern to access rule creation.

## Project Scope

The feature builds on the existing curriculum hierarchy of Level, Video, Chapter, and Lesson. It needed no database schema change.

### Implemented Functionality

- **Dashboard, "Your skill progress":** each level's lesson counts, percentage, progress bar and written status (Available, Locked, Completed), what to finish to unlock it, and a separate membership note.
- **Locked videos:** the page explains the prerequisite lock, the membership lock, or both, and links to the lessons still to do. Library cards and notifications show the same distinction.
- **Lesson completion feedback:** the roadmap announces when a level opens or relocks, is disabled on locked videos, and shows server refusals.
- **Server-side enforcement:** playback information is withheld, and completion ticks refused, unless both rules pass.

### Intentional Exclusions and Behaviour Changes

- Mobility-specific progression pathways and alternative lessons are not included.
- Titles, roadmaps and transcripts of locked videos stay visible, as before.
- Signed-out visitors can no longer play Free videos above Level 0 (the seed data has none).
- Two use-case flows are only partly met: there is no completion message for the final level, and an expired session shows a generic save error.

### Domain Expert Assumptions

**Implemented and tested:** the behaviour listed above.

**Assumed, not yet approved** (Jujutsu Society checklist items 4, 8, 11, 21 and 32):

- levels are strictly sequential;
- every lesson in a level's published videos is required;
- a lesson is complete when the member ticks it;
- the Level 1 and Level 2 lessons are placeholders.

Real curriculum data can replace the placeholders through the existing admin screens without code changes.
