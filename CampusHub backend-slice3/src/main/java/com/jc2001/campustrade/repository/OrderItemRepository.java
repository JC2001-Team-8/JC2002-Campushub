package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.OrderItemEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 订单明细数据访问（切片 3A 独占表 {@code order_items}，R-13 快照）。 */
@Repository
public class OrderItemRepository {
    private final JdbcTemplate jdbc;
    public OrderItemRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<OrderItemEntity> MAPPER=OrderItemRepository::map;
    public List<OrderItemEntity> listByOrder(Long orderId){return jdbc.query("SELECT * FROM order_items WHERE order_id=? ORDER BY id",MAPPER,orderId);}
    private static OrderItemEntity map(ResultSet r,int row)throws SQLException{OrderItemEntity x=new OrderItemEntity();x.setId(r.getLong("id"));x.setOrderId(r.getLong("order_id"));x.setItemId(r.getLong("item_id"));x.setTitleSnapshot(r.getString("title_snapshot"));x.setPriceSnapshot(r.getBigDecimal("price_snapshot"));x.setConditionSnapshot(r.getString("condition_snapshot"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
