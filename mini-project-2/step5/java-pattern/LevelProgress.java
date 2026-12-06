public class LevelProgress {
    private final String userId;
    private final String levelId;
    private final int totalRequiredLessons;
    private final int completedRequiredLessons;

    public LevelProgress(String userId, String levelId, int total, int completed) {
        if (total < 0 || completed < 0 || completed > total)
            throw new IllegalArgumentException("Invalid progress counts");
        this.userId = userId;
        this.levelId = levelId;
        this.totalRequiredLessons = total;
        this.completedRequiredLessons = completed;
    }
    public double getPercentage() {
        return totalRequiredLessons == 0 ? 0.0 : 100.0 * completedRequiredLessons / totalRequiredLessons;
    }
    public boolean isCompleted() {
        return totalRequiredLessons > 0 && completedRequiredLessons == totalRequiredLessons;
    }
    public int getRemainingLessons() { return totalRequiredLessons - completedRequiredLessons; }
}
