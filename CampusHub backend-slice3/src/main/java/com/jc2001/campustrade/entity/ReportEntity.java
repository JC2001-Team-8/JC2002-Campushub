package com.jc2001.campustrade.entity;
/** Persistence projection of reports; no delete API is provided. */
public class ReportEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long reporterId;
    public Long getReporterId() {
        return reporterId;
    }
    public void setReporterId(Long value) {
        this.reporterId=value;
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
    private String detail;
    public String getDetail() {
        return detail;
    }
    public void setDetail(String value) {
        this.detail=value;
    }
    private String status;
    public String getStatus() {
        return status;
    }
    public void setStatus(String value) {
        this.status=value;
    }
    private Long handledBy;
    public Long getHandledBy() {
        return handledBy;
    }
    public void setHandledBy(Long value) {
        this.handledBy=value;
    }
    private java.time.Instant handledAt;
    public java.time.Instant getHandledAt() {
        return handledAt;
    }
    public void setHandledAt(java.time.Instant value) {
        this.handledAt=value;
    }
    private String handleNote;
    public String getHandleNote() {
        return handleNote;
    }
    public void setHandleNote(String value) {
        this.handleNote=value;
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
