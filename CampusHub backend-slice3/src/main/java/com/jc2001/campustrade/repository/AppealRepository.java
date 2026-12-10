package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.AppealEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class AppealRepository {
    private final Slice4Support support;
    public AppealRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("appeals",id,ErrorCode.APPEAL_NOT_FOUND,lock);
    }
    public AppealEntity findById(Long id) {
        return support.dto(row(id,false),AppealEntity.class);
    }
}
