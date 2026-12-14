package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.SwapProposalItemEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 交换提议目标商品数据访问（切片 3B 独占表 {@code swap_proposal_items}，C-04）。 */
@Repository
public class SwapProposalItemRepository {
    private final JdbcTemplate jdbc;
    public SwapProposalItemRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<SwapProposalItemEntity> MAPPER=SwapProposalItemRepository::map;
    public List<SwapProposalItemEntity> listByProposal(Long proposalId){return jdbc.query("SELECT * FROM swap_proposal_items WHERE swap_proposal_id=? ORDER BY id",MAPPER,proposalId);}
    private static SwapProposalItemEntity map(ResultSet r,int row)throws SQLException{SwapProposalItemEntity x=new SwapProposalItemEntity();x.setId(r.getLong("id"));x.setSwapProposalId(r.getLong("swap_proposal_id"));x.setItemId(r.getLong("item_id"));x.setTitleSnapshot(r.getString("title_snapshot"));x.setPriceSnapshot(r.getBigDecimal("price_snapshot"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
