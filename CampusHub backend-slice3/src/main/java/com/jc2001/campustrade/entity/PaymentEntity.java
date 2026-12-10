package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for a mock payment (slice 3A, OOS-01). */
public class PaymentEntity {
    private Long id, orderId, payerId, createdBy, updatedBy;
    private String channel, status, failureReason;
    private BigDecimal amount;
    private Instant paidAt, createdAt, updatedAt;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getOrderId(){return orderId;} public void setOrderId(Long v){orderId=v;}
    public Long getPayerId(){return payerId;} public void setPayerId(Long v){payerId=v;}
    public String getChannel(){return channel;} public void setChannel(String v){channel=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public BigDecimal getAmount(){return amount;} public void setAmount(BigDecimal v){amount=v;}
    public Instant getPaidAt(){return paidAt;} public void setPaidAt(Instant v){paidAt=v;}
    public String getFailureReason(){return failureReason;} public void setFailureReason(String v){failureReason=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
