package com.jc2001.campustrade.service.governance;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;
import com.jc2001.campustrade.dto.response.NotificationType;
import java.util.Map;
@Component public class DomainEvents {
    private final ApplicationEventPublisher publisher;
    private final JdbcTemplate jdbc;
    public DomainEvents(ApplicationEventPublisher publisher,JdbcTemplate jdbc) {
        this.publisher=publisher;
        this.jdbc=jdbc;
    }
    public void send(String type,String ref,Long id,Long actor,String key,String body,Long... recipients) {
        publisher.publishEvent(new NotificationEvent(NotificationType.valueOf(type),ref,id,actor,type+":"+ref+":"+id+":"+key,body,recipients));
    }
    public void order(String type,Long id,Long actor) {
        Map<String,Object> o=jdbc.queryForMap("SELECT buyer_id,seller_id FROM orders WHERE id=?",id);
        Long b=((Number)o.get("buyer_id")).longValue(),s=((Number)o.get("seller_id")).longValue();
        if(type.equals("ORDER_CREATED")||type.equals("ORDER_PAID")||type.equals("ORDER_COMPLETED"))send(type,"ORDER",id,actor,"once","订单状态已更新",s);
        else if(type.equals("ORDER_DELIVERED"))send(type,"ORDER",id,actor,"once","卖家已交付，请确认收货",b);
        else send(type,"ORDER",id,actor,"once","订单状态已更新，请查看详情",b,s);
        if(type.equals("ORDER_COMPLETED"))send("REVIEW_WINDOW_OPENED","ORDER",id,actor,"once","交易已完成，7天内可互评",b,s);
    }
    public void swap(String type,Long id,Long actor) {
        Map<String,Object> p=jdbc.queryForMap("SELECT proposer_id,target_id FROM swap_proposals WHERE id=?",id);
        Long a=((Number)p.get("proposer_id")).longValue(),b=((Number)p.get("target_id")).longValue();
        if(type.equals("SWAP_PROPOSED")||type.equals("SWAP_COUNTERED")||type.equals("SWAP_CANCELLED"))send(type,"SWAP",id,actor,"once","交换提议状态已更新",b);
        else if(type.equals("SWAP_ACCEPTED")||type.equals("SWAP_REJECTED"))send(type,"SWAP",id,actor,"once","交换提议状态已更新",a);
        else send(type,"SWAP",id,actor,"once","交换状态已更新，请查看详情",a,b);
        if(type.equals("SWAP_COMPLETED"))send("REVIEW_WINDOW_OPENED","SWAP",id,actor,"once","交换已完成，7天内可互评",a,b);
    }
}
