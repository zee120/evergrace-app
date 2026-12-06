import java.util.Set;

public class PatternTest {
    private static int passed = 0;
    private static void check(String name, boolean expected, boolean actual) {
        boolean match = expected == actual;
        System.out.printf("%s | Expected: %s | Actual: %s | Match: %s%n", name, expected, actual, match);
        if (!match) throw new AssertionError(name);
        passed++;
    }
    public static void main(String[] args) {
        Level first = new Level("L0", 0, Set.of("a", "b"));
        Level second = new Level("L1", 1, Set.of("c"));
        Level third = new Level("L2", 2, Set.of("d"));
        Level[] levels = {first, second, third};
        AccessRuleFactory factory = new AccessRuleFactory();
        check("Membership product", true, factory.createRule(AccessRuleType.MEMBERSHIP, levels) instanceof MembershipAccessRule);
        check("Prerequisite product", true, factory.createRule(AccessRuleType.PREREQUISITE, levels) instanceof PrerequisiteAccessRule);
        AccessRule[] rules = factory.createDefaultRules(levels);
        check("Both default products", true, rules.length == 2 && rules[0] instanceof MembershipAccessRule && rules[1] instanceof PrerequisiteAccessRule);
        ProgressionService service = new ProgressionService(levels, rules);
        Video premium = new Video("Intermediate", "PREMIUM", "L1");
        User ready = new User("ready", "PREMIUM", Set.of("a", "b"));
        User unfinished = new User("unfinished", "PREMIUM", Set.of("a"));
        User basicReady = new User("basic-ready", "BASIC", Set.of("a", "b"));
        User basicUnfinished = new User("basic-unfinished", "BASIC", Set.of());
        check("Both conditions pass", true, service.canAccessVideo(ready, premium));
        check("Prerequisite fails", false, service.canAccessVideo(unfinished, premium));
        check("Membership fails", false, service.canAccessVideo(basicReady, premium));
        check("Both conditions fail", false, service.canAccessVideo(basicUnfinished, premium));
        check("Cannot skip preceding level", false, service.canAccessVideo(ready, new Video("Advanced", "FREE", "L2")));
        check("First level accessible", true, service.canAccessVideo(basicUnfinished, new Video("Foundation", "FREE", "L0")));
        check("Unassigned free video", true, service.canAccessVideo(basicUnfinished, new Video("Welcome", "FREE", null)));
        check("Unknown level denied", false, service.canAccessVideo(ready, new Video("Unknown", "FREE", "missing")));
        check("Empty level not completed", false, service.calculateProgress(ready, new Level("empty", 9, Set.of())).isCompleted());
        check("Progress counts", true, service.calculateProgress(unfinished, first).getPercentage() == 50.0 && service.calculateProgress(unfinished, first).getRemainingLessons() == 1);
        unfinished.completeLesson("b");
        check("Unlock after completion", true, service.canAccessVideo(unfinished, premium));
        boolean rejected = false;
        try { new ProgressionService(levels, new AccessRule[] {rules[0]}); }
        catch (IllegalArgumentException e) { rejected = true; }
        check("Incomplete configuration rejected", true, rejected);
        System.out.println("All " + passed + " tests passed.");
    }
}
