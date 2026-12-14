package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.SwapBundleItemEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 交换包物品数据访问（切片 3B 独占表 {@code swap_bundle_items}，SB-03）。 */
@Repository
public class SwapBundleItemRepository {
    private final JdbcTemplate jdbc;
    public SwapBundleItemRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<SwapBundleItemEntity> MAPPER=SwapBundleItemRepository::map;
    public List<SwapBundleItemEntity> listByBundle(Long bundleId){return jdbc.query("SELECT * FROM swap_bundle_items WHERE swap_bundle_id=? ORDER BY id",MAPPER,bundleId);}
    private static SwapBundleItemEntity map(ResultSet r,int row)throws SQLException{SwapBundleItemEntity x=new SwapBundleItemEntity();x.setId(r.getLong("id"));x.setSwapBundleId(r.getLong("swap_bundle_id"));x.setItemId(r.getLong("item_id"));x.setItemStatus(r.getString("item_status"));x.setPriceSnapshot(r.getBigDecimal("price_snapshot"));x.setReleasedAt(ts(r,"released_at"));x.setReleaseReason(r.getString("release_reason"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
