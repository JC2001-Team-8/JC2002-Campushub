package com.jc2001.campustrade.entity;

import java.math.BigDecimal;
import java.time.Instant;

/** Persistence row model for a swap proposal (slice 3B). */
public class SwapProposalEntity {
    private Long id, proposerId, targetId, proposerBundleId, targetBundleId, parentProposalId, tradeZoneId, createdBy, updatedBy;
    private String proposalNo, status, terminationReason, message;
    private Integer counterDepth, version;
    private BigDecimal estimatedTotalOffer, estimatedTotalWant;
    private Instant expiresAt, acceptedAt, completedAt, proposerConfirmedAt, targetConfirmedAt, createdAt, updatedAt;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public String getProposalNo(){return proposalNo;} public void setProposalNo(String v){proposalNo=v;}
    public Long getProposerId(){return proposerId;} public void setProposerId(Long v){proposerId=v;}
    public Long getTargetId(){return targetId;} public void setTargetId(Long v){targetId=v;}
    public Long getProposerBundleId(){return proposerBundleId;} public void setProposerBundleId(Long v){proposerBundleId=v;}
    public Long getTargetBundleId(){return targetBundleId;} public void setTargetBundleId(Long v){targetBundleId=v;}
    public Long getParentProposalId(){return parentProposalId;} public void setParentProposalId(Long v){parentProposalId=v;}
    public Long getTradeZoneId(){return tradeZoneId;} public void setTradeZoneId(Long v){tradeZoneId=v;}
    public String getStatus(){return status;} public void setStatus(String v){status=v;}
    public String getTerminationReason(){return terminationReason;} public void setTerminationReason(String v){terminationReason=v;}
    public Integer getCounterDepth(){return counterDepth;} public void setCounterDepth(Integer v){counterDepth=v;}
    public String getMessage(){return message;} public void setMessage(String v){message=v;}
    public BigDecimal getEstimatedTotalOffer(){return estimatedTotalOffer;} public void setEstimatedTotalOffer(BigDecimal v){estimatedTotalOffer=v;}
    public BigDecimal getEstimatedTotalWant(){return estimatedTotalWant;} public void setEstimatedTotalWant(BigDecimal v){estimatedTotalWant=v;}
    public Instant getExpiresAt(){return expiresAt;} public void setExpiresAt(Instant v){expiresAt=v;}
    public Instant getAcceptedAt(){return acceptedAt;} public void setAcceptedAt(Instant v){acceptedAt=v;}
    public Instant getCompletedAt(){return completedAt;} public void setCompletedAt(Instant v){completedAt=v;}
    public Instant getProposerConfirmedAt(){return proposerConfirmedAt;} public void setProposerConfirmedAt(Instant v){proposerConfirmedAt=v;}
    public Instant getTargetConfirmedAt(){return targetConfirmedAt;} public void setTargetConfirmedAt(Instant v){targetConfirmedAt=v;}
    public Integer getVersion(){return version;} public void setVersion(Integer v){version=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
