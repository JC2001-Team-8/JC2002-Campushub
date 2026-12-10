package com.jc2001.campustrade.repository;
import com.jc2001.campustrade.entity.ReportEntity;
import com.jc2001.campustrade.common.ErrorCode;
import com.jc2001.campustrade.service.governance.Slice4Support;
import java.util.Map;
import org.springframework.stereotype.Repository;
@Repository public class ReportRepository {
    private final Slice4Support support;
    public ReportRepository(Slice4Support support) {
        this.support=support;
    }
    public Map<String,Object> row(Long id,boolean lock) {
        return support.row("reports",id,ErrorCode.REPORT_NOT_FOUND,lock);
    }
    public ReportEntity findById(Long id) {
        return support.dto(row(id,false),ReportEntity.class);
    }
}
