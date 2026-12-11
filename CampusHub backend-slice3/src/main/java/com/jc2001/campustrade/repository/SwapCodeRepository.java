package com.jc2001.campustrade.repository;

import com.jc2001.campustrade.entity.SwapCodeEntity;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import org.springframework.dao.EmptyResultDataAccessException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Repository;

/** 一次性交换码数据访问（切片 3B 独占表 {@code swap_codes}，R-26 / C-05）。 */
@Repository
public class SwapCodeRepository {
    private final JdbcTemplate jdbc;
    public SwapCodeRepository(JdbcTemplate jdbc){this.jdbc=jdbc;}
    private static final RowMapper<SwapCodeEntity> MAPPER=SwapCodeRepository::map;
    public SwapCodeEntity findById(Long id){try{return jdbc.queryForObject("SELECT * FROM swap_codes WHERE id=?",MAPPER,id);}catch(EmptyResultDataAccessException e){return null;}}
    public SwapCodeEntity findByProposal(Long proposalId){try{return jdbc.queryForObject("SELECT * FROM swap_codes WHERE swap_proposal_id=?",MAPPER,proposalId);}catch(EmptyResultDataAccessException e){return null;}}
    private static SwapCodeEntity map(ResultSet r,int row)throws SQLException{SwapCodeEntity x=new SwapCodeEntity();x.setId(r.getLong("id"));x.setSwapProposalId(r.getLong("swap_proposal_id"));x.setCode(r.getString("code"));x.setStatus(r.getString("status"));x.setVerifiedAt(ts(r,"verified_at"));x.setVerifiedBy((Long)r.getObject("verified_by"));x.setExpiresAt(ts(r,"expires_at"));x.setVersion(r.getInt("version"));x.setCreatedAt(ts(r,"created_at"));x.setUpdatedAt(ts(r,"updated_at"));x.setCreatedBy((Long)r.getObject("created_by"));x.setUpdatedBy((Long)r.getObject("updated_by"));return x;}
    private static java.time.Instant ts(ResultSet r,String c)throws SQLException{Timestamp t=r.getTimestamp(c);return t==null?null:t.toInstant();}
}
