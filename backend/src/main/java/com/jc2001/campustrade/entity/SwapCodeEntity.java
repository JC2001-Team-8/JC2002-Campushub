package com.jc2001.campustrade.entity;

import java.time.Instant;

/** Persistence row model for a one-time swap code (slice 3B, R-26 / C-05). */
public class SwapCodeEntity {
    private Long id, swapProposalId, verifiedBy, createdBy, updatedBy;
    private String code, status;
    private Instant verifiedAt, expiresAt, createdAt, updatedAt;
    private Integer version;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getSwapProposalId(){return swapProposalId;} public void setSwapProposalId(Long v){swapProposalId=v;}
    public String getCode(){return code;} public void setCode(String v){code=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public Instant getVerifiedAt(){return verifiedAt;} public void setVerifiedAt(Instant v){verifiedAt=v;}
    public Long getVerifiedBy(){return verifiedBy;} public void setVerifiedBy(Long v){verifiedBy=v;}
    public Instant getExpiresAt(){return expiresAt;} public void setExpiresAt(Instant v){expiresAt=v;}
    public Integer getVersion(){return version;} public void setVersion(Integer v){version=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
