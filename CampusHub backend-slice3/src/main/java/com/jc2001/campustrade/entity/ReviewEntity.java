package com.jc2001.campustrade.entity;
/** Persistence projection of reviews; no delete API is provided. */
public class ReviewEntity {
    private Long id;
    public Long getId() {
        return id;
    }
    public void setId(Long value) {
        this.id=value;
    }
    private Long orderId;
    public Long getOrderId() {
        return orderId;
    }
    public void setOrderId(Long value) {
        this.orderId=value;
    }
    private Long swapProposalId;
    public Long getSwapProposalId() {
        return swapProposalId;
    }
    public void setSwapProposalId(Long value) {
        this.swapProposalId=value;
    }
    private Long reviewerId;
    public Long getReviewerId() {
        return reviewerId;
    }
    public void setReviewerId(Long value) {
        this.reviewerId=value;
    }
    private Long revieweeId;
    public Long getRevieweeId() {
        return revieweeId;
    }
    public void setRevieweeId(Long value) {
        this.revieweeId=value;
    }
    private String reviewerRole;
    public String getReviewerRole() {
        return reviewerRole;
    }
    public void setReviewerRole(String value) {
        this.reviewerRole=value;
    }
    private Integer rating;
    public Integer getRating() {
        return rating;
    }
    public void setRating(Integer value) {
        this.rating=value;
    }
    private String content;
    public String getContent() {
        return content;
    }
    public void setContent(String value) {
        this.content=value;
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
