# Mini-Project 2 — Step 1: Class Diagram Notes
**Name**: Zaid Al-Obaidi
**Student ID**: 300225793
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System

## Feature: Skill Level Progression and Prerequisite System

The purpose of this feature is to ensure that members complete the required lessons in preceding skill levels before accessing more advanced instructional content. Existing membership access restrictions remain applicable.

## Existing EverGrace Classes

1. **User:** Represents an EverGrace member whose lesson completions determine skill progression.
2. **Level:** Represents an ordered skill level containing instructional videos that contribute to member progression.
3. **Video:** Represents instructional video content assigned to a skill level with membership access restrictions.
4. **Chapter:** Organizes individual lessons into structured sections within an instructional video.
5. **Lesson:** Represents an individual learning activity that a member can complete toward skill level progression.
6. **LessonCompletion:** Stores evidence that a specific member has completed a specific lesson.

## Proposed New Classes

7. **LevelProgress:** Represents the calculated progress of a member toward completing a particular skill level.
8. **ProgressionService:** Centralizes skill progression business rules and evaluates whether members satisfy the prerequisites for accessing levels and videos.

## Design Rationale

The proposed design reuses EverGrace's existing database models rather than duplicating curriculum and lesson completion information. LevelProgress provides a calculated representation of member progress, while ProgressionService separates progression rules from the user interface and data storage.

The existing curriculum hierarchy of Level, Video, Chapter and Lesson is preserved.

LevelProgress is calculated from existing lesson completion records and does not require a separate database table.

The progression rules are proposed design decisions and remain subject to curriculum approval from the relevant domain experts.
