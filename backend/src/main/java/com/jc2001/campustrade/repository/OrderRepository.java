package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.OrderEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 订单数据访问（切片 3A 独占表 {@code orders}）。 */
@Repository
public class OrderRepository {
    private final JdbcTemplate jdbc;
    public OrderRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<OrderEntity> MAPPER=OrderRepository::map;
    public OrderEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM orders WHERE id=?",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public List<OrderEntity> listByBuyer(Long buyerId){return jdbc.query("SELECT * FROM orders WHERE buyer_id=? ORDER BY created_at DESC",MAPPER,buyerId);}
    public List<OrderEntity> listBySeller(Long sellerId){return jdbc.query("SELECT * FROM orders WHERE seller_id=? ORDER BY created_at DESC",MAPPER,sellerId);}
    private static OrderEntity map(ResultSet r,int row)throws SQLException{OrderEntity x=new OrderEntity();x.setId(r.getLong("id"));x.setOrderNo(r.getString("order_no"));x.setBuyerId(r.getLong("buyer_id"));x.setSellerId(r.getLong("seller_id"));x.setTradeZoneId(r.getLong("trade_zone_id"));x.setPickupPointId((Long)r.getObject("pickup_point_id"));x.setPickupPointSelectedAt(ts(r,"pickup_point_selected_at"));x.setStatus(r.getString("status"));x.setEstimatedTotal(r.getBigDecimal("estimated_total"));x.setExpiresAt(ts(r,"expires_at"));x.setPaidAt(ts(r,"paid_at"));x.setDeliveredAt(ts(r,"delivered_at"));x.setCompletedAt(ts(r,"completed_at"));x.setCancelledAt(ts(r,"cancelled_at"));x.setCancelReason(r.getString("cancel_reason"));x.setCancelNote(r.getString("cancel_note"));x.setReviewStatus(r.getString("review_status"));x.setReviewDeadline(ts(r,"review_deadline"));x.setVersion(r.getInt("version"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
