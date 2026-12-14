package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for a requested (target) item of a swap proposal (slice 3B, C-04). */
public class SwapProposalItemEntity {
    private Long id, swapProposalId, itemId, createdBy, updatedBy;
    private String titleSnapshot;
    private BigDecimal priceSnapshot;
    private Instant createdAt, updatedAt;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getSwapProposalId(){return swapProposalId;} public void setSwapProposalId(Long v){swapProposalId=v;}
    public Long getItemId(){return itemId;} public void setItemId(Long v){itemId=v;}
    public String getTitleSnapshot(){return titleSnapshot;} public void setTitleSnapshot(String v){titleSnapshot=v;}
    public BigDecimal getPriceSnapshot(){return priceSnapshot;} public void setPriceSnapshot(BigDecimal v){priceSnapshot=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
