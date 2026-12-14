package com.jc2001.campustrade.entity;
/** Persistence projection of audit_logs; no delete API is provided. */
public class AuditLogEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long actorId;
    public Long getActorId() {
        return actorId;
    }
    public void setActorId(Long value) {
        this.actorId=value;
    }
    private String actorRole;
    public String getActorRole() {
        return actorRole;
    }
    public void setActorRole(String value) {
        this.actorRole=value;
    }
    private String action;
    public String getAction() {
        return action;
    }
    public void setAction(String value) {
        this.action=value;
    }
    private String targetType;
    public String getTargetType() {
        return targetType;
    }
    public void setTargetType(String value) {
        this.targetType=value;
    }
    private Long targetId;
    public Long getTargetId() {
        return targetId;
    }
    public void setTargetId(Long value) {
        this.targetId=value;
    }
    private String reason;
    public String getReason() {
        return reason;
    }
    public void setReason(String value) {
        this.reason=value;
    }
    private String beforeState;
    public String getBeforeState() {
        return beforeState;
    }
    public void setBeforeState(String value) {
        this.beforeState=value;
    }
    private String afterState;
    public String getAfterState() {
        return afterState;
    }
    public void setAfterState(String value) {
        this.afterState=value;
    }
    private String ipAddress;
    public String getIpAddress() {
        return ipAddress;
    }
    public void setIpAddress(String value) {
        this.ipAddress=value;
    }
    private String userAgent;
    public String getUserAgent() {
        return userAgent;
    }
    public void setUserAgent(String value) {
        this.userAgent=value;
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
