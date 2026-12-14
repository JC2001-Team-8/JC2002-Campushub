package com.jc2001.campustrade.entity;
/** Persistence projection of appeals; no delete API is provided. */
public class AppealEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long penaltyId;
    public Long getPenaltyId() {
        return penaltyId;
    }
    public void setPenaltyId(Long value) {
        this.penaltyId=value;
    }
    private Long appellantId;
    public Long getAppellantId() {
        return appellantId;
    }
    public void setAppellantId(Long value) {
        this.appellantId=value;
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
    private Long handlerId;
    public Long getHandlerId() {
        return handlerId;
    }
    public void setHandlerId(Long value) {
        this.handlerId=value;
    }
    private String resolutionNote;
    public String getResolutionNote() {
        return resolutionNote;
    }
    public void setResolutionNote(String value) {
        this.resolutionNote=value;
    }
    private java.time.Instant resolvedAt;
    public java.time.Instant getResolvedAt() {
        return resolvedAt;
    }
    public void setResolvedAt(java.time.Instant value) {
        this.resolvedAt=value;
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
    private String AND;
    public String getAND() {
        return AND;
    }
    public void setAND(String value) {
        this.AND=value;
    }
}
