package com.jc2001.campustrade.service.governance;
import java.util.*;
import com.jc2001.campustrade.dto.response.NotificationType;
public final class NotificationEvent {
    public final NotificationType type;
    public final String refType,body,key;
    public final Long refId,actor;
    public final Set<Long> recipients;
    public NotificationEvent(NotificationType type,String refType,Long refId,Long actor,String key,String body,Long... recipients) {
        this.type=type;
        this.refType=refType;
        this.refId=refId;
        this.actor=actor;
        this.key=key;
        this.body=body;
        this.recipients=new LinkedHashSet<>(Arrays.asList(recipients));
        this.recipients.remove(null);
    }
}
