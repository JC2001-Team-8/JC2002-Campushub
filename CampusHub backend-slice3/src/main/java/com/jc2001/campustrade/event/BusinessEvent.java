package com.jc2001.campustrade.event;

import java.time.Instant;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;

/**
 * 切片 3 发布的进程内业务事件。
 *
 * <p>切片 4 通过 {@code @EventListener} 消费并幂等写入 {@code notifications}。
 * 事件载荷只包含业务标识与展示所需字段，不包含敏感信息。
 */
public final class BusinessEvent {

    private final BusinessEventKey key;
    private final Map<String, Object> payload;
    private final Instant occurredAt;

    public BusinessEvent(BusinessEventKey key, Map<String, Object> payload) {
        this.key = key;
        this.payload = payload == null
                ? Collections.emptyMap()
                : Collections.unmodifiableMap(new LinkedHashMap<>(payload));
        this.occurredAt = Instant.now();
    }

    public BusinessEventKey getKey() {
        return key;
    }

    public Map<String, Object> getPayload() {
        return payload;
    }

    public Instant getOccurredAt() {
        return occurredAt;
    }
}
