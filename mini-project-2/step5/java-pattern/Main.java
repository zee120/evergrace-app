import java.util.Set;

public class Main {
    public static void main(String[] args) {
        Level foundation = new Level("L0", 0, Set.of("stance", "balance"));
        Level intermediate = new Level("L1", 1, Set.of("movement"));
        Level[] levels = { foundation, intermediate };
        Video video = new Video("Intermediate Movement", "PREMIUM", "L1");
        AccessRuleFactory factory = new AccessRuleFactory();
        AccessRule[] rules = factory.createDefaultRules(levels);
        System.out.println("Factory created:");
        for (AccessRule rule : rules) System.out.println("- " + rule.getClass().getSimpleName());
        ProgressionService service = new ProgressionService(levels, rules);
        User member = new User("U1", "PREMIUM", Set.of("stance"));
        System.out.printf("Foundation progress: %.0f%%%n", service.calculateProgress(member, foundation).getPercentage());
        System.out.println("Before completing prerequisites: " + service.canAccessVideo(member, video));
        member.completeLesson("balance");
        System.out.printf("Foundation progress: %.0f%%%n", service.calculateProgress(member, foundation).getPercentage());
        System.out.println("After completing prerequisites: " + service.canAccessVideo(member, video));
        User basic = new User("U2", "BASIC", Set.of("stance", "balance"));
        System.out.println("Basic member with completed prerequisites: " + service.canAccessVideo(basic, video));
    }
}
