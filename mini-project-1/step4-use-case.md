# Step 4 — Use Case

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

Selected feature slice: Skill-progression rule.

Proposed rule: A member must complete all required lessons in their current level before unlocking the next level. Membership-plan restrictions still apply.

Design assumption: For this use case, a lesson counts as complete when the member marks it as complete and the server saves the record. This completion rule would need confirmation from Jujutsu Society.

Use Case: Member unlocks the next skill level

Actor(s): Member

Goal: Move to the next skill level after completing the required lessons in the current level.

Preconditions:
- The member is signed in.
- The member has access to their current level and its required lessons.
- The current level has required lessons, and a next level has been defined.
- The member has completed all but the final required lesson in the current level.

Main success scenario:
1. The member opens the final required lesson in their current level.
2. The member finishes the lesson and marks it as complete.
3. The system checks the member's identity and permission to complete the lesson.
4. The system saves the lesson completion.
5. The system checks the saved completion records against all required lessons in the current level.
6. The system confirms that all requirements are met and unlocks the next level.
7. The system displays a completion message and a link to the next level.
8. The member selects the link and views the next level, with membership restrictions still applied.

Alternate/exception flows:
- If required lessons are still incomplete, the system keeps the next level locked and shows which lessons remain.
- If saving the lesson completion fails, the system displays an error and a retry option without confirming that the next level is unlocked.
- If the member's session has expired, the system asks them to sign in before saving the completion.
- If the member tries to open a locked level directly through its URL, the system checks their progress on the server and denies access until the requirements are met.
- If there is no next level, the system displays a message confirming completion of the final level.
- If a video in the next level requires a higher membership plan, the system keeps that video locked and displays the required plan.

Checklist reference: EverGrace_Checklists_DEVELOPERS.xlsx, "Jujutsu Society" tab:
- Excel row 8, checklist item 4: Define the skill-level ladder and progression criteria.
- Excel row 15, checklist item 11: Confirm prerequisite/progression logic between levels.
- Excel row 25, checklist item 21: Define what counts as lesson completion.