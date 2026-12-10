package com.jc2001.campustrade.entity;
/** Persistence projection of notifications; no delete API is provided. */
public class NotificationEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long recipientId;
    public Long getRecipientId() {
        return recipientId;
    }
    public void setRecipientId(Long value) {
        this.recipientId=value;
    }
    private Long actorId;
    public Long getActorId() {
        return actorId;
    }
    public void setActorId(Long value) {
        this.actorId=value;
    }
    private String type;
    public String getType() {
        return type;
    }
    public void setType(String value) {
        this.type=value;
    }
    private String title;
    public String getTitle() {
        return title;
    }
    public void setTitle(String value) {
        this.title=value;
    }
    private String body;
    public String getBody() {
        return body;
    }
    public void setBody(String value) {
        this.body=value;
    }
    private String refType;
    public String getRefType() {
        return refType;
    }
    public void setRefType(String value) {
        this.refType=value;
    }
    private Long refId;
    public Long getRefId() {
        return refId;
    }
    public void setRefId(Long value) {
        this.refId=value;
    }
    private Boolean isRead;
    public Boolean getIsRead() {
        return isRead;
    }
    public void setIsRead(Boolean value) {
        this.isRead=value;
    }
    private java.time.Instant readAt;
    public java.time.Instant getReadAt() {
        return readAt;
    }
    public void setReadAt(java.time.Instant value) {
        this.readAt=value;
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
    private String eventKey;
    public String getEventKey() {
        return eventKey;
    }
    public void setEventKey(String eventKey) {
        this.eventKey=eventKey;
    }
}
