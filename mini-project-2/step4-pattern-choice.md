# Mini-Project 2 — Step 4: Design Pattern Selection

**Name**: Zaid Al-Obaidi
**Student ID**: 300225793
**Track:** A — Development  
**Feature:** Skill Level Progression and Prerequisite System
**Selected Design Pattern:** Factory — Simple Factory

---

## 1. Introduction

The purpose of this step is to identify a genuine design problem within the Skill Level Progression and Prerequisite System and apply an appropriate design pattern.

The proposed solution builds on the AccessRule interface and its concrete implementations introduced in Step 3.

## 2. Design Problem

The Skill Level Progression and Prerequisite System requires two different access evaluations before granting a member access to a video:

- Membership-based access evaluation.
- Prerequisite-based access evaluation.

These responsibilities are implemented by MembershipAccessRule and PrerequisiteAccessRule, respectively.

Without a centralized object creation mechanism, different parts of the application may need to instantiate and configure these concrete rule objects independently. This can introduce duplicated construction logic, unnecessary coupling to concrete classes, and inconsistent configurations. A developer could also accidentally omit one of the mandatory access rules, resulting in an incomplete access evaluation.

A naive if/else or switch-based approach distributed across multiple application components would become increasingly difficult to maintain as new rule types are introduced or existing constructors change.

## 3. Design Pattern Selection

**Selected pattern:** Factory (Simple Factory).

The Factory pattern is selected because the design problem primarily concerns constructing and configuring different concrete implementations of a shared interface.

The proposed AccessRuleFactory centralizes the creation of MembershipAccessRule and PrerequisiteAccessRule while returning them through the AccessRule interface.

The factory also provides a default configuration containing both mandatory access rules, reducing the likelihood of incomplete access evaluation.

## 4. Alternative Pattern Evaluation

| Pattern | Potential Application | Reason for Selection or Rejection |
|---|---|---|
| Decorator | Dynamically wrap access evaluators with additional behavior | Could support combined access checks but would require changes to the existing rule structure |
| Observer | Notify application components when a member completes a level | Suitable for progression events but does not directly address object creation |
| Factory | Construct and configure concrete access rule objects | Selected because it directly addresses the identified construction problem |

## 5. Pattern Participants

| Participant | EverGrace Element | Responsibility |
|---|---|---|
| Factory | AccessRuleFactory | Creates and configures access rule objects |
| Product interface | AccessRule | Defines the shared access evaluation contract |
| Concrete product | MembershipAccessRule | Evaluates membership permissions |
| Concrete product | PrerequisiteAccessRule | Evaluates prerequisite completion |
| Type selector | AccessRuleType | Defines supported access rule types |
| Product consumer | ProgressionService | Evaluates configured access rules |
| Client | Application initialization code | Requests and supplies the configured rules |

## 6. New Design Elements

### 6.1 AccessRuleFactory

**Type:** Concrete class.

**Attributes:** None.

**Operations:**

| Operation | Description |
|---|---|
| `+ createRule(type: AccessRuleType, levels: Level[]): AccessRule` | Constructs the requested access rule |
| `+ createDefaultRules(levels: Level[]): AccessRule[]` | Constructs both mandatory access rules |

**Purpose:** Centralizes the creation and configuration of access rule objects.

### 6.2 AccessRuleType

**Type:** Enumeration.

**Supported values:**

- MEMBERSHIP
- PREREQUISITE

**Purpose:** Defines the supported access rule types and prevents arbitrary strings from being used to select concrete rule implementations.

## 7. Pattern Relationships

| Source | Destination | Relationship | Label |
|---|---|---|---|
| AccessRuleFactory | AccessRuleType | Dependency | uses |
| AccessRuleFactory | AccessRule | Dependency | returns |
| AccessRuleFactory | MembershipAccessRule | Dependency | «create» |
| AccessRuleFactory | PrerequisiteAccessRule | Dependency | «create» |
| MembershipAccessRule | AccessRule | Interface realization | implements |
| PrerequisiteAccessRule | AccessRule | Interface realization | implements |
| ProgressionService | AccessRule | Aggregation | accessRules |

The realization and aggregation relationships are preserved from Step 3.

Factory dependencies represent object construction and usage rather than structural ownership. Therefore, they do not require multiplicities.

The AccessRuleFactory dependency on Level is represented implicitly through its operation parameters and omitted from the focused diagram for readability.

## 8. Pattern Participant Diagram

### EverGrace | Skill Level Progression — Step 4: Factory Design Pattern

![EverGrace Factory Design Pattern](./step4-pattern-diagram.png)

### UML Legend

| Notation | Meaning |
|---|---|
| Dashed line with open arrow | Dependency |
| Dashed line with hollow triangle | Interface realization |
| Solid line with hollow diamond | Aggregation |
| «create» | Object creation dependency |
| «interface» | Interface |
| «enumeration» | Enumeration |

The pattern participant diagram focuses on the classes directly involved in access rule creation. Other domain classes remain documented in the complete Step 3 UML class diagram.

## 9. Pattern Behavior

The factory operates through the following process:

1. The client requests a specific access rule or the default mandatory rule collection.
2. AccessRuleFactory determines the appropriate concrete implementation.
3. The factory constructs the required rule objects.
4. The constructed objects are returned through the AccessRule interface.
5. ProgressionService receives the configured rules.
6. ProgressionService evaluates both mandatory access conditions.
7. Video access is granted only when all required conditions are satisfied.

The default factory configuration includes both MembershipAccessRule and PrerequisiteAccessRule.

The factory is responsible for object creation, while the concrete rule classes remain responsible for evaluating their respective access conditions.

ProgressionService must still ensure that its configuration contains all mandatory rules.

## 10. Benefits of the Selected Pattern

- **Centralized object creation:** Rule construction is maintained in one location.
- **Reduced coupling:** Calling code receives objects through the AccessRule interface.
- **Maintainability:** Constructor changes can be handled within the factory.
- **Extensibility:** Additional rule implementations can be supported by extending the factory.
- **Configuration consistency:** The default factory method constructs both mandatory access rules.
- **Testability:** Concrete rule implementations and factory behavior can be tested independently.

## 11. Design Consistency

The selected pattern preserves the classes and relationships introduced in Steps 1, 2, and 3.

AccessRule remains the shared behavioral interface. MembershipAccessRule and PrerequisiteAccessRule remain its concrete implementations.

AccessRuleFactory is introduced to centralize construction without changing the access evaluation responsibilities of existing classes.

AccessRuleType is introduced as an enumeration for selecting supported rule implementations.

No additional database tables are required because the factory operates at the application business logic level.

This design uses a Simple Factory approach rather than the formal GoF Factory Method pattern, as the assignment identifies Factory broadly as a mechanism for constructing appropriate concrete objects.

## 12. Conclusion

The Factory pattern provides an appropriate solution to the object creation and configuration problem identified in the Skill Level Progression and Prerequisite System.

By introducing AccessRuleFactory, the design centralizes the construction of access rules while preserving the existing interface-based architecture.

The resulting design improves maintainability, reduces coupling, and promotes consistent access rule configuration.

This pattern will be implemented and tested in Java during Step 5.

