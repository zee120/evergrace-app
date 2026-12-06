import java.util.Set;
import java.util.Objects;

public class Video {
    private final String title;
    private final String access;
    private final String levelId;

    public Video(String title, String access, String levelId) {
        this.title = Objects.requireNonNull(title);
        if (!Set.of("FREE", "MEMBERS", "PREMIUM").contains(access))
            throw new IllegalArgumentException("Unknown access level");
        this.access = access;
        this.levelId = levelId;
    }
    public String getTitle() { return title; }
    public String getAccessLevel() { return access; }
    public String getLevelId() { return levelId; }
}
