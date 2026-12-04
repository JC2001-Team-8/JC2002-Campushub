package com.jc2001.campustrade.entity;

import java.time.Instant;

/** Persistence row model for a cart item (slice 3A). */
public class CartItemEntity {
    private Long id, userId, itemId, createdBy, updatedBy;
    private Integer quantity;
    private Instant createdAt, updatedAt;
    public Long getId(){return id;} public void setId(Long v){id=v;}
    public Long getUserId(){return userId;} public void setUserId(Long v){userId=v;}
    public Long getItemId(){return itemId;} public void setItemId(Long v){itemId=v;}
    public Integer getQuantity(){return quantity;} public void setQuantity(Integer v){quantity=v;}
    public Instant getCreatedAt(){return createdAt;} public void setCreatedAt(Instant v){createdAt=v;}
    public Instant getUpdatedAt(){return updatedAt;} public void setUpdatedAt(Instant v){updatedAt=v;}
    public Long getCreatedBy(){return createdBy;} public void setCreatedBy(Long v){createdBy=v;}
    public Long getUpdatedBy(){return updatedBy;} public void setUpdatedBy(Long v){updatedBy=v;}
}
