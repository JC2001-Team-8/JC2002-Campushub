package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.SwapBundleEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 交换包数据访问（切片 3B 独占表 {@code swap_bundles}）。 */
@Repository
public class SwapBundleRepository {
    private final JdbcTemplate jdbc;
    public SwapBundleRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<SwapBundleEntity> MAPPER=SwapBundleRepository::map;
    public SwapBundleEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM swap_bundles WHERE id=? AND deleted_at IS NULL",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public List<SwapBundleEntity> listByOwner(Long ownerId){return jdbc.query("SELECT * FROM swap_bundles WHERE owner_id=? AND deleted_at IS NULL ORDER BY created_at DESC",MAPPER,ownerId);}
    private static SwapBundleEntity map(ResultSet r,int row)throws SQLException{SwapBundleEntity x=new SwapBundleEntity();x.setId(r.getLong("id"));x.setOwnerId(r.getLong("owner_id"));x.setTradeZoneId(r.getLong("trade_zone_id"));x.setTitle(r.getString("title"));x.setStatus(r.getString("status"));x.setEstimatedTotal(r.getBigDecimal("estimated_total"));x.setPackedAt(ts(r,"packed_at"));x.setCompletedAt(ts(r,"completed_at"));x.setReleasedAt(ts(r,"released_at"));x.setVersion(r.getInt("version"));x.setDeletedAt(ts(r,"deleted_at"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
