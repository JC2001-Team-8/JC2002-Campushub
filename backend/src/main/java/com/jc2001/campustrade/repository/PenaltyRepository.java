package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.PenaltyEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class PenaltyRepository {
    private final Slice4Support support;
    public PenaltyRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("penalties",id,ErrorCode.GOVERNANCE_PENALTY_NOT_FOUND,lock);
    }
    public PenaltyEntity findById(Long id) {
        return support.dto(row(id,false),PenaltyEntity.class);
    }
}
