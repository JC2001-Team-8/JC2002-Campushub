package com.jc2001.campustrade.service.governance;
import com.jc2001.campustrade.dto.response.*;
import java.util.*;
import java.time.*;
import org.springframework.stereotype.Component;
import static com.jc2001.campustrade.service.governance.Slice4Support.*;
@Component public class GovernanceViews {
    private final Slice4Support s;
    public GovernanceViews(Slice4Support s) {
        this.s=s;
    }
    public Penalty penalty(Map<String,Object> r) {
        Penalty p=s.dto(r,Penalty.class);
        p.setTargetUser(s.user(number(r,"target_user_id")));
        p.setOperatorNickname(s.profile(number(r,"operator_id")).getNickname());
        p.setRemainingSeconds(Arrays.asList("ACTIVE","APPEALING").contains(text(r,"status"))?Math.max(0,Duration.between(Instant.now(),p.getEndsAt()).getSeconds()):0L);
        return p;
    }
    public Appeal appeal(Map<String,Object> r) {
        Appeal a=s.dto(r,Appeal.class);
        a.setAppellant(s.profile(number(r,"appellant_id")));
        Long h=number(r,"handler_id");
        if(h!=null)a.setHandlerNickname(s.profile(h).getNickname());
        return a;
    }
    public Report report(Map<String,Object> r) {
        Report p=s.dto(r,Report.class);
        p.setReporter(s.profile(number(r,"reporter_id")));
        p.setItemTitle(s.jdbc.queryForObject("SELECT title FROM items WHERE id=?",String.class,p.getItemId()));
        return p;
    }
    public Review review(Map<String,Object> r) {
        Review v=s.dto(r,Review.class);
        v.setReviewer(s.profile(number(r,"reviewer_id")));
        v.setReviewee(s.profile(number(r,"reviewee_id")));
        return v;
    }
    public Notification notification(Map<String,Object> r) {
        Notification n=s.dto(r,Notification.class);
        Long actor=number(r,"actor_id");
        if(actor!=null)n.setActor(s.profile(actor));
        return n;
    }
    public AuditLog audit(Map<String,Object> r) {
        Map<String,Object> copy=new LinkedHashMap<>(r);
        Object b=copy.remove("before_state"),a=copy.remove("after_state");
        AuditLog l=s.dto(copy,AuditLog.class);
        l.setBeforeState(s.object(b));
        l.setAfterState(s.object(a));
        if(l.getActorId()!=null)l.setActorNickname(s.profile(l.getActorId()).getNickname());
        return l;
    }
}
