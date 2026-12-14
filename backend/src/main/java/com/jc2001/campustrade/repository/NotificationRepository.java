package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.NotificationEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class NotificationRepository {
    private final Slice4Support support;
    public NotificationRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("notifications",id,ErrorCode.NOT_FOUND,lock);
    }
    public NotificationEntity findById(Long id) {
        return support.dto(row(id,false),NotificationEntity.class);
    }
    public void insertEvent(com.jc2001.campustrade.service.governance.NotificationEvent e,Long uid,String title,boolean mandatory) {
        support.jdbc.update("INSERT INTO notifications(recipient_id,actor_id,type,title,body,ref_type,ref_id,event_key) SELECT ?,?,?::notification_type,?,?,?,?,? FROM users WHERE id=? AND (in_app_enabled OR ?) ON CONFLICT (recipient_id,event_key) WHERE event_key IS NOT NULL DO NOTHING",uid,e.actor,e.type.name(),title,e.body,e.refType,e.refId,e.key,uid,mandatory);
    }
}
