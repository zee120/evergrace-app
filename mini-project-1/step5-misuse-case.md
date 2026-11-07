# Step 5 — Misuse Case

Name: Zaid Al-Obaidi
Student ID: 300225793
Email Address: Zaid.al-obaidi@student.ufv.ca

Selected feature slice: Skill-progression rule.

## 1. Possible Misuse Scenarios

1. A member tries to access a locked level directly through its URL without completing the required lessons in the previous level.
2. A member changes the lesson ID in a completion request to mark a lesson from a locked level as complete.

## 2. Selected Misuse Case

Misuse Case: Member bypasses the required skill-level progression

Misactor: A signed-in member using their own account who wants to skip the required lessons.

Goal: Access the next level without completing the current level's requirements.

Preconditions:
- The member is signed in but has not completed all required lessons in the current level.
- The member knows or can obtain a URL for content in the next level.
- The proposed feature restricts access only through the interface and does not check progression on the server.

Attack steps:
1. The member sees that the next level is locked on the dashboard.
2. The member enters a URL for the next level's content directly into the browser.
3. The server returns the content without checking the member's saved lesson completions.
4. The member accesses the restricted content even though the prerequisites are incomplete.

Countermeasure: The server must check progression before returning restricted level content or playable video sources. It should use `requireViewer()` to identify the signed-in member, read that member's saved lesson completions, and compare them with the required lessons for the previous level. A proposed domain function such as `canAccessLevel()` should return false when prerequisites are incomplete, causing the server to deny access and explain which lessons remain. Membership-plan restrictions must also be checked.

## 3. Connection to Step 4

The progression check must run between Steps 5 and 6 of the main success scenario before unlocking the next level, and it must run again when the member requests that level's content in Step 8.

## Note

the misuse case describes a possible weakness in the proposed progression feature, not a confirmed vulnerability in the current application. The `canAccessLevel()` function is a proposed addition.