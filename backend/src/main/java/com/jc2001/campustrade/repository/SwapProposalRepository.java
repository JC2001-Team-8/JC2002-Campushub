package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.SwapProposalEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.util.List;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 交换提议数据访问（切片 3B 独占表 {@code swap_proposals}）。 */
@Repository
public class SwapProposalRepository {
    private final JdbcTemplate jdbc;
    public SwapProposalRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<SwapProposalEntity> MAPPER=SwapProposalRepository::map;
    public SwapProposalEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM swap_proposals WHERE id=?",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public List<SwapProposalEntity> listByParticipant(Long userId){return jdbc.query("SELECT * FROM swap_proposals WHERE proposer_id=? OR target_id=? ORDER BY created_at DESC",MAPPER,userId,userId);}
    public List<SwapProposalEntity> listByParent(Long parentProposalId){return jdbc.query("SELECT * FROM swap_proposals WHERE parent_proposal_id=? ORDER BY id",MAPPER,parentProposalId);}
    private static SwapProposalEntity map(ResultSet r,int row)throws SQLException{SwapProposalEntity x=new SwapProposalEntity();x.setId(r.getLong("id"));x.setProposalNo(r.getString("proposal_no"));x.setProposerId(r.getLong("proposer_id"));x.setTargetId(r.getLong("target_id"));x.setProposerBundleId(r.getLong("proposer_bundle_id"));x.setTargetBundleId((Long)r.getObject("target_bundle_id"));x.setParentProposalId((Long)r.getObject("parent_proposal_id"));x.setTradeZoneId(r.getLong("trade_zone_id"));x.setStatus(r.getString("status"));x.setTerminationReason(r.getString("termination_reason"));x.setCounterDepth(r.getInt("counter_depth"));x.setMessage(r.getString("message"));x.setEstimatedTotalOffer(r.getBigDecimal("estimated_total_offer"));x.setEstimatedTotalWant(r.getBigDecimal("estimated_total_want"));x.setExpiresAt(ts(r,"expires_at"));x.setAcceptedAt(ts(r,"accepted_at"));x.setCompletedAt(ts(r,"completed_at"));x.setProposerConfirmedAt(ts(r,"proposer_confirmed_at"));x.setTargetConfirmedAt(ts(r,"target_confirmed_at"));x.setVersion(r.getInt("version"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
