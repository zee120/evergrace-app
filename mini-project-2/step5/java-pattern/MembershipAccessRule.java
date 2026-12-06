import java.util.List;

public class MembershipAccessRule implements AccessRule {
    @Override
    public boolean isSatisfied(User user, Video video) {
        int planRank = List.of("BASIC", "MEMBER", "PREMIUM").indexOf(user.getPlan());
        int accessRank = List.of("FREE", "MEMBERS", "PREMIUM").indexOf(video.getAccessLevel());
        return planRank >= 0 && accessRank >= 0 && planRank >= accessRank;
    }
}
