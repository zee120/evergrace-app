public interface AccessRule {
    boolean isSatisfied(User user, Video video);
}
