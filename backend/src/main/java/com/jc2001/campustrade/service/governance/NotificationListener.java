package com.jc2001.campustrade.service.governance;
import org.springframework.stereotype.Component;
import org.springframework.transaction.event.*;
import org.slf4j.LoggerFactory;
@Component public class NotificationListener {
    private final NotificationWriter writer;
    public NotificationListener(NotificationWriter writer) {
        this.writer=writer;
    }
    @TransactionalEventListener(phase=TransactionPhase.AFTER_COMMIT) public void onEvent(NotificationEvent event) {
        try {
            writer.write(event);
        }
        catch(RuntimeException ex) {
            LoggerFactory.getLogger(getClass()).error("Notification delivery failed: event={}",event.key,ex);
        }
    }
}
