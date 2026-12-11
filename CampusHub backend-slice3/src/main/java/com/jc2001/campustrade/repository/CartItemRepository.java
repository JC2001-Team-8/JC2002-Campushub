package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.CartItemEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 购物车条目数据访问（切片 3A 独占表 {@code cart_items}）。 */
@Repository
public class CartItemRepository {
    private final JdbcTemplate jdbc;
    public CartItemRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<CartItemEntity> MAPPER=CartItemRepository::map;
    public CartItemEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM cart_items WHERE id=?",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public CartItemEntity findByUserAndItem(Long userId,Long itemId){try{return jdbc.queryForObject("SELECT * FROM cart_items WHERE user_id=? AND item_id=?",MAPPER,userId,itemId);}catch(EmptyResultDataAccessException e){return null;}}
    public List<CartItemEntity> listByUser(Long userId){return jdbc.query("SELECT * FROM cart_items WHERE user_id=? ORDER BY created_at DESC",MAPPER,userId);}
    private static CartItemEntity map(ResultSet r,int row)throws SQLException{CartItemEntity x=new CartItemEntity();x.setId(r.getLong("id"));x.setUserId(r.getLong("user_id"));x.setItemId(r.getLong("item_id"));x.setQuantity(r.getInt("quantity"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
