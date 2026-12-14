package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.PaymentEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 模拟付款数据访问（切片 3A 独占表 {@code payments}；R-08 同订单仅一条成功记录）。 */
@Repository
public class PaymentRepository {
    private final JdbcTemplate jdbc;
    public PaymentRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<PaymentEntity> MAPPER=PaymentRepository::map;
    public PaymentEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM payments WHERE id=?",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public PaymentEntity findSucceededByOrder(Long orderId){try{return jdbc.queryForObject("SELECT * FROM payments WHERE order_id=? AND status='SUCCEEDED'",MAPPER,orderId);}catch(EmptyResultDataAccessException e){return null;}}
    private static PaymentEntity map(ResultSet r,int row)throws SQLException{PaymentEntity x=new PaymentEntity();x.setId(r.getLong("id"));x.setOrderId(r.getLong("order_id"));x.setPayerId(r.getLong("payer_id"));x.setChannel(r.getString("channel"));x.setStatus(r.getString("status"));x.setAmount(r.getBigDecimal("amount"));x.setPaidAt(ts(r,"paid_at"));x.setFailureReason(r.getString("failure_reason"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
