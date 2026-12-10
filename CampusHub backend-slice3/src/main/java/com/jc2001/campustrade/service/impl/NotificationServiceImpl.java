package com.jc2001.campustrade.service.impl;
import com.jc2001.campustrade.service.*;
import com.jc2001.campustrade.service.governance.*;
import com.jc2001.campustrade.common.*;
import com.jc2001.campustrade.common.PageResult;
import com.jc2001.campustrade.dto.request.MarkNotificationsReadRequest;
import com.jc2001.campustrade.dto.response.*;
import java.util.*;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
@Service public class NotificationServiceImpl implements NotificationService {
    private final Slice4Support s;
    private final GovernanceViews v;
    private final IdempotencyService idem;
    public NotificationServiceImpl(Slice4Support s,GovernanceViews v,IdempotencyService idem) {
        this.s=s;
        this.v=v;
        this.idem=idem;
    }
    public PageResult<Notification> listMyNotifications(Integer page,Integer size,List<String> sort,Boolean unreadOnly,NotificationType type) {
        String order="created_at DESC,id DESC";
        if(sort!=null) {
            List<String> normalized=new ArrayList<>();
            for(int i=0;i<sort.size();i++) {
                String q=sort.get(i);
                if(!q.contains(",")&&i+1<sort.size()&&Arrays.asList("asc","desc").contains(sort.get(i+1).toLowerCase()))q+=","+sort.get(++i);
                normalized.add(q);
            }
            sort=normalized;
        }
        if(sort!=null&&!sort.isEmpty()) {
            List<String> orders=new ArrayList<>();
            for(String q:sort) {
                String[] a=q.split(",");
                if(!a[0].equals("created_at")||a.length>2||(a.length==2&&!Arrays.asList("asc","desc").contains(a[1].toLowerCase())))throw new DomainException(ErrorCode.COMMON_INVALID_SORT_FIELD);
                orders.add("created_at "+(a.length==2?a[1]:"desc"));
            }
            order=String.join(",",orders)+",id DESC";
        }
        Slice4Support.page(page,size);
        List<Object> a=new ArrayList<>();
        a.add(s.uid());
        String w=" WHERE recipient_id=?";
        if(Boolean.TRUE.equals(unreadOnly))w+=" AND NOT is_read";
        if(type!=null) {
            w+=" AND type=?::notification_type";
            a.add(type.name());
        }
        Long count=s.jdbc.queryForObject("SELECT count(*) FROM notifications"+w,Long.class,a.toArray());
        a.add(size);
        a.add((long)page*size);
        List<Notification> rows=new ArrayList<>();
        for(Map<String,Object> r:s.jdbc.queryForList("SELECT * FROM notifications"+w+" ORDER BY "+order+" LIMIT ? OFFSET ?",a.toArray()))rows.add(v.notification(r));
        return PageResult.of(page,size,count,rows);
    }
    public UnreadCountResponse getUnreadNotificationCount() {
        UnreadCountResponse r=new UnreadCountResponse();
        r.setUnreadCount(s.jdbc.queryForObject("SELECT count(*) FROM notifications WHERE recipient_id=? AND NOT is_read",Long.class,s.uid()));
        return r;
    }
    @Transactional public UnreadCountResponse markNotificationsRead(String key,MarkNotificationsReadRequest body) {
        Long uid=s.uid();
        if(key!=null)return idem.execute(uid,key,"markNotificationsRead",body,UnreadCountResponse.class,()->mark(uid,body));
        return mark(uid,body);
    }
    private UnreadCountResponse mark(Long uid,MarkNotificationsReadRequest body) {
        List<Long> ids=body==null?null:body.getIds();
        if(ids==null||ids.isEmpty())s.jdbc.update("UPDATE notifications SET is_read=true,read_at=now() WHERE recipient_id=? AND NOT is_read",uid);
        else {
            if(ids.contains(null))throw new DomainException(ErrorCode.VALIDATION_ERROR);
            // Deliberately scope every update to the authenticated recipient.
            for(Long id:new LinkedHashSet<>(ids))s.jdbc.update("UPDATE notifications SET is_read=true,read_at=now() WHERE id=? AND recipient_id=? AND NOT is_read",id,uid);
        }
        return getUnreadNotificationCount();
    }
}
