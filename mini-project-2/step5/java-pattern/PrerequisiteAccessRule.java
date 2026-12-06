import java.util.Arrays;
import java.util.Objects;

public class PrerequisiteAccessRule implements AccessRule {
    private final Level[] levels;

    public PrerequisiteAccessRule(Level[] levels) {
        this.levels = ProgressionService.validatedLevels(levels);
    }
    @Override
    public boolean isSatisfied(User user, Video video) {
        if (video.getLevelId() == null) return true;
        return Arrays.stream(levels)
            .filter(level -> level.getId().equals(video.getLevelId()))
            .findFirst()
            .map(level -> Arrays.stream(getPrerequisiteLevels(level))
                .allMatch(previous -> ProgressionService.computeProgress(user, previous).isCompleted()))
            .orElse(false);
    }
    private Level[] getPrerequisiteLevels(Level level) {
        return ProgressionService.precedingLevels(levels, level);
    }
    boolean matchesCurriculum(Level[] other) {
        // Both service and rule must use the same immutable Level instances.
        return Arrays.equals(levels, other);
    }
}
