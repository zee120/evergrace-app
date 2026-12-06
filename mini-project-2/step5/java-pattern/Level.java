import java.util.Set;
import java.util.Objects;

public class Level {
    private final String id;
    private final int order;
    private final Set<String> requiredLessonIds;

    public Level(String id, int order, Set<String> requiredLessonIds) {
        this.id = Objects.requireNonNull(id);
        this.order = order;
        this.requiredLessonIds = Set.copyOf(requiredLessonIds);
    }
    public String getId() { return id; }
    public int getOrder() { return order; }
    public Set<String> getRequiredLessons() { return requiredLessonIds; }
}
