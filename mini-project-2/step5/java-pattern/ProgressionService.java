import java.util.Arrays;
import java.util.HashSet;
import java.util.Objects;
import java.util.Set;

public class ProgressionService {
    private final Level[] levels;
    private final AccessRule[] accessRules;

    public ProgressionService(Level[] levels, AccessRule[] accessRules) {
        this.levels = validatedLevels(levels);
        this.accessRules = Objects.requireNonNull(accessRules).clone();
        for (AccessRule rule : this.accessRules) Objects.requireNonNull(rule);
        boolean membership = Arrays.stream(this.accessRules).anyMatch(r -> r.getClass() == MembershipAccessRule.class);
        boolean prerequisite = Arrays.stream(this.accessRules).anyMatch(r -> r.getClass() == PrerequisiteAccessRule.class);
        if (!membership || !prerequisite)
            throw new IllegalArgumentException("Both mandatory rules are required");
        for (AccessRule rule : this.accessRules) {
            if (rule instanceof PrerequisiteAccessRule && !((PrerequisiteAccessRule) rule).matchesCurriculum(this.levels))
                throw new IllegalArgumentException("Rules must use the same curriculum");
        }
    }
    public LevelProgress calculateProgress(User user, Level level) {
        return computeProgress(user, level);
    }
    public boolean canAccessLevel(User user, Level level) {
        return Arrays.asList(levels).contains(level) && Arrays.stream(getPrerequisiteLevels(level))
            .allMatch(previous -> computeProgress(user, previous).isCompleted());
    }
    public boolean canAccessVideo(User user, Video video) {
        return user != null && video != null && Arrays.stream(accessRules)
            .allMatch(rule -> rule.isSatisfied(user, video));
    }
    private Level[] getPrerequisiteLevels(Level level) {
        return precedingLevels(levels, level);
    }
    // Shared package-private helpers avoid duplicating progression logic.
    static LevelProgress computeProgress(User user, Level level) {
        Set<String> completed = user.getCompletions();
        Set<String> required = level.getRequiredLessons();
        int count = (int) required.stream().filter(completed::contains).count();
        return new LevelProgress(user.getId(), level.getId(), required.size(), count);
    }
    static Level[] precedingLevels(Level[] levels, Level target) {
        return Arrays.stream(levels).filter(level -> level.getOrder() < target.getOrder()).toArray(Level[]::new);
    }
    static Level[] validatedLevels(Level[] levels) {
        Level[] copy = Objects.requireNonNull(levels).clone();
        Set<String> ids = new HashSet<>();
        Set<Integer> orders = new HashSet<>();
        for (Level level : copy) {
            Objects.requireNonNull(level);
            if (!ids.add(level.getId()) || !orders.add(level.getOrder()))
                throw new IllegalArgumentException("Duplicate level ID or order");
        }
        return copy;
    }
}
