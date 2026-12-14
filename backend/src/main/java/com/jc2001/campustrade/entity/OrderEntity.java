package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for an order (slice 3A). */
public class OrderEntity {
    private Long id, buyerId, sellerId, tradeZoneId, pickupPointId, createdBy, updatedBy;
    private String orderNo, status, cancelReason, cancelNote, reviewStatus;
    private BigDecimal estimatedTotal;
    private Instant pickupPointSelectedAt, expiresAt, paidAt, deliveredAt, completedAt, cancelledAt, reviewDeadline, createdAt, updatedAt;
    private Integer version;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public String getOrderNo(){return orderNo;} public void setOrderNo(String v){orderNo=v;}
    public Long getBuyerId(){return buyerId;} public void setBuyerId(Long v){buyerId=v;}
    public Long getSellerId(){return sellerId;} public void setSellerId(Long v){sellerId=v;}
    public Long getTradeZoneId(){return tradeZoneId;} public void setTradeZoneId(Long v){tradeZoneId=v;}
    public Long getPickupPointId(){return pickupPointId;} public void setPickupPointId(Long v){pickupPointId=v;}
    public Instant getPickupPointSelectedAt(){return pickupPointSelectedAt;} public void setPickupPointSelectedAt(Instant v){pickupPointSelectedAt=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public BigDecimal getEstimatedTotal(){return estimatedTotal;} public void setEstimatedTotal(BigDecimal v){estimatedTotal=v;}
    public Instant getExpiresAt(){return expiresAt;} public void setExpiresAt(Instant v){expiresAt=v;}
    public Instant getPaidAt(){return paidAt;} public void setPaidAt(Instant v){paidAt=v;}
    public Instant getDeliveredAt(){return deliveredAt;} public void setDeliveredAt(Instant v){deliveredAt=v;}
    public Instant getCompletedAt(){return completedAt;} public void setCompletedAt(Instant v){completedAt=v;}
    public Instant getCancelledAt(){return cancelledAt;} public void setCancelledAt(Instant v){cancelledAt=v;}
    public String getCancelReason(){return cancelReason;} public void setCancelReason(String v){cancelReason=v;}
    public String getCancelNote(){return cancelNote;} public void setCancelNote(String v){cancelNote=v;}
    public String getReviewStatus(){return reviewStatus;} public void setReviewStatus(String v){reviewStatus=v;}
    public Instant getReviewDeadline(){return reviewDeadline;} public void setReviewDeadline(Instant v){reviewDeadline=v;}
    public Integer getVersion(){return version;} public void setVersion(Integer v){version=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
