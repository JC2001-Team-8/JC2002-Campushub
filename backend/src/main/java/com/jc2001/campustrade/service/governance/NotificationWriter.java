package com.jc2001.campustrade.service.governance;
import java.util.*;
import org.springframework.stereotype.Component;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.transaction.annotation.*;
/** Separate post-commit transaction: delivery failures cannot roll back a trade. */
@Component public class NotificationWriter {
    private final com.jc2001.campustrade.repository.NotificationRepository notifications;
    private static final Set<String> MANDATORY=new HashSet<>(Arrays.asList("PENALTY_BANNED","PENALTY_LIFTED","PENALTY_EXPIRED","APPEAL_RESOLVED","ITEM_BANNED","ORDER_ADMIN_CANCELLED","SWAP_VOIDED"));
    public NotificationWriter(com.jc2001.campustrade.repository.NotificationRepository notifications) {
        this.notifications=notifications;
    }
    @Transactional(propagation=Propagation.REQUIRES_NEW) public void write(NotificationEvent e) {
        for(Long uid:e.recipients)notifications.insertEvent(e,uid,title(e.type.name()),MANDATORY.contains(e.type.name()));
    }
    private String title(String t) {
        switch(t) {
            case "PENALTY_BANNED":return "账号已被限制72小时";
            case "PENALTY_LIFTED":return "处罚已解除";
            case "PENALTY_EXPIRED":return "处罚已到期";
            case "ITEM_BANNED":return "商品因违规被下架";
            case "ITEM_RESTORED":return "商品已恢复";
            case "APPEAL_SUBMITTED":return "有新的申诉待处理";
            case "APPEAL_RESOLVED":return "申诉已有处理结果";
            case "REPORT_HANDLED":return "举报已有处理结果";
            case "REVIEW_WINDOW_OPENED":return "互评窗口已开启";
            case "REVIEW_WINDOW_CLOSED":return "互评窗口已关闭";
            default:return t.startsWith("ORDER")?"订单进度通知":"交换进度通知";
        }
    }
}
