package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for a swap bundle (slice 3B). */
public class SwapBundleEntity {
    private Long id, ownerId, tradeZoneId, createdBy, updatedBy;
    private String title, status;
    private BigDecimal estimatedTotal;
    private Instant packedAt, completedAt, releasedAt, deletedAt, createdAt, updatedAt;
    private Integer version;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getOwnerId(){return ownerId;} public void setOwnerId(Long v){ownerId=v;}
    public Long getTradeZoneId(){return tradeZoneId;} public void setTradeZoneId(Long v){tradeZoneId=v;}
    public String getTitle(){return title;} public void setTitle(String v){title=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public BigDecimal getEstimatedTotal(){return estimatedTotal;} public void setEstimatedTotal(BigDecimal v){estimatedTotal=v;}
    public Instant getPackedAt(){return packedAt;} public void setPackedAt(Instant v){packedAt=v;}
    public Instant getCompletedAt(){return completedAt;} public void setCompletedAt(Instant v){completedAt=v;}
    public Instant getReleasedAt(){return releasedAt;} public void setReleasedAt(Instant v){releasedAt=v;}
    public Integer getVersion(){return version;} public void setVersion(Integer v){version=v;}
    public Instant getDeletedAt(){return deletedAt;} public void setDeletedAt(Instant v){deletedAt=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
