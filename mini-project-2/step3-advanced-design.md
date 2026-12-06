# Mini-Project 2 — Step 3: Advanced Object-Oriented Design

**Name**: Zaid Al-Obaidi
**Student ID**: 300225793
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System

---

## 1. Introduction

The purpose of this step is to refine the object-oriented design established in Steps 1 and 2 by evaluating shared behavior, interfaces, abstract classes, inheritance, and object relationships.

The proposed refinement preserves the existing curriculum structure while separating access evaluation into reusable rule implementations.

## 2. Shared Behavior Analysis

The existing EverGrace classes have distinct responsibilities and do not require inheritance simply because some of their attributes are similar.

However, ProgressionService is responsible for evaluating two different access requirements:

- Membership-based access restrictions.
- Skill level progression and prerequisite restrictions.

Both checks share the same general behavior: determining whether a member satisfies an access requirement for a particular video.

Their implementations are different because membership access depends on subscription permissions, while prerequisite access depends on completed lessons and preceding skill levels.

## 3. Interface Selection

### Selected Interface: AccessRule

The AccessRule interface defines a common contract for evaluating video access requirements.

**Operation:**

- `isSatisfied(user: User, video: Video): Boolean`

Two concrete classes implement this interface.

### MembershipAccessRule

Evaluates whether a member's current subscription plan permits access to the requested video.

### PrerequisiteAccessRule

Evaluates whether a member has completed the required preceding skill levels before accessing the requested video.

### Justification

An interface was selected instead of an abstract class because the two concrete implementations share a behavioral contract but do not require common instance attributes or shared implementation.

MembershipAccessRule evaluates subscription permissions, whereas PrerequisiteAccessRule evaluates curriculum progression.

Using an interface allows both implementations to be treated as AccessRule objects while remaining independently maintainable.

## 4. ProgressionService Refinement

The ProgressionService class is extended with the following attribute:

- `accessRules: AccessRule[]`

ProgressionService delegates individual video access checks to the AccessRule implementations and grants access only when all applicable rules are satisfied.

The existing progression calculation responsibilities are retained. Shared prerequisite calculations should be reused rather than duplicated between the service and the prerequisite rule.

This refinement reduces coupling between the service and individual access conditions and allows additional rules to be introduced without modifying the overall access evaluation process.

## 5. Is-a and Has-a Relationship Analysis

### 5.1 Video — Chapter

- **Classification:** Has-a.
- **Relationship:** Composition.
- **Justification:** A video contains chapters that depend on the video for their existence, but a chapter is not a specialized type of video.

### 5.2 Chapter — Lesson

- **Classification:** Has-a.
- **Relationship:** Composition.
- **Justification:** A chapter contains individual lessons, but a lesson is not a specialized type of chapter.

### 5.3 Level — Video

- **Classification:** Has-a.
- **Relationship:** Aggregation.
- **Justification:** A level groups instructional videos, but videos can exist independently of a particular skill level.

### 5.4 User — LessonCompletion

- **Classification:** Has-a.
- **Relationship:** Composition.
- **Justification:** A user owns lesson completion records as part of their learning history rather than inheriting their behavior.

### 5.5 MembershipAccessRule — AccessRule

- **Classification:** Is-a.
- **Relationship:** Interface realization.
- **Justification:** MembershipAccessRule implements the behavioral contract defined by AccessRule.

### 5.6 PrerequisiteAccessRule — AccessRule

- **Classification:** Is-a.
- **Relationship:** Interface realization.
- **Justification:** PrerequisiteAccessRule provides a different implementation of the same AccessRule contract.

### 5.7 ProgressionService — AccessRule

- **Classification:** Has-a.
- **Relationship:** Aggregation.
- **Justification:** ProgressionService maintains a collection of access rules, but the rules can be constructed and reused independently of the service.

## 6. UML Design Refinements

| Element | Type | Responsibility |
|---|---|---|
| AccessRule | Interface | Defines the shared access evaluation contract |
| MembershipAccessRule | Concrete class | Evaluates membership permissions |
| PrerequisiteAccessRule | Concrete class | Evaluates prerequisite completion |
| ProgressionService | Refined class | Coordinates progression and access evaluation |

The two concrete access rule classes implement the AccessRule interface through UML realization relationships, represented by dashed lines with hollow triangles.

ProgressionService maintains an aggregation relationship with AccessRule.

PrerequisiteAccessRule maintains references to the curriculum levels required for prerequisite evaluation. Both concrete rule classes use User and Video objects during access evaluation.

## 7. Updated UML Class Diagram

![EverGrace Step 3 UML Class Diagram](./step3-class-diagram.png)
For visual clarity, the following explicit dependency connectors have been omitted from the UML diagram:

| Source | Destination |
|---|---|
| MembershipAccessRule | User |
| MembershipAccessRule | Video |
| PrerequisiteAccessRule | User |
| PrerequisiteAccessRule | Video |

These dependencies remain represented through the User and Video parameter types in the `isSatisfied()` operations of both classes.

Omitting these connectors reduces visual complexity without removing the underlying dependency from the proposed design.

## 8. Design Benefits

The refined design provides the following benefits:

- **Separation of concerns:** Each access rule has a specific responsibility.
- **Extensibility:** Additional access rules can be introduced independently.
- **Reduced coupling:** ProgressionService depends on a shared interface rather than individual rule implementations.
- **Maintainability:** Changes to one access rule do not require changes to unrelated rules.
- **Testability:** Membership and prerequisite restrictions can be tested separately.

## 9. Design Consistency

The proposed design preserves the eight classes and existing structural relationships established in Steps 1 and 2.

One interface and two concrete classes are introduced to support reusable access evaluation.

The existing database structure remains unchanged. The new elements represent proposed application-level business logic rather than additional database tables.

## 10. Conclusion

The advanced object-oriented design introduces the AccessRule interface to provide a shared behavioral contract for membership-based and prerequisite-based access evaluation.

The two concrete implementations demonstrate polymorphism and interface realization, while the existing composition, aggregation, and association relationships continue to represent appropriate has-a relationships.

The refined design improves separation of concerns, maintainability, extensibility, and testability without introducing unnecessary inheritance or database changes.

This design provides the foundation for Step 4, where a suitable design pattern will be applied to a genuine problem within the Skill Level Progression and Prerequisite System.