package com.jc2001.campustrade.service.impl;
import com.jc2001.campustrade.service.*;
import com.jc2001.campustrade.service.governance.*;
import com.jc2001.campustrade.repository.ReviewRepository;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.common.PageResult;
import com.jc2001.campustrade.dto.request.CreateReviewRequest;
import com.jc2001.campustrade.dto.response.*;
import java.time.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import static com.jc2001.campustrade.service.governance.Slice4Support.*;
@Service public class ReviewServiceImpl implements ReviewService {
    private final Slice4Support s;
    private final GovernanceViews v;
    private final ReviewRepository reviews;
    private final IdempotencyService idem;
    private final OrderService orders;
    private final DomainEvents events;
    private final com.jc2001.campustrade.event.BusinessEventPublisher businessEvents;
    public ReviewServiceImpl(Slice4Support s,GovernanceViews v,ReviewRepository reviews,IdempotencyService idem,OrderService orders,DomainEvents events,com.jc2001.campustrade.event.BusinessEventPublisher businessEvents) {
        this.businessEvents=businessEvents;
        this.s=s;
        this.v=v;
        this.reviews=reviews;
        this.idem=idem;
        this.orders=orders;
        this.events=events;
    }
    @Transactional public Review createOrderReview(Long id,String key,CreateReviewRequest body) {
        Long uid=s.uid();
        return idem.execute(uid,key,"createOrderReview",Arrays.asList(id,body),Review.class,()->create(id,uid,body,false));
    }
    @Transactional public Review createSwapReview(Long id,String key,CreateReviewRequest body) {
        Long uid=s.uid();
        return idem.execute(uid,key,"createSwapReview",Arrays.asList(id,body),Review.class,()->create(id,uid,body,true));
    }
    private Review create(Long id,Long uid,CreateReviewRequest body,boolean swap) {
        s.trading();
        String table=swap?"swap_proposals":"orders",fk=swap?"swap_proposal_id":"order_id";
        if(!swap)orders.lockForReview(id);
        Map<String,Object> t=s.row(table,id,swap?ErrorCode.SWAP_PROPOSAL_NOT_FOUND:ErrorCode.ORDER_NOT_FOUND,true);
        Long a=number(t,swap?"proposer_id":"buyer_id"),b=number(t,swap?"target_id":"seller_id");
        if(!uid.equals(a)&&!uid.equals(b))throw new DomainException(ErrorCode.FORBIDDEN);
        if(!"COMPLETED".equals(text(t,"status")))throw new DomainException(ErrorCode.REVIEW_TRANSACTION_NOT_COMPLETED);
        Instant end=swap?instant(t.get("completed_at")).plus(Duration.ofDays(7)):instant(t.get("review_deadline"));
        if(end==null||!end.isAfter(Instant.now())||(!swap&&"WINDOW_CLOSED".equals(text(t,"review_status"))))throw new DomainException(ErrorCode.REVIEW_WINDOW_CLOSED);
        if(body==null||body.getRating()==null||body.getRating()<1||body.getRating()>5)throw new DomainException(ErrorCode.REVIEW_RATING_OUT_OF_RANGE);
        length(body.getContent(),500);
        if(s.jdbc.queryForObject("SELECT count(*) FROM reviews WHERE "+fk+"=? AND reviewer_id=?",Long.class,id,uid)>0)throw new DomainException(ErrorCode.REVIEW_ALREADY_SUBMITTED);
        Long rid=s.jdbc.queryForObject("INSERT INTO reviews("+fk+",reviewer_id,reviewee_id,reviewer_role,rating,content,created_by) VALUES (?,?,?,?::review_role,?,?,?) RETURNING id",Long.class,id,uid,uid.equals(a)?b:a,uid.equals(a)?"BUYER":"SELLER",body.getRating(),body.getContent(),uid);
        if(!swap) {
            Long n=s.jdbc.queryForObject("SELECT count(*) FROM reviews WHERE order_id=?",Long.class,id);
            orders.recordReviewStatus(id,n==2?"BOTH_REVIEWED":uid.equals(a)?"BUYER_REVIEWED":"SELLER_REVIEWED");
        }
        if(swap)businessEvents.publish(com.jc2001.campustrade.event.BusinessEventKey.SWAP_REVIEW_SUBMITTED,
                Map.of("proposalId",id,"reviewId",rid,"reviewerId",uid,"revieweeId",uid.equals(a)?b:a));
        // NEW_REVIEW has no frozen enum; intentionally do not invent a notification type.
        return v.review(reviews.row(rid,false));
    }
    public ReviewStatusResponse listOrderReviews(Long id) {
        Long uid=s.uid();
        Map<String,Object> o=s.row("orders",id,ErrorCode.ORDER_NOT_FOUND,false);
        Long a=number(o,"buyer_id"),b=number(o,"seller_id");
        if(!uid.equals(a)&&!uid.equals(b))throw new DomainException(ErrorCode.FORBIDDEN);
        ReviewStatusResponse out=new ReviewStatusResponse();
        Instant end=instant(o.get("review_deadline"));
        boolean closed="WINDOW_CLOSED".equals(text(o,"review_status"))||(end!=null&&!end.isAfter(Instant.now()));
        List<Map<String,Object>> list=s.jdbc.queryForList("SELECT * FROM reviews WHERE order_id=? ORDER BY id",id);
        Review mine=null,other=null;
        for(Map<String,Object> r:list) {
            if(uid.equals(number(r,"reviewer_id")))mine=v.review(r);
            else other=v.review(r);
        }
        out.setMyReview(mine);
        if((mine!=null&&other!=null)||closed)out.setCounterpartyReview(other);
        // Derive visibility and status from the same review snapshot. A concurrent
        // submission must not expose both reviews while reporting an older status.
        ReviewStatus status;
        if(mine!=null&&other!=null)status=ReviewStatus.BOTH_REVIEWED;
        else if(closed)status=ReviewStatus.WINDOW_CLOSED;
        else if(mine!=null||other!=null){
            Review submitted=mine!=null?mine:other;
            status=submitted.getReviewerRole()==ReviewRole.BUYER?ReviewStatus.BUYER_REVIEWED:ReviewStatus.SELLER_REVIEWED;
        } else status=ReviewStatus.OPEN;
        out.setReviewStatus(status);
        out.setDeadline(end);
        Map<String,Object> account=s.row("users",uid,ErrorCode.USER_NOT_FOUND,false);
        boolean eligible="USER".equals(text(account,"role"))&&!"RESTRICTED".equals(text(account,"status"));
        out.setCanReview(eligible&&"COMPLETED".equals(text(o,"status"))&&end!=null&&!closed&&mine==null);
        return out;
    }
    public PageResult<Review> listMyReceivedReviews(Integer page,Integer size) {
        String w=" WHERE reviewee_id=? AND ("+ "(order_id IS NOT NULL AND EXISTS(SELECT 1 FROM orders o WHERE o.id=reviews.order_id AND (o.review_status IN ('BOTH_REVIEWED','WINDOW_CLOSED') OR now()>=o.review_deadline))) OR "+ "(swap_proposal_id IS NOT NULL AND EXISTS(SELECT 1 FROM swap_proposals p WHERE p.id=reviews.swap_proposal_id AND (now()>=p.completed_at+interval '7 days' OR (SELECT count(*) FROM reviews r2 WHERE r2.swap_proposal_id=p.id)=2))))";
        return s.paginate("SELECT * FROM reviews",w,List.of(s.uid()),page,size,v::review);
    }
    @Transactional public boolean closeSwapWindow(Long id) {
        Map<String,Object> p=s.row("swap_proposals",id,ErrorCode.SWAP_PROPOSAL_NOT_FOUND,true);
        if(!"COMPLETED".equals(text(p,"status"))||instant(p.get("completed_at")).plus(Duration.ofDays(7)).isAfter(Instant.now()))return false;
        List<Long> reviewers=s.jdbc.queryForList("SELECT reviewer_id FROM reviews WHERE swap_proposal_id=?",Long.class,id);
        if(reviewers.size()>=2)return false;
        String before=reviewers.isEmpty()?"OPEN":reviewers.get(0).equals(number(p,"proposer_id"))?"BUYER_REVIEWED":"SELLER_REVIEWED";
        List<Long> inserted=s.jdbc.queryForList("INSERT INTO audit_logs(actor_role,action,target_type,target_id,reason,before_state,after_state) VALUES ('SYSTEM','SWAP_REVIEW_WINDOW_CLOSE','SWAP_PROPOSAL',?,'7天互评窗口已到期',?::jsonb,'{\"reviewStatus\":\"WINDOW_CLOSED\"}'::jsonb) ON CONFLICT (target_id) WHERE action='SWAP_REVIEW_WINDOW_CLOSE' AND target_type='SWAP_PROPOSAL' DO NOTHING RETURNING id",Long.class,id,s.json(Map.of("reviewStatus",before)));
        if(inserted.isEmpty())return false;
        events.send("REVIEW_WINDOW_CLOSED","SWAP",id,null,"once","互评窗口已关闭，未评价不生成默认评分",number(p,"proposer_id"),number(p,"target_id"));
        return true;
    }
}
