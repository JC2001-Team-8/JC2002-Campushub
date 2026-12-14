package com.jc2001.campustrade.entity;
/** Persistence projection of penalties; no delete API is provided. */
public class PenaltyEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long targetUserId;
    public Long getTargetUserId() {
        return targetUserId;
    }
    public void setTargetUserId(Long value) {
        this.targetUserId=value;
    }
    private Long operatorId;
    public Long getOperatorId() {
        return operatorId;
    }
    public void setOperatorId(Long value) {
        this.operatorId=value;
    }
    private String penaltyType;
    public String getPenaltyType() {
        return penaltyType;
    }
    public void setPenaltyType(String value) {
        this.penaltyType=value;
    }
    private Long itemId;
    public Long getItemId() {
        return itemId;
    }
    public void setItemId(Long value) {
        this.itemId=value;
    }
    private String reason;
    public String getReason() {
        return reason;
    }
    public void setReason(String value) {
        this.reason=value;
    }
    private String status;
    public String getStatus() {
        return status;
    }
    public void setStatus(String value) {
        this.status=value;
    }
    private java.time.Instant startedAt;
    public java.time.Instant getStartedAt() {
        return startedAt;
    }
    public void setStartedAt(java.time.Instant value) {
        this.startedAt=value;
    }
    private java.time.Instant endsAt;
    public java.time.Instant getEndsAt() {
        return endsAt;
    }
    public void setEndsAt(java.time.Instant value) {
        this.endsAt=value;
    }
    private java.time.Instant liftedAt;
    public java.time.Instant getLiftedAt() {
        return liftedAt;
    }
    public void setLiftedAt(java.time.Instant value) {
        this.liftedAt=value;
    }
    private String liftSource;
    public String getLiftSource() {
        return liftSource;
    }
    public void setLiftSource(String value) {
        this.liftSource=value;
    }
    private String liftReason;
    public String getLiftReason() {
        return liftReason;
    }
    public void setLiftReason(String value) {
        this.liftReason=value;
    }
    private Integer version;
    public Integer getVersion() {
        return version;
    }
    public void setVersion(Integer value) {
        this.version=value;
    }
    private java.time.Instant createdAt;
    public java.time.Instant getCreatedAt() {
        return createdAt;
    }
    public void setCreatedAt(java.time.Instant value) {
        this.createdAt=value;
    }
    private java.time.Instant updatedAt;
    public java.time.Instant getUpdatedAt() {
        return updatedAt;
    }
    public void setUpdatedAt(java.time.Instant value) {
        this.updatedAt=value;
    }
    private Long createdBy;
    public Long getCreatedBy() {
        return createdBy;
    }
    public void setCreatedBy(Long value) {
        this.createdBy=value;
    }
    private Long updatedBy;
    public Long getUpdatedBy() {
        return updatedBy;
    }
    public void setUpdatedBy(Long value) {
        this.updatedBy=value;
    }
}
