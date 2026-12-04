package com.jc2001.campustrade.event;

import java.util.Map;
import org.springframework.context.ApplicationEventPublisher;
import org.springframework.stereotype.Component;

/**
 * 切片 3 业务事件发布器（候选机制 A：Spring 进程内事件）。
 *
 * <p>不新增表、不修改契约；切片 4 通过监听 {@link BusinessEvent} 写入通知。
 * 同一事务内发布，业务回滚时事件不会产生外部副作用。
 */
@Component
public class BusinessEventPublisher {

    private final ApplicationEventPublisher publisher;

    public BusinessEventPublisher(ApplicationEventPublisher publisher) {
        this.publisher = publisher;
    }

    public void publish(BusinessEventKey key, Map<String, Object> payload) {
        publisher.publishEvent(new BusinessEvent(key, payload));
    }
}
