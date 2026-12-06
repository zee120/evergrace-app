# Mini-Project 2 — Step 5: Java Implementation and Translation Notes

**Project:** EverGrace  
**Name**: Zaid Al-Obaidi
**Student ID**: 300225793
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System
**Pattern:** Simple Factory

## Java Implementation

The standalone Java project demonstrates the Simple Factory design from Step 4. `AccessRuleFactory` constructs `MembershipAccessRule` and `PrerequisiteAccessRule`, both implementing `AccessRule`. The `AccessRuleType` enumeration selects the concrete product. `createDefaultRules()` returns both mandatory rules, and `ProgressionService` grants video access only when all configured rules pass. The service rejects an incomplete rule configuration.

The Java domain classes use in-memory data. Required lesson IDs represent the flattened Level → Video → Chapter → Lesson hierarchy, and completed lesson IDs represent LessonCompletion records. No production database or external service is required.

## Translation Notes

EverGrace uses TypeScript with Next.js and Prisma rather than Java. The Java `AccessRule` interface could become a TypeScript interface in a proposed `src/lib/access-rules.ts` module, with an `isSatisfied(user, video): boolean` method. Alternatively, each rule could be a function satisfying a common function type. `MembershipAccessRule` should delegate to the existing `canView(video, viewer)` function in `src/lib/domain.ts`, which already implements the BASIC, MEMBER and PREMIUM plan hierarchy. `PrerequisiteAccessRule` would use a shared progression function to compare required lesson IDs with the member's completion records. `AccessRuleType` could become a string-literal union, and `AccessRuleFactory` could become a factory function in the same proposed module returning the appropriate rule or default rule array. `ProgressionService` could be implemented as functions in a proposed `src/lib/progression.ts` module. Unlike Java, TypeScript uses structural typing, so a class or function can satisfy a contract without explicit inheritance; the interface is erased at runtime. The existing `prisma/schema.prisma` models provide the required data, and the documented `src/lib/queries.ts` layer would load published curriculum lessons and member completions. Server-side playback authorization should apply the progression rules alongside existing membership and publication checks; UI components should display, not enforce, access decisions. Tests could extend the existing `src/lib/domain.test.ts` suite or use a new `src/lib/progression.test.ts` file.

The proposed TypeScript modules are suggested locations, not existing verified files. The Java sketch is member-only and does not implement administrator or anonymous visitor behavior, publication filtering, mobility-specific curriculum selection, or production persistence. Those remain integration decisions. The required lesson sets are supplied as test data, and empty preceding levels block progression. The extra package-private Java helpers and constructors support the implementation without changing the central pattern shown in Step 4.

## Compilation and Testing

From the `java-pattern` folder:

```sh
javac *.java
java Main
java PatternTest
```

The source files were compiled successfully using OpenJDK 21. The `Main` demonstration ran successfully, and all 15 expected-versus-actual checks in `PatternTest` passed.

| Test scenario | Expected result |
|---|---|
| Factory creates each concrete product | Correct product type |
| Default factory configuration | Both mandatory rules present |
| Premium member, prerequisites completed | Granted |
| Premium member, prerequisites incomplete | Denied |
| Basic member, prerequisites completed, premium video | Denied |
| Basic member, prerequisites incomplete, premium video | Denied |
| Attempt to skip a preceding level | Denied |
| First level, free video | Granted |
| Unassigned free video | Granted |
| Unknown level | Denied |
| Empty level | Not completed |
| Partial progress | Correct percentage and remaining count |
| Complete final required lesson | Next level unlocked |
| Missing mandatory rule | Configuration rejected |
