public class AccessRuleFactory {
    public AccessRule createRule(AccessRuleType type, Level[] levels) {
        if (type == null) throw new IllegalArgumentException("Rule type is required");
        switch (type) {
            case MEMBERSHIP: return new MembershipAccessRule();
            case PREREQUISITE: return new PrerequisiteAccessRule(levels);
            default: throw new IllegalArgumentException("Unsupported rule type");
        }
    }
    public AccessRule[] createDefaultRules(Level[] levels) {
        return new AccessRule[] {
            createRule(AccessRuleType.MEMBERSHIP, levels),
            createRule(AccessRuleType.PREREQUISITE, levels)
        };
    }
}
