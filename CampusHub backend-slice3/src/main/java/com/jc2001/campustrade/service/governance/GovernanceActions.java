package com.jc2001.campustrade.service.governance;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.service.*;
import com.jc2001.campustrade.repository.*;
import com.jc2001.campustrade.dto.response.*;
import java.util.*;
import java.time.*;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;
import static com.jc2001.campustrade.service.governance.Slice4Support.*;
/** Transactional governance orchestration. Always lock user, then penalty, then appeal. */
@Component public class GovernanceActions {
    private final Slice4Support s;
    private final GovernanceViews v;
    private final UserService users;
    private final ItemService items;
    private final OrderService orders;
    private final SwapService swaps;
    private final DomainEvents events;
    private final PenaltyRepository penalties;
    private final AuditLogRepository audits;
    public GovernanceActions(Slice4Support s,GovernanceViews v,UserService users,ItemService items,OrderService orders,SwapService swaps,DomainEvents events,PenaltyRepository penalties,AuditLogRepository audits) {
        this.audits=audits;
        this.s=s;
        this.v=v;
        this.users=users;
        this.items=items;
        this.orders=orders;
        this.swaps=swaps;
        this.events=events;
        this.penalties=penalties;
    }
    public void audit(Long actor,String action,String type,Long id,String reason,Object before,Object after) {
        audits.append(actor,action,type,id,reason,before,after);
    }
    @Transactional public Penalty ban(Long target,Long actor,String reason) {
        users.lockForGovernance(target);
        Map<String,Object> u=s.row("users",target,ErrorCode.USER_NOT_FOUND,false);
        if("ADMIN".equals(text(u,"role")))throw new DomainException(ErrorCode.GOVERNANCE_CANNOT_PUNISH_ADMIN);
        if(s.jdbc.queryForObject("SELECT count(*) FROM penalties WHERE target_user_id=? AND penalty_type='BAN_3D' AND status IN ('ACTIVE','APPEALING')",Long.class,target)>0)throw new DomainException(ErrorCode.GOVERNANCE_ACTIVE_PENALTY_EXISTS);
        Long id=s.jdbc.queryForObject("INSERT INTO penalties(target_user_id,operator_id,penalty_type,reason,started_at,ends_at,created_by) VALUES (?,?,'BAN_3D',?,now(),now()+interval '72 hours',?) RETURNING id",Long.class,target,actor,reason,actor);
        Map<String,Object> p=penalties.row(id,false);
        users.setRestrictionForGovernance(target,instant(p.get("ends_at")));
        audit(actor,"USER_BAN","USER",target,reason,Map.of("status",text(u,"status")),Map.of("status","RESTRICTED","penaltyId",id,"restrictedUntil",instant(p.get("ends_at"))));
        events.send("PENALTY_BANNED","PENALTY",id,actor,"once",reason+"；解封时间："+p.get("ends_at"),target);
        return v.penalty(p);
    }
    public Map<String,Object> lockPenalty(Long id) {
        Map<String,Object> p=penalties.row(id,false);
        if(number(p,"item_id")!=null)items.lockForGovernance(number(p,"item_id"));
        users.lockForGovernance(number(p,"target_user_id"));
        return penalties.row(id,true);
    }
    @Transactional public boolean finish(Long id,Long actor,String source,String reason,boolean expiry) {
        Map<String,Object> p=lockPenalty(id);
        String old=text(p,"status");
        if(!Arrays.asList("ACTIVE","APPEALING").contains(old))return false;
        if(expiry&&instant(p.get("ends_at")).isAfter(Instant.now()))return false;
        int n=s.jdbc.update("UPDATE penalties SET status=?::penalty_status,lifted_at=now(),lift_source=?::penalty_lift_source,lift_reason=?,version=version+1,updated_by=? WHERE id=? AND status IN ('ACTIVE','APPEALING')"+(expiry?" AND now()>=ends_at":""),expiry?"EXPIRED":"LIFTED",source,reason,actor,id);
        if(n!=1)return false;
        Long target=number(p,"target_user_id");
        if("BAN_3D".equals(text(p,"penalty_type")))users.setRestrictionForGovernance(target,null);
        else if(!expiry) {
            Long item=number(p,"item_id");
            items.lockForGovernance(item);
            if(items.restoreForGovernance(item,actor,reason,"IN_SALE")) {
                audit(actor,"ITEM_RESTORE","ITEM",item,reason,Map.of("status","BANNED"),Map.of("status","IN_SALE"));
                events.send("ITEM_RESTORED","ITEM",item,actor,"penalty-"+id,reason,target);
            }
        }
        audit(actor,expiry?"PENALTY_EXPIRE":"USER_UNBAN","PENALTY",id,reason,Map.of("status",old),Map.of("status",expiry?"EXPIRED":"LIFTED","source",source));
        events.send(expiry?"PENALTY_EXPIRED":"PENALTY_LIFTED","PENALTY",id,actor,"once",reason,target);
        return true;
    }
    public void closePendingAppeal(Long penaltyId,Long actor,String note) {
        List<Long> ids=s.jdbc.queryForList("UPDATE appeals SET status='REJECTED',handler_id=COALESCE(?,(SELECT operator_id FROM penalties WHERE id=?)),resolved_at=now(),resolution_note=?,version=version+1,updated_by=? WHERE penalty_id=? AND status='SUBMITTED' RETURNING id",Long.class,actor,penaltyId,note,actor,penaltyId);
        for(Long id:ids) {
            Map<String,Object> a=s.row("appeals",id,ErrorCode.APPEAL_NOT_FOUND,false);
            audit(actor,"APPEAL_RESOLVE","APPEAL",id,note,Map.of("status","SUBMITTED"),Map.of("status","REJECTED","autoClosed",true));
            events.send("APPEAL_RESOLVED","APPEAL",id,actor,"once",note,number(a,"appellant_id"));
        }
    }
    @Transactional public TakedownItemResponse takedown(Long item,Long actor,String reason) {
        items.lockForGovernance(item);
        Map<String,Object> it=s.row("items",item,ErrorCode.ITEM_NOT_FOUND,false);
        if(it.get("deleted_at")!=null)throw new DomainException(ErrorCode.ITEM_NOT_FOUND);
        Long seller=number(it,"seller_id");
        TakedownItemResponse r=new TakedownItemResponse();
        r.setItemId(item);
        r.setStatus(ItemStatus.BANNED);
        r.setAffectedOrders(0);
        r.setVoidedSwapProposals(0);
        Set<Long> notified=new LinkedHashSet<>();
        if("BANNED".equals(text(it,"status"))) {
            r.setNotifiedUserIds(new ArrayList<>());
            return r;
        }
        if("SOLD".equals(text(it,"status")))throw new DomainException(ErrorCode.ITEM_STATUS_NOT_EDITABLE);
        List<Map<String,Object>> os=s.jdbc.queryForList("SELECT o.id,o.buyer_id,o.seller_id,o.status::text previous_status FROM orders o JOIN order_items oi ON oi.order_id=o.id WHERE oi.item_id=? AND o.status IN ('PENDING_PAYMENT','PAID','DELIVERED') ORDER BY o.id FOR UPDATE OF o",item);
        int on=0,sn=0;
        for(Map<String,Object> o:os)if(orders.cancelForGovernance(number(o,"id"),actor,reason)) {
            on++;
            notified.add(number(o,"buyer_id"));
            notified.add(number(o,"seller_id"));
            audit(actor,"ORDER_ADMIN_CANCEL","ORDER",number(o,"id"),reason,Map.of("itemId",item,"status",text(o,"previous_status")),Map.of("status","CANCELLED"));
        }
        List<Map<String,Object>> ps=s.jdbc.queryForList("SELECT p.id,p.proposer_id,p.target_id,p.status::text previous_status FROM swap_proposals p JOIN swap_proposal_items pi ON pi.swap_proposal_id=p.id WHERE pi.item_id=? AND p.status IN ('PENDING','ACCEPTED') ORDER BY p.id FOR UPDATE OF p",item);
        for(Map<String,Object> p:ps)if(swaps.voidForGovernance(number(p,"id"),actor,reason)) {
            sn++;
            notified.add(number(p,"proposer_id"));
            notified.add(number(p,"target_id"));
            audit(actor,"SWAP_VOID","SWAP_PROPOSAL",number(p,"id"),reason,Map.of("itemId",item,"status",text(p,"previous_status")),Map.of("status","CANCELLED","terminationReason","VOID_ITEM_BANNED"));
        }
        if(!items.banForGovernance(item,actor,reason))throw new DomainException(ErrorCode.CONFLICT);
        Long penalty=s.jdbc.queryForObject("INSERT INTO penalties(target_user_id,operator_id,penalty_type,item_id,reason,started_at,ends_at,created_by) VALUES (?,?,'ITEM_TAKEDOWN',?,?,now(),now()+interval '72 hours',?) RETURNING id",Long.class,seller,actor,item,reason,actor);
        audit(actor,"ITEM_BAN","ITEM",item,reason,Map.of("status",text(it,"status")),Map.of("status","BANNED","penaltyId",penalty));
        events.send("ITEM_BANNED","ITEM",item,actor,"penalty-"+penalty,reason,seller);
        notified.add(seller);
        r.setAffectedOrders(on);
        r.setVoidedSwapProposals(sn);
        r.setNotifiedUserIds(new ArrayList<>(notified));
        return r;
    }
    @Transactional public ItemDetail restore(Long item,Long actor,String reason,String status) {
        items.lockForGovernance(item);
        Map<String,Object> it=s.row("items",item,ErrorCode.ITEM_NOT_FOUND,false);
        if(it.get("deleted_at")!=null)throw new DomainException(ErrorCode.ITEM_NOT_FOUND);
        if(!"BANNED".equals(text(it,"status"))) {
            if(status.equals(text(it,"status")))return items.detail(item,actor);
            throw new DomainException(ErrorCode.ITEM_STATUS_NOT_EDITABLE);
        }
        if(!items.restoreForGovernance(item,actor,reason,status))throw new DomainException(ErrorCode.ITEM_LOCKED_BY_OCCUPATION);
        // Retain all penalty history; only close the active item penalty.
        List<Long> ids=s.jdbc.queryForList("UPDATE penalties SET status='LIFTED',lifted_at=now(),lift_source='ADMIN_MANUAL',lift_reason=?,version=version+1,updated_by=? WHERE item_id=? AND penalty_type='ITEM_TAKEDOWN' AND status IN ('ACTIVE','APPEALING') RETURNING id",Long.class,reason,actor,item);
        for(Long id:ids)closePendingAppeal(id,actor,"商品已由管理员恢复："+reason);
        audit(actor,"ITEM_RESTORE","ITEM",item,reason,Map.of("status","BANNED"),Map.of("status",status));
        events.send("ITEM_RESTORED","ITEM",item,actor,"version-"+it.get("version"),reason,number(it,"seller_id"));
        return items.detail(item,actor);
    }
}
