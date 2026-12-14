package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for a swap bundle line (slice 3B, SB-03). */
public class SwapBundleItemEntity {
    private Long id, swapBundleId, itemId, createdBy, updatedBy;
    private String itemStatus, releaseReason;
    private BigDecimal priceSnapshot;
    private Instant releasedAt, createdAt, updatedAt;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getSwapBundleId(){return swapBundleId;} public void setSwapBundleId(Long v){swapBundleId=v;}
    public Long getItemId(){return itemId;} public void setItemId(Long v){itemId=v;}
    public String getItemStatus(){return itemStatus;} public void setItemStatus(String v){itemStatus=v;}
    public BigDecimal getPriceSnapshot(){return priceSnapshot;} public void setPriceSnapshot(BigDecimal v){priceSnapshot=v;}
    public Instant getReleasedAt(){return releasedAt;} public void setReleasedAt(Instant v){releasedAt=v;}
    public String getReleaseReason(){return releaseReason;} public void setReleaseReason(String v){releaseReason=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
