import java.util.Set;
import java.util.HashSet;
import java.util.Objects;

public class User {
    private final String id;
    private final String plan;
    private final Set<String> completedLessonIds;

    public User(String id, String plan, Set<String> completedLessonIds) {
        this.id = Objects.requireNonNull(id);
        this.plan = Objects.requireNonNull(plan);
        if (!Set.of("BASIC", "MEMBER", "PREMIUM").contains(plan))
            throw new IllegalArgumentException("Unknown membership plan");
        this.completedLessonIds = new HashSet<>(completedLessonIds);
    }
    public String getId() { return id; }
    public String getPlan() { return plan; }
    public Set<String> getCompletions() { return Set.copyOf(completedLessonIds); }
    public void completeLesson(String lessonId) { completedLessonIds.add(Objects.requireNonNull(lessonId)); }
}
